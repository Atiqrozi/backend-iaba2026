import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Attendance, Event, Guest, QrToken } from '../../database/schemas';
import { CreateGuestDto, GuestListQueryDto, UpdateGuestDto } from './dto/guest.dto';
import { InvitationsService } from '../invitations/invitations.service';

@Injectable()
export class GuestsService {
  constructor(
    @InjectModel(Guest.name) private readonly guests: Model<Guest>,
    @InjectModel(Event.name) private readonly events: Model<Event>,
    @InjectModel(Attendance.name) private readonly attendance: Model<Attendance>,
    @InjectModel(QrToken.name) private readonly qrTokens: Model<QrToken>,
    private readonly invitations: InvitationsService,
  ) {}

  async create(dto: CreateGuestDto, source = 'MANUAL', sendInvitation = false) {
    if (!Types.ObjectId.isValid(dto.eventId)) throw new NotFoundException('Event not found');
    const eventId = new Types.ObjectId(dto.eventId);
    if (!await this.events.exists({ _id: eventId })) throw new NotFoundException('Event not found');
    const normalizedEmail = dto.email.trim().toLowerCase();
    if (await this.guests.exists({ eventId, normalizedEmail, deletedAt: null })) {
      throw new ConflictException('A guest with this email is already registered for the event');
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const guestCode = await this.nextGuestCode();
      try {
        const guest = await this.guests.create({
          ...dto,
          eventId,
          fullName: dto.fullName.trim(),
          email: normalizedEmail,
          normalizedEmail,
          guestCode,
          registrationSource: source,
        });
        if (!sendInvitation) return guest;
        await this.invitations.send(guest.id);
        return (await this.guests.findById(guest._id)) ?? guest;
      } catch (error) {
        if (this.isGuestCodeConflict(error)) continue;
        if (this.isDuplicateKey(error)) throw new ConflictException('A guest with this email is already registered for the event');
        throw error;
      }
    }
    throw new ConflictException('Unable to allocate a unique guest code; retry the request');
  }

