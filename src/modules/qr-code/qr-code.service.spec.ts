import { createHash } from 'crypto';
import { Types } from 'mongoose';
import { QrCodeService } from './qr-code.service';

describe('QrCodeService', () => {
  it('stores only a hash for a newly issued token and generates a PNG QR data URL', async () => {
    const guestId = new Types.ObjectId();
    const eventId = new Types.ObjectId();
    const guest = { id: guestId.toString(), _id: guestId, eventId };
    const tokens = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'token-1' }),
    };
    const guests = { findOne: jest.fn().mockResolvedValue(guest) };
    const config = {
      get: jest.fn((_key: string, fallback: unknown) => fallback),
    };
    const service = new QrCodeService(tokens as never, guests as never, config as never);

    const result = await service.issueForGuest(guest.id);

    expect(result.token).toBeTruthy();
    expect(tokens.create).toHaveBeenCalledWith(expect.objectContaining({
      eventId,
      guestId,
      tokenHash: createHash('sha256').update(result.token as string).digest('hex'),
      status: 'ACTIVE',
    }));
    expect(tokens.create.mock.calls[0][0].tokenHash).not.toBe(result.token);
    expect(result.imageDataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it('revokes all active tokens before rotating, including tokens with a legacy eventId type', async () => {
    const guestId = new Types.ObjectId('507f1f77bcf86cd799439010');
    const guestEventId = new Types.ObjectId('507f1f77bcf86cd799439011');
    const guest = { id: guestId.toString(), _id: guestId, eventId: guestEventId };
    const activeTokens = [{
      eventId: guestEventId.toString(),
      status: 'ACTIVE',
      revokedAt: null,
    }, {
      eventId: guestEventId,
      status: 'ACTIVE',
      revokedAt: null,
    }];
    const tokens = {
      updateMany: jest.fn().mockImplementation(async (_filter, update) => {
        activeTokens.forEach((token) => Object.assign(token, update));
        return { modifiedCount: activeTokens.length };
      }),
      create: jest.fn().mockResolvedValue({ id: 'token-2' }),
    };
    const guests = { findOne: jest.fn().mockResolvedValue(guest) };
    const config = {
      get: jest.fn((_key: string, fallback: unknown) => fallback),
    };
    const service = new QrCodeService(tokens as never, guests as never, config as never);

    await service.issueForGuest(guest.id, true);

    expect(tokens.updateMany).toHaveBeenCalledWith(
      { guestId, status: 'ACTIVE' },
      expect.objectContaining({ status: 'REVOKED', revokedAt: expect.any(Date) }),
    );
    expect(activeTokens.every((token) => token.status === 'REVOKED')).toBe(true);
    expect(tokens.create).toHaveBeenCalledWith(expect.objectContaining({
      eventId: guest.eventId,
      guestId: guest._id,
      status: 'ACTIVE',
    }));
  });

  it('validates legacy tokens when eventId is stored as a string', async () => {
    const eventId = new Types.ObjectId('507f1f77bcf86cd799439011');
    const token = { eventId: eventId.toString(), status: 'ACTIVE' };
    const tokens = { findOne: jest.fn().mockResolvedValue(token) };
    const service = new QrCodeService(tokens as never, {} as never, {} as never);
    const rawToken = 'legacy-qr-token';

    await expect(service.validate(rawToken, eventId.toString())).resolves.toBe(token);

    expect(tokens.findOne).toHaveBeenCalledWith({
      tokenHash: createHash('sha256').update(rawToken).digest('hex'),
      status: 'ACTIVE',
    });
  });

  it('rejects a token when its eventId does not match the selected event', async () => {
    const token = { eventId: '507f1f77bcf86cd799439011', status: 'ACTIVE' };
    const tokens = { findOne: jest.fn().mockResolvedValue(token) };
    const service = new QrCodeService(tokens as never, {} as never, {} as never);

    await expect(service.validate('raw-token', '507f1f77bcf86cd799439012')).resolves.toBeNull();
  });
});
