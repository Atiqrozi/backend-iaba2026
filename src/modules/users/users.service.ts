import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcrypt';
import { Model } from 'mongoose';
import { User, UserDocument } from '../../database/schemas';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private readonly users: Model<UserDocument>) {}

  async list() { return this.users.find().select('_id username email fullName role isActive createdAt').sort({ createdAt: -1 }); }

  async create(dto: CreateUserDto) {
    const username = dto.username.trim().toLowerCase();
    const email = dto.email.trim().toLowerCase();
    if (await this.users.exists({ $or: [{ username }, { email }] })) {
      throw new ConflictException('An account with this username or email already exists');
    }
    const user = await this.users.create({
      username, email, fullName: dto.fullName.trim(), role: dto.role,
      passwordHash: await bcrypt.hash(dto.password, 12),
    });
    return this.publicUser(user);
  }

  async update(id: string, dto: UpdateUserDto) {
    const update: Record<string, unknown> = {};
    if (dto.username !== undefined) {
      const username = dto.username.trim().toLowerCase();
      if (await this.users.exists({ username, _id: { $ne: id } })) {
        throw new ConflictException('An account with this username already exists');
      }
      update.username = username;
    }
    if (dto.fullName !== undefined) update.fullName = dto.fullName.trim();
    if (dto.role !== undefined) update.role = dto.role;
    if (dto.password !== undefined) {
      update.passwordHash = await bcrypt.hash(dto.password, 12);
      update.$unset = { refreshTokenHash: 1 };
    }
    if (dto.role !== undefined || dto.password !== undefined) update.$inc = { tokenVersion: 1 };
    const user = await this.users.findByIdAndUpdate(id, update, { new: true, runValidators: true })
      .select('_id username email fullName role isActive createdAt');
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async setStatus(id: string, isActive: boolean) {
    const user = await this.users.findByIdAndUpdate(
      id,
      {
        isActive,
        $inc: { tokenVersion: 1 },
        ...(isActive ? {} : { $unset: { refreshTokenHash: 1 } }),
      },
      { new: true },
    ).select('_id username email fullName role isActive');
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private publicUser(user: UserDocument) {
    return { id: user.id, username: user.username, email: user.email, fullName: user.fullName, role: user.role, isActive: user.isActive };
  }
}