  async list(query: GuestListQueryDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const filter = await this.buildFilter(query);
    const allowedSorts = ['createdAt', 'fullName', 'guestCode', 'registrationDate', 'guestCategory'];
    const sortField = query.sortBy && allowedSorts.includes(query.sortBy) ? query.sortBy : 'createdAt';
    const [items, total] = await Promise.all([
      this.guests.find(filter).sort({ [sortField]: query.sortOrder === 'asc' ? 1 : -1 })
        .skip((page - 1) * limit).limit(limit).lean(),
      this.guests.countDocuments(filter),
    ]);
    const attendedGuestIds = items.length
      ? await this.attendance.collection.distinct('guestId', {
        ...(query.eventId ? {
          eventId: { $in: [new Types.ObjectId(query.eventId), query.eventId] },
        } : {}),
        guestId: {
          $in: items.flatMap((guest) => [guest._id, guest._id.toString()]),
        },
      })
      : [];
    const attendedGuestIdSet = new Set(attendedGuestIds.map((guestId) => guestId.toString()));
    return {
      items: items.map((guest) => ({
        ...guest,
        attendanceStatus: attendedGuestIdSet.has(guest._id.toString()) ? 'CHECKED_IN' : 'NOT_CHECKED_IN',
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async get(id: string) {
    const guest = await this.guests.findOne({ _id: id, deletedAt: null });
    if (!guest) throw new NotFoundException('Guest not found');
    return guest;
  }

  async update(id: string, dto: UpdateGuestDto) {
    const current = await this.get(id);
    const update: Record<string, unknown> = { ...dto };
    if (dto.fullName !== undefined) update.fullName = dto.fullName.trim();
    if (dto.email !== undefined) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      if (await this.guests.exists({ _id: { $ne: current._id }, eventId: current.eventId, normalizedEmail, deletedAt: null })) {
        throw new ConflictException('A guest with this email is already registered for the event');
      }
      update.email = normalizedEmail;
      update.normalizedEmail = normalizedEmail;
    }
    try {
      return await this.guests.findByIdAndUpdate(id, update, { new: true, runValidators: true });
    } catch (error) {
      if (this.isDuplicateKey(error)) throw new ConflictException('Guest email already exists for this event');
      throw error;
    }
  }

  async softDelete(id: string) {
    const guest = await this.guests.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { deletedAt: new Date() },
      { new: true },
    );
    if (!guest) throw new NotFoundException('Guest not found');
    await this.qrTokens.updateMany(
      { guestId: guest._id, eventId: guest.eventId, status: 'ACTIVE' },
      { status: 'REVOKED', revokedAt: new Date() },
    );
    return { id: guest.id, deletedAt: guest.deletedAt };
  }

  async bulk(items: CreateGuestDto[]) {
    const results: Array<{ index: number; success: boolean; data?: unknown; error?: string }> = [];
    for (let index = 0; index < items.length; index += 1) {
      try {
        results.push({ index, success: true, data: await this.create(items[index]) });
      } catch (error) {
        if (!(error instanceof ConflictException) && !(error instanceof NotFoundException)) throw error;
        results.push({ index, success: false, error: error.message });
      }
    }
    return { results, total: results.length, created: results.filter((item) => item.success).length };
  }

  async exportCsv(query: GuestListQueryDto) {
    const filter = await this.buildFilter(query);
    const items = await this.guests.find(filter).sort({ createdAt: -1 }).lean();
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const columns: Array<'guestCode' | 'fullName' | 'email' | 'phoneNumber' | 'institution' | 'position' | 'guestCategory' | 'registrationSource' | 'invitationStatus'> =
      ['guestCode', 'fullName', 'email', 'phoneNumber', 'institution', 'position', 'guestCategory', 'registrationSource', 'invitationStatus'];
    return [columns.join(','), ...items.map((guest) => columns.map((key) => escape(guest[key])).join(','))].join('\r\n');
  }

  private async buildFilter(query: GuestListQueryDto): Promise<Record<string, unknown>> {
    const filter: Record<string, unknown> = { deletedAt: null };
    if (query.eventId) {
      filter.$or = [
        { eventId: new Types.ObjectId(query.eventId) },
        { $expr: { $eq: [{ $toString: '$eventId' }, query.eventId] } },
      ];
    }
    if (query.guestCategory) filter.guestCategory = query.guestCategory;
    if (query.registrationSource) filter.registrationSource = query.registrationSource;
    if (query.invitationStatus) filter.invitationStatus = query.invitationStatus;
    if (query.search) {
      if (query.searchMode === 'prefix') {
        const prefix = `^${query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`;
        const searchFilter = {
          $or: ['fullName', 'email', 'phoneNumber', 'institution', 'guestCode']
            .map((field) => ({ [field]: { $regex: prefix, $options: 'i' } })),
        };
        if (filter.$or) {
          const eventFilter = filter.$or;
          delete filter.$or;
          filter.$and = [{ $or: eventFilter }, searchFilter];
        } else {
          Object.assign(filter, searchFilter);
        }
      } else {
        filter.$text = { $search: query.search.trim() };
      }
    }
    if (query.attendanceStatus) {
      const attendanceFilter = query.eventId
        ? { eventId: { $in: [new Types.ObjectId(query.eventId), query.eventId] } }
        : {};
      const attendedGuestIds = await this.attendance.collection.distinct('guestId', attendanceFilter);
      filter._id = query.attendanceStatus === 'CHECKED_IN'
        ? { $in: attendedGuestIds }
        : { $nin: attendedGuestIds };
    }
    return filter;
  }

  private async nextGuestCode() {
    const count = await this.guests.countDocuments({ guestCode: /^IABA-JTM-\d+$/ });
    return `IABA-JTM-${String(count + 1).padStart(3, '0')}`;
  }

  private isDuplicateKey(error: unknown): boolean {
    return !!error && typeof error === 'object' && 'code' in error && error.code === 11000;
  }

  private isGuestCodeConflict(error: unknown): boolean {
    return !!error && typeof error === 'object' && 'code' in error && error.code === 11000 &&
      'keyPattern' in error && !!error.keyPattern && typeof error.keyPattern === 'object' &&
      'guestCode' in error.keyPattern;
  }
}
