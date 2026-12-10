import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Event } from '../../database/schemas';
import { sanitizeEmailTemplate } from '../mail/email-template.util';
import { CreateEventDto, UpdateEventDto } from './dto/event.dto';

@Injectable()
export class EventsService {
  constructor(@InjectModel(Event.name) private readonly events: Model<Event>) {}
  create(dto: CreateEventDto) {
    return this.events.create({
      ...dto,
      eventDate: new Date(dto.eventDate),
      ...(dto.emailTemplate !== undefined ? { emailTemplate: sanitizeEmailTemplate(dto.emailTemplate) } : {}),
    });
  }
  list() { return this.events.find().sort({ eventDate: 1 }); }
  async get(id: string) {
    const event = await this.events.findById(id);
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }
  async update(id: string, dto: UpdateEventDto) {
    const event = await this.events.findByIdAndUpdate(
      id,
      {
        ...dto,
        ...(dto.eventDate ? { eventDate: new Date(dto.eventDate) } : {}),
        ...(dto.emailTemplate !== undefined ? { emailTemplate: sanitizeEmailTemplate(dto.emailTemplate) } : {}),
      },
      { new: true, runValidators: true },
    );
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }
}
