import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Attendance, Guest, GuestDocument } from '../../database/schemas';
import { eventIdFilter } from '../../database/event-id.filter';
import { QrCodeService } from '../qr-code/qr-code.service';
import { AttendanceListDto } from './dto/attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    @InjectModel(Attendance.name) private readonly attendance: Model<Attendance>,
    @InjectModel(Guest.name) private readonly guests: Model<GuestDocument>,
    private readonly qr: QrCodeService,
  ) {}

  async checkIn(eventId: string, rawToken: string, userId: string) {
    const token = await this.qr.validate(rawToken, eventId);
    if (!token) throw new NotFoundException('QR token is invalid, revoked, or for another event');
    const guest = await this.guests.findOne({ _id: token.guestId, deletedAt: null });
    if (!guest || guest.eventId.toString().toLowerCase() !== eventId.toLowerCase()) {
      throw new NotFoundException('Guest not found for this event');
    }
    return this.record(guest, userId, 'QR_CODE', '');
  }

  async manualCheckIn(eventId: string, guestId: string, userId: string, notes = '') {
    const guest = await this.guests.findOne({ _id: guestId, deletedAt: null });
    if (!guest || guest.eventId.toString().toLowerCase() !== eventId.toLowerCase()) {
      throw new NotFoundException('Guest not found for this event');
    }
    return this.record(guest, userId, 'MANUAL', notes);
  }

  async list(query: AttendanceListDto) {
    const filter: Record<string, unknown> = {};
    if (query.eventId) Object.assign(filter, eventIdFilter(query.eventId));
    if (query.search) {
      const matchingGuests = await this.guests.find({
        ...(query.eventId ? { eventId: query.eventId } : {}),
        deletedAt: null,
        $text: { $search: query.search.trim() },
      }).select('_id').lean();
      filter.guestId = { $in: matchingGuests.map((guest) => guest._id) };
    }
    const page = Math.max(1, query.page || 1);
    const limit = Math.min(100, Math.max(1, query.limit || 20));
    const [items, total] = await Promise.all([
      this.attendance.find(filter).populate('guestId', 'guestCode fullName email institution')
        .populate('checkInBy', 'fullName role').sort({ checkInTime: -1 })
        .skip((page - 1) * limit).limit(limit).lean(),
      this.attendance.countDocuments(filter),
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getByGuest(guestId: string) {
    if (!Types.ObjectId.isValid(guestId)) throw new NotFoundException('Guest not found');
    return this.attendance.find({ guestId }).populate('eventId', 'eventName eventDate')
      .populate('checkInBy', 'fullName role').sort({ checkInTime: -1 });
  }

  async exportCsv(query: AttendanceListDto) {
    const filter: Record<string, unknown> = {};
    if (query.eventId) Object.assign(filter, eventIdFilter(query.eventId));
    if (query.search) {
      const matchingGuests = await this.guests.find({
        ...(query.eventId ? { eventId: query.eventId } : {}),
        deletedAt: null,
        $text: { $search: query.search.trim() },
      }).select('_id').lean();
      filter.guestId = { $in: matchingGuests.map((guest) => guest._id) };
    }
    const rows = await this.attendance.find(filter).populate('guestId', 'guestCode fullName institution')
      .populate('checkInBy', 'fullName').sort({ checkInTime: -1 }).lean();
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const heading = 'guestCode,fullName,institution,eventId,checkInTime,checkInBy,checkInMethod,notes';
    const data = rows.map((row) => {
      const guest = row.guestId as unknown as { guestCode?: string; fullName?: string; institution?: string };
      const user = row.checkInBy as unknown as { fullName?: string };
      return [guest?.guestCode, guest?.fullName, guest?.institution, row.eventId, row.checkInTime, user?.fullName, row.checkInMethod, row.notes]
        .map(escape).join(',');
    });
    return [heading, ...data].join('\r\n');
  }

  private async record(guest: GuestDocument, userId: string, method: string, notes: string) {
    try {
      const entry = await this.attendance.create({
        eventId: new Types.ObjectId(guest.eventId.toString()),
        guestId: new Types.ObjectId(guest._id.toString()),
        checkInBy: new Types.ObjectId(userId),
        checkInMethod: method,
        checkInTime: new Date(),
        notes,
      });
      return {
        success: true,
        message: 'Guest successfully checked in',
        data: {
          guestCode: guest.guestCode,
          fullName: guest.fullName,
          institution: guest.institution,
          attendanceStatus: 'CHECKED_IN',
          checkInTime: entry.checkInTime,
        },
      };
    } catch (error) {
      if (this.isDuplicateKey(error)) {
        throw new ConflictException({
          success: false,
          code: 'ALREADY_CHECKED_IN',
          message: 'This guest has already checked in',
        });
      }
      throw error;
    }
  }

  private isDuplicateKey(error: unknown): boolean {
    return !!error && typeof error === 'object' && 'code' in error && error.code === 11000;
  }
}
