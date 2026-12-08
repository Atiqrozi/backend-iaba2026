import 'dotenv/config';
import 'reflect-metadata';
import * as bcrypt from 'bcrypt';
import * as mongoose from 'mongoose';
import { emitKeypressEvents } from 'node:readline';
import { User, UserSchema } from './schemas';

type UserRole = 'ADMIN' | 'PANITIA';

interface SeedAccountDetails {
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
}

const usernamePattern = /^[a-z0-9._-]{3,32}$/;

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function safeUsername(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 32);
  return normalized.length >= 3 ? normalized : `user-${normalized || 'account'}`;
}

function uniqueUsername(base: string, used: Set<string>): string {
  let candidate = base.slice(0, 32);
  let suffix = 2;
  while (used.has(candidate)) {
    const tail = `-${suffix}`;
    candidate = `${base.slice(0, 32 - tail.length)}${tail}`;
    suffix += 1;
  }
  return candidate;
}

function loadAccounts(): SeedAccountDetails[] {
  const adminEmail = requiredEnv('BOOTSTRAP_ADMIN_EMAIL').trim().toLowerCase();
  const adminUsername = (
    process.env.BOOTSTRAP_ADMIN_USERNAME?.trim() || adminEmail.split('@')[0]
  ).toLowerCase();
  const accounts: SeedAccountDetails[] = [
    {
      username: adminUsername,
      email: adminEmail,
      fullName: process.env.BOOTSTRAP_ADMIN_FULL_NAME?.trim() || 'System Administrator',
      role: 'ADMIN',
    },
    {
      username: requiredEnv('SEED_PANITIA_USERNAME').trim().toLowerCase(),
      email: requiredEnv('SEED_PANITIA_EMAIL').trim().toLowerCase(),
      fullName: requiredEnv('SEED_PANITIA_FULL_NAME').trim(),
      role: 'PANITIA',
    },
  ];

  for (const account of accounts) {
    if (!usernamePattern.test(account.username)) {
      throw new Error(`Invalid username configured for role ${account.role}`);
    }
    if (!account.email.includes('@') || !account.fullName) {
      throw new Error(`Email and full name are required for role ${account.role}`);
    }
  }
  if (new Set(accounts.map((account) => account.username)).size !== accounts.length) {
    throw new Error('Admin and Panitia accounts must use different usernames');
  }
  if (new Set(accounts.map((account) => account.email)).size !== accounts.length) {
    throw new Error('Admin and Panitia accounts must use different email addresses');
  }
  return accounts;
}

function promptHiddenPassword(label: string): Promise<string> {
  const input = process.stdin;
  const output = process.stdout;
  if (!input.isTTY || !output.isTTY || typeof input.setRawMode !== 'function') {
    return Promise.reject(new Error('User seeding requires an interactive terminal to enter passwords safely'));
  }

  emitKeypressEvents(input);
  return new Promise((resolve, reject) => {
    let password = '';
    let finished = false;
    const wasRaw = input.isRaw;
    output.write(`${label}: `);
    input.setRawMode(true);
    input.resume();

    const finish = (error?: Error) => {
      if (finished) return;
      finished = true;
      input.off('keypress', onKeypress);
      input.setRawMode(wasRaw);
      input.pause();
      output.write('\n');
      if (error) reject(error);
      else resolve(password);
    };

    const onKeypress = (
      character: string | undefined,
      key: { name?: string; ctrl?: boolean; meta?: boolean },
    ) => {
      if (key.ctrl && key.name === 'c') {
        finish(new Error('User seeding cancelled'));
      } else if (key.name === 'return' || key.name === 'enter') {
        finish();
      } else if (key.name === 'backspace') {
        password = Array.from(password).slice(0, -1).join('');
      } else if (character && !key.ctrl && !key.meta) {
        password += character;
      }
    };

    input.on('keypress', onKeypress);
  });
}

async function promptAccountPassword(account: SeedAccountDetails): Promise<string> {
  let password = '';
  while (password.length < 8) {
    password = await promptHiddenPassword(
      `Password ${account.role} (${account.username}, minimal 8 karakter)`,
    );
    if (password.length < 8) {
      console.error('Password harus minimal 8 karakter. Silakan coba lagi.');
    }
  }
  return password;
}

async function seedUsers() {
  const mongoUri = requiredEnv('MONGODB_URI');
  const accounts = loadAccounts();
  await mongoose.connect(mongoUri, { autoIndex: false });

  try {
    const users = mongoose.model(User.name, UserSchema);
    const existingUsers = await users.find().select('_id username email').lean();
    const usedUsernames = new Set<string>();

    for (const user of existingUsers) {
      const currentUsername = typeof user.username === 'string'
        ? user.username.trim().toLowerCase()
        : '';
      const username = currentUsername
        ? currentUsername
        : uniqueUsername(safeUsername(user.email.split('@')[0] || 'user'), usedUsernames);

      if (!usernamePattern.test(username)) {
        throw new Error(`Existing account has an invalid username: ${user.email}`);
      }
      if (usedUsernames.has(username)) {
        throw new Error(`Existing accounts contain a duplicate username: ${username}`);
      }
      if (username !== user.username) {
        await users.updateOne({ _id: user._id }, { $set: { username } });
      }
      usedUsernames.add(username);
    }

    await users.collection.createIndex({ username: 1 }, { unique: true });

    for (const account of accounts) {
      const existing = await users.findOne({
        $or: [{ username: account.username }, { email: account.email }],
      }).select('_id username email role').lean();
      if (existing) {
        if (existing.email !== account.email || existing.role !== account.role) {
          throw new Error(`Seed username or email is already used by another account (${account.role})`);
        }
        if (existing.username !== account.username) {
          const usernameOwner = await users.findOne({ username: account.username, _id: { $ne: existing._id } })
            .select('_id').lean();
          if (usernameOwner) {
            throw new Error(`Seed username is already used by another account (${account.role})`);
          }
          await users.updateOne({ _id: existing._id }, { $set: { username: account.username } });
          console.info(`Updated ${account.role} account username: ${account.username}`);
          continue;
        }
        console.info(`Skipped existing ${account.role} account: ${account.username}`);
        continue;
      }

      const password = await promptAccountPassword(account);
      await users.create({
        ...account,
        passwordHash: await bcrypt.hash(password, 12),
      });
      console.info(`Created ${account.role} account: ${account.username}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

seedUsers().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unexpected seeding error';
  console.error(`User seeding failed: ${message}`);
  process.exitCode = 1;
});
