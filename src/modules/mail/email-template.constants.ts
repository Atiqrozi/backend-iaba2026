export const EMAIL_TEMPLATE_FIELD_KEYS = [
  'guest.fullName',
  'guest.guestCode',
  'guest.email',
  'guest.phoneNumber',
  'guest.institution',
  'guest.position',
  'guest.guestCategory',
  'event.eventName',
  'event.eventDate',
  'event.startTime',
  'event.endTime',
  'event.location',
  'event.venue',
  'event.eventDescription',
  'event.invitationMessage',
  'event.organizerContact',
  'qrCode',
] as const;

export const DEFAULT_EMAIL_TEMPLATE_FIELDS: string[] = [
  'guest.fullName',
  'guest.guestCode',
  'event.eventName',
  'event.eventDate',
  'event.startTime',
  'event.endTime',
  'event.location',
  'event.venue',
  'event.invitationMessage',
  'event.organizerContact',
  'qrCode',
];

export const DEFAULT_EMAIL_SUBJECT = 'Invitation: {{event.eventName}}';
export const DEFAULT_EMAIL_TEMPLATE = `<p>Dear {{guest.fullName}},</p>
<p>{{event.invitationMessage}}</p>
<p>Please save and present the QR code below to our staff at the registration desk.</p>
<p>{{qrCode}}</p>
<p>Registration No.: {{guest.guestCode}}</p>
<p><strong>Event details:</strong></p>
<p>{{event.eventName}}<br>{{event.eventDate}}<br>{{event.startTime}} - {{event.endTime}}<br>{{event.location}} {{event.venue}}</p>
<p>For further information, please contact {{event.organizerContact}}</p>`;
