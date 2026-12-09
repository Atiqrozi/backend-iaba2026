import { Types } from 'mongoose';
import { GuestsService } from './guests.service';

describe('GuestsService', () => {
  it('stores new guest eventId as an ObjectId', async () => {
    const eventId = new Types.ObjectId();
    const guests = {
      exists: jest.fn().mockResolvedValue(false),
      countDocuments: jest.fn().mockResolvedValue(0),
      create: jest.fn().mockResolvedValue({ id: 'guest-1' }),
    };
    const events = { exists: jest.fn().mockResolvedValue(true) };
    const service = new GuestsService(
      guests as never,
      events as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await service.create({
      eventId: eventId.toString(),
      fullName: 'Test Guest',
      email: 'guest@example.com',
    } as never);

    expect(events.exists).toHaveBeenCalledWith({ _id: eventId });
    expect(guests.exists).toHaveBeenCalledWith({
      eventId,
      normalizedEmail: 'guest@example.com',
      deletedAt: null,
    });
    expect(guests.create).toHaveBeenCalledWith(expect.objectContaining({
      eventId,
      guestCode: 'IABA-JTM-001',
    }));
    expect(guests.countDocuments).toHaveBeenCalledWith({ guestCode: /^IABA-JTM-\d+$/ });
  });

  it('filters guest attendance status across events when eventId is omitted', async () => {
    const attendedGuestIds = ['guest-1'];
    const attendance = {
      collection: {
        distinct: jest.fn().mockResolvedValue(attendedGuestIds),
      },
    };
    const guests = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }),
      }),
      countDocuments: jest.fn().mockResolvedValue(0),
    };
    const service = new GuestsService(
      guests as never,
      {} as never,
      attendance as never,
      {} as never,
      {} as never,
    );

    await service.list({ attendanceStatus: 'CHECKED_IN' } as never);

    expect(attendance.collection.distinct).toHaveBeenCalledWith('guestId', {});
    expect(guests.find).toHaveBeenCalledWith({
      deletedAt: null,
      _id: { $in: attendedGuestIds },
    });
  });

  it('lists guests when eventId is stored as either ObjectId or string', async () => {
    const eventId = new Types.ObjectId();
    const filter = {
      deletedAt: null,
      $or: [
        { eventId },
        { $expr: { $eq: [{ $toString: '$eventId' }, eventId.toString()] } },
      ],
    };
    const guests = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }),
      }),
      countDocuments: jest.fn().mockResolvedValue(0),
    };
    const service = new GuestsService(
      guests as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await service.list({ eventId: eventId.toString() } as never);

    expect(guests.find).toHaveBeenCalledWith(filter);
    expect(guests.countDocuments).toHaveBeenCalledWith(filter);
  });

  it('searches guest fields by case-insensitive prefix within the selected event', async () => {
    const eventId = new Types.ObjectId();
    const guests = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }),
      }),
      countDocuments: jest.fn().mockResolvedValue(0),
    };
    const service = new GuestsService(
      guests as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await service.list({
      eventId: eventId.toString(),
      search: 'Da',
      searchMode: 'prefix',
    } as never);

    expect(guests.find).toHaveBeenCalledWith({
      deletedAt: null,
      $and: [
        {
          $or: [
            { eventId },
            { $expr: { $eq: [{ $toString: '$eventId' }, eventId.toString()] } },
          ],
        },
        {
          $or: ['fullName', 'email', 'phoneNumber', 'institution', 'guestCode']
            .map((field) => ({ [field]: { $regex: '^Da', $options: 'i' } })),
        },
      ],
    });
  });

  it('escapes regex characters in prefix searches', async () => {
    const guests = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }),
      }),
      countDocuments: jest.fn().mockResolvedValue(0),
    };
    const service = new GuestsService(
      guests as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await service.list({ search: 'A.', searchMode: 'prefix' } as never);

    expect(guests.find).toHaveBeenCalledWith({
      deletedAt: null,
      $or: ['fullName', 'email', 'phoneNumber', 'institution', 'guestCode']
        .map((field) => ({ [field]: { $regex: '^A\\.', $options: 'i' } })),
    });
  });

  it('includes legacy string eventIds when filtering checked-in guests', async () => {
    const eventId = new Types.ObjectId();
    const attendance = {
      collection: {
        distinct: jest.fn().mockResolvedValue(['guest-1']),
      },
    };
    const guests = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }),
      }),
      countDocuments: jest.fn().mockResolvedValue(0),
    };
    const service = new GuestsService(
      guests as never,
      {} as never,
      attendance as never,
      {} as never,
      {} as never,
    );

    await service.list({
      eventId: eventId.toString(),
      attendanceStatus: 'CHECKED_IN',
    } as never);

    expect(attendance.collection.distinct).toHaveBeenCalledWith('guestId', {
      eventId: { $in: [eventId, eventId.toString()] },
    });
  });

  it('includes check-in status in each guest row for legacy attendance records', async () => {
    const eventId = new Types.ObjectId();
    const guestId = new Types.ObjectId();
    const guest = { _id: guestId, fullName: 'Checked-in guest' };
    const attendance = {
      collection: {
        distinct: jest.fn().mockResolvedValue([guestId]),
      },
    };
    const guests = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([guest]) }),
      }),
      countDocuments: jest.fn().mockResolvedValue(1),
    };
    const service = new GuestsService(
      guests as never,
      {} as never,
      attendance as never,
      {} as never,
      {} as never,
    );

    const result = await service.list({ eventId: eventId.toString() } as never);

    expect(attendance.collection.distinct).toHaveBeenCalledWith('guestId', {
      eventId: { $in: [eventId, eventId.toString()] },
      guestId: { $in: [guestId, guestId.toString()] },
    });
    expect(result.items).toEqual([
      { ...guest, attendanceStatus: 'CHECKED_IN' },
    ]);
  });
});
