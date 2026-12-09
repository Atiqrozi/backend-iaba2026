import { Types } from 'mongoose';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  it('counts unique checked-in guests with ObjectId or legacy string eventIds', async () => {
    const eventId = new Types.ObjectId();
    const attendance = {
      aggregate: jest.fn().mockResolvedValue([{ total: 1 }]),
    };
    const events = {
      findById: jest.fn().mockResolvedValue({ status: 'UPCOMING' }),
    };
    const guests = {
      countDocuments: jest.fn().mockResolvedValue(1),
    };
    const invitations = {
      aggregate: jest.fn().mockResolvedValue([]),
    };
    const service = new DashboardService(
      attendance as never,
      events as never,
      guests as never,
      invitations as never,
    );

    const result = await service.overview(eventId.toString());

    expect(attendance.aggregate.mock.calls[0][0][0]).toEqual({
      $match: { eventId: { $in: [eventId, eventId.toString()] } },
    });
    expect(guests.countDocuments).toHaveBeenCalledWith({
      deletedAt: null,
      $or: [
        { eventId },
        { $expr: { $eq: [{ $toString: '$eventId' }, eventId.toString()] } },
      ],
    });
    expect(invitations.aggregate.mock.calls[0][0][0]).toEqual({
      $match: {
        $or: [
          { eventId },
          { $expr: { $eq: [{ $toString: '$eventId' }, eventId.toString()] } },
        ],
      },
    });
    expect(result.totalAttended).toBe(1);
    expect(result.totalNotCheckedIn).toBe(0);
  });

  it('uses the aggregation group _id when mapping checked-in guests', async () => {
    const eventId = new Types.ObjectId();
    const guestId = new Types.ObjectId();
    const checkInTime = new Date('2026-12-08T05:24:14.997Z');
    const attendance = {
      aggregate: jest.fn().mockResolvedValue([{ _id: guestId, checkInTime }]),
    };
    const events = {};
    const guests = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([{ _id: guestId, fullName: 'Checked-in guest' }]),
        }),
      }),
      countDocuments: jest.fn().mockResolvedValue(1),
    };
    const service = new DashboardService(
      attendance as never,
      events as never,
      guests as never,
      {} as never,
    );

    const result = await service.guestsSummary(eventId.toString());

    const eventFilter = {
      deletedAt: null,
      $or: [
        { eventId },
        { $expr: { $eq: [{ $toString: '$eventId' }, eventId.toString()] } },
      ],
    };
    expect(guests.find).toHaveBeenCalledWith(eventFilter);
    expect(guests.countDocuments).toHaveBeenCalledWith(eventFilter);
    expect(result.items[0]).toEqual({
      _id: guestId,
      fullName: 'Checked-in guest',
      attendanceStatus: 'CHECKED_IN',
      checkInTime,
    });
  });
});
