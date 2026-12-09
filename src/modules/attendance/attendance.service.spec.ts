import { ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import { AttendanceService } from './attendance.service';

describe('AttendanceService', () => {
  it('stores attendance references as ObjectIds', async () => {
    const eventId = new Types.ObjectId();
    const guestId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    const guest = {
      _id: guestId,
      eventId,
      guestCode: 'IABA-00001',
      fullName: 'Test Guest',
      institution: 'Test Organization',
    };
    const attendance = {
      create: jest.fn().mockResolvedValue({ checkInTime: new Date() }),
    };
    const guests = { findOne: jest.fn().mockResolvedValue(guest) };
    const qr = { validate: jest.fn().mockResolvedValue({ guestId }) };
    const service = new AttendanceService(attendance as never, guests as never, qr as never);

    await service.checkIn(eventId.toString(), 'opaque-token-value', userId.toString());

    const record = attendance.create.mock.calls[0][0];
    expect(record.eventId).toBeInstanceOf(Types.ObjectId);
    expect(record.eventId.toString()).toBe(eventId.toString());
    expect(record.guestId).toBeInstanceOf(Types.ObjectId);
    expect(record.guestId.toString()).toBe(guestId.toString());
    expect(record.checkInBy).toBeInstanceOf(Types.ObjectId);
    expect(record.checkInBy.toString()).toBe(userId.toString());
  });

  it('returns the ALREADY_CHECKED_IN conflict when the unique attendance record already exists', async () => {
    const eventId = new Types.ObjectId();
    const guestId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    const guest = {
      _id: guestId,
      eventId,
      guestCode: 'IABA-00001',
      fullName: 'Test Guest',
      institution: 'Test Organization',
    };
    const attendance = {
      create: jest.fn().mockRejectedValue({ code: 11000 }),
    };
    const guests = { findOne: jest.fn().mockResolvedValue(guest) };
    const qr = { validate: jest.fn().mockResolvedValue({ guestId }) };
    const service = new AttendanceService(attendance as never, guests as never, qr as never);

    await expect(service.checkIn(eventId.toString(), 'opaque-token-value', userId.toString()))
      .rejects.toMatchObject({
        response: {
          success: false,
          code: 'ALREADY_CHECKED_IN',
        },
      });
  });

  it('checks in a guest whose eventId is stored as a legacy string', async () => {
    const eventId = new Types.ObjectId();
    const guestId = new Types.ObjectId();
    const userId = new Types.ObjectId();
    const guest = {
      _id: guestId,
      eventId: eventId.toString(),
      guestCode: 'IABA-00001',
      fullName: 'Test Guest',
      institution: 'Test Organization',
    };
    const attendance = {
      create: jest.fn().mockResolvedValue({ checkInTime: new Date() }),
    };
    const guests = { findOne: jest.fn().mockResolvedValue(guest) };
    const qr = { validate: jest.fn().mockResolvedValue({ guestId }) };
    const service = new AttendanceService(attendance as never, guests as never, qr as never);

    await expect(service.checkIn(eventId.toString(), 'opaque-token-value', userId.toString()))
      .resolves.toMatchObject({ success: true, data: { guestCode: 'IABA-00001' } });

    expect(guests.findOne).toHaveBeenCalledWith({ _id: guestId, deletedAt: null });
    expect(attendance.create.mock.calls[0][0].eventId.toString()).toBe(eventId.toString());
  });

  it('rejects a guest when the stored eventId differs from the selected event', async () => {
    const guest = {
      eventId: new Types.ObjectId().toString(),
    };
    const guests = { findOne: jest.fn().mockResolvedValue(guest) };
    const qr = { validate: jest.fn().mockResolvedValue({ guestId: new Types.ObjectId() }) };
    const service = new AttendanceService({} as never, guests as never, qr as never);

    await expect(service.checkIn(new Types.ObjectId().toString(), 'opaque-token-value', 'user-id'))
      .rejects.toThrow('Guest not found for this event');
  });
});
