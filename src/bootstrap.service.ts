import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model } from 'mongoose';
import { Event, User } from './database/schemas';

@Injectable()
export class BootstrapService implements OnModuleInit {
  constructor(
    @InjectModel(Event.name) private readonly events: Model<Event>,
    @InjectModel(User.name) private readonly users: Model<User>,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    const initialEventName = 'Road To IABA East Java Chapter';
    const existingEvent = await this.events.exists({ eventName: initialEventName });
    if (!existingEvent) {
      await this.events.create({
        eventName: initialEventName,
        eventDate: new Date(this.config.get<string>('INITIAL_EVENT_DATE', new Date().toISOString())),
        status: 'UPCOMING',
      });
    }

    const email = this.config.get<string>('BOOTSTRAP_ADMIN_EMAIL')?.trim().toLowerCase();
    const inferredUsername = email?.split('@')[0]
      ?.toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[._-]+|[._-]+$/g, '')
      .slice(0, 32);
    const configuredUsername = this.config.get<string>('BOOTSTRAP_ADMIN_USERNAME')?.trim();
    const username = (configuredUsername ?? inferredUsername)
      ?.trim().toLowerCase();
    const validUsername = username && username.length >= 3
      ? username
      : username
        ? `user-${username}`
        : undefined;
    const password = this.config.get<string>('BOOTSTRAP_ADMIN_PASSWORD');
    if (email && validUsername && password && !await this.users.exists({ $or: [{ email }, { username: validUsername }] })) {
      await this.users.create({
        username: validUsername,
        email,
        fullName: this.config.get<string>('BOOTSTRAP_ADMIN_FULL_NAME', 'System Administrator'),
        role: 'ADMIN',
        passwordHash: await bcrypt.hash(password, 12),
      });
    }
  }
}
