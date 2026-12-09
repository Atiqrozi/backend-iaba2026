import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Attendance, Event, Guest, Invitation } from '../../database/schemas';

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Attendance.name) private readonly attendance: Model<Attendance>,
    @InjectModel(Event.name) private readonly events: Model<Event>,
    @InjectModel(Guest.name) private readonly guests: Model<Guest>,
    @InjectModel(Invitation.name) private readonly invitations: Model<Invitation>,
  ) {}

  async overview(eventId: string) {
    if (!Types.ObjectId.isValid(eventId)) throw new BadRequestException('A valid eventId is required');
    const event = await this.events.findById(eventId);
    if (!event) throw new NotFoundException('Event not found');
    const eventObjectId = new Types.ObjectId(eventId);
    const [totalGuests, totalAttended, invitationMetrics] = await Promise.all([
      this.guests.countDocuments({ ...this.eventIdFilter(eventId), deletedAt: null }),
      this.attendance.aggregate([
        { $match: { eventId: { $in: [eventObjectId, eventId] } } },
        { $lookup: { from: 'guests', localField: 'guestId', foreignField: '_id', as: 'guest' } },
        { $unwind: '$guest' },
        { $match: { 'guest.deletedAt': null } },
        { $group: { _id: '$guestId' } },
        { $count: 'total' },
      ]).then((result) => result[0]?.total ?? 0),
      this.invitations.aggregate([
        { $match: this.eventIdFilter(eventId) },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);
    const metrics = Object.fromEntries(invitationMetrics.map((row) => [row._id, row.count])) as Record<string, number>;
    return {
      eventId,
      totalGuests,
      totalAttended,
      totalNotCheckedIn: Math.max(0, totalGuests - totalAttended),
      attendancePercentage: totalGuests ? Number(((totalAttended / totalGuests) * 100).toFixed(2)) : 0,
      invitationMetrics: {
        queued: metrics.QUEUED ?? 0,
        smtpAccepted: metrics.SMTP_ACCEPTED ?? 0,
        failed: metrics.FAILED ?? 0,
      },
      notCheckedInLabel: event.status === 'COMPLETED' ? 'Not Attended' : 'Not Yet Checked In',
    };
  }

  async attendanceStats(eventId: string) { return this.overview(eventId); }

  async invitationStats(eventId: string) {
    if (!Types.ObjectId.isValid(eventId)) throw new BadRequestException('A valid eventId is required');
    if (!await this.events.exists({ _id: eventId })) throw new NotFoundException('Event not found');
    const results = await this.invitations.aggregate([
      { $match: this.eventIdFilter(eventId) },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    return Object.fromEntries(results.map((row) => [row._id, row.count]));
  }

  recentCheckins(eventId: string, limit = 20) {
    if (!Types.ObjectId.isValid(eventId)) throw new BadRequestException('A valid eventId is required');
    return this.attendance.find(this.eventIdFilter(eventId)).populate('guestId', 'guestCode fullName institution')
      .populate('checkInBy', 'fullName').sort({ checkInTime: -1 }).limit(Math.min(100, Math.max(1, limit)));
  }

  async guestsSummary(eventId: string, page = 1, limit = 20) {
    if (!Types.ObjectId.isValid(eventId)) throw new BadRequestException('A valid eventId is required');
    const safeLimit = Math.min(100, Math.max(1, limit));
    const eventObjectId = new Types.ObjectId(eventId);
    const guestFilter = { ...this.eventIdFilter(eventId), deletedAt: null };
    const [guests, total] = await Promise.all([
      this.guests.find(guestFilter).sort({ fullName: 1 })
        .skip((Math.max(1, page) - 1) * safeLimit).limit(safeLimit).lean(),
      this.guests.countDocuments(guestFilter),
    ]);
    const attended = await this.attendance.aggregate([
      {
        $match: {
          eventId: { $in: [eventObjectId, eventId] },
          guestId: { $in: guests.map((guest) => guest._id) },
        },
      },
      { $group: { _id: '$guestId', checkInTime: { $min: '$checkInTime' } } },
    ]);
    const attendanceByGuest = new Map(attended.map((row) => [row._id.toString(), row.checkInTime]));
    return {
      items: guests.map((guest) => ({
        ...guest,
        attendanceStatus: attendanceByGuest.has(guest._id.toString()) ? 'CHECKED_IN' : 'NOT_CHECKED_IN',
        checkInTime: attendanceByGuest.get(guest._id.toString()) ?? null,
      })),
      meta: { page: Math.max(1, page), limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) },
    };
  }

  private eventIdFilter(eventId: string) {
    return {
      $or: [
        { eventId: new Types.ObjectId(eventId) },
        { $expr: { $eq: [{ $toString: '$eventId' }, eventId] } },
      ],
    };
  }
}
