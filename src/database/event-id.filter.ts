import { Types } from 'mongoose';

export function eventIdFilter(eventId: string) {
  return {
    $or: [
      { eventId: new Types.ObjectId(eventId) },
      { $expr: { $eq: [{ $toString: '$eventId' }, eventId] } },
    ],
  };
}
