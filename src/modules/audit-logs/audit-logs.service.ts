import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuditLog } from '../../database/schemas';

@Injectable()
export class AuditLogsService {
  constructor(@InjectModel(AuditLog.name) private readonly logs: Model<AuditLog>) {}

  record(entry: Partial<AuditLog>) {
    return this.logs.create(entry);
  }

  list(page = 1, limit = 50) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    return this.logs.find().populate('userId', 'fullName email role')
      .sort({ createdAt: -1 }).skip((safePage - 1) * safeLimit).limit(safeLimit);
  }
}
