# Backend Requirements
# Road To IABA East Java Chapter

## 1. Project Overview

### 1.1 Description

Road To IABA East Java Chapter is a guest management and attendance system for managing invitations, participant registrations, QR Code generation, email invitations, and event check-in.

The system consolidates guests from two registration sources:

1. **Manual invitation:** Committee members enter guest information through the application.
2. **Google Form registration:** Participants submit a Google Form. Responses are stored in Google Sheets and automatically forwarded to the NestJS backend through Google Apps Script.

All guest records are stored in MongoDB Atlas. Each guest receives a unique QR Code that is validated by the backend during check-in.

### 1.2 Objectives

- Centralize all guest and participant records.
- Send digital invitations through Gmail SMTP.
- Integrate Google Forms and Google Sheets with the backend.
- Generate a unique QR Code for every guest for the event.
- Validate QR Codes and record attendance.
- Provide dashboard statistics for invitations and attendance.
- Prevent duplicate guests, invitations, and check-ins.

## 2. Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | Runtime |
| NestJS | Backend framework |
| TypeScript | Programming language |
| MongoDB Atlas | Database |
| Mongoose | MongoDB ODM |
| Gmail SMTP | Email transport |
| Nodemailer | Email sending |
| `qrcode` | QR Code generation |
| Google Sheets API | Spreadsheet reading and synchronization |
| Google Apps Script | Google Form submission webhook |
| JWT / Passport | Authentication |
| bcrypt | Password hashing |
| Swagger / OpenAPI | API documentation |
| class-validator | DTO validation |
| class-transformer | Request transformation |
| Jest | Automated testing |
| Helmet | HTTP security headers |

Recommended packages:

```bash
npm install @nestjs/config @nestjs/mongoose mongoose
npm install @nestjs/jwt @nestjs/passport passport passport-jwt
npm install bcrypt nodemailer qrcode googleapis
npm install @nestjs/swagger class-validator class-transformer
npm install helmet @nestjs/throttler @nestjs/schedule
npm install -D @types/bcrypt @types/nodemailer @types/qrcode
```

Send invitation emails directly through SMTP during the request, and persist the result for administrator review and retry.

## 3. System Architecture

```text
                         FRONTEND
                            |
                       HTTPS REST API
                            |
                       NESTJS BACKEND
                            |
       +--------------------+---------------------+
       |                    |                     |
       v                    v                     v
 Authentication       Guest Management        Dashboard
       |                    |
       |             +------+------+
       |             |             |
       |             v             v
       |        Invitations     QR Code
       |             |             |
       |             v             |
       |         Gmail SMTP        |
       |                           |
       +-------------+-------------+
                     |
                     v
                MongoDB Atlas
                     ^
                     |
             Attendance / Check-in
                     ^
                     |
                QR Scanner


 GOOGLE FORM -> GOOGLE SHEETS -> GOOGLE APPS SCRIPT
                                      |
                                HTTPS Webhook
                                      |
                                      v
                               NESTJS BACKEND
                                      |
                             Validate and deduplicate
                                      |
                             MongoDB + QR + Email
```

### 3.1 Architectural Requirements

- Use NestJS modular architecture.
- Separate modules, controllers, services, DTOs, schemas, guards, and utilities.
- Use dependency injection.
- Use environment variables for secrets and configuration.
- Use centralized exception handling and request validation.
- Use pagination, filtering, and sorting for list endpoints.
- Send invitation email through SMTP and persist delivery outcomes.
- Use database indexes and atomic operations for consistency.
- Version APIs under `/api/v1`.

## 4. Authentication and Committee Accounts

### 4.1 Authentication Requirements

- Login using email and password.
- Hash passwords using bcrypt.
- Issue short-lived JWT access tokens.
- Implement refresh-token rotation or secure session management.
- Provide logout and token/session invalidation.
- Provide authenticated user profile.
- Protect private endpoints with JWT guards.
- Apply role-based access control (RBAC).

### 4.2 Roles

| Role | Permissions |
|---|---|
| ADMIN | Full access, user management, guest management, invitations, integrations, reporting, audit logs |
| PANITIA | View guest list, search guests, scan QR Codes, record check-in, view permitted attendance data |

### 4.3 Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/auth/login` | Login with username and password |
| POST | `/api/v1/auth/refresh` | Refresh access token |
| POST | `/api/v1/auth/logout` | Logout |
| GET | `/api/v1/auth/profile` | Current user profile |
| PATCH | `/api/v1/auth/change-password` | Change password |
| GET | `/api/v1/users` | List committee accounts (Admin) |
| POST | `/api/v1/users` | Create committee account (Admin) |
| PATCH | `/api/v1/users/:id` | Update account (Admin) |
| PATCH | `/api/v1/users/:id/status` | Activate/deactivate account (Admin) |

User accounts have a unique, case-insensitive username for login, as well as a unique email address for account contact and invitations. The account seeder backfills usernames for existing records from the email local part without changing their passwords.

## 5. Event Management

Although the initial deployment is for one event, the data model must be event-based to support future events.

### 5.1 Event Fields

- `_id`
- `eventName`
- `eventDescription`
- `eventDate`
- `startTime`
- `endTime`
- `location`
- `venue`
- `status` (`UPCOMING`, `ONGOING`, `COMPLETED`)
- `createdAt`
- `updatedAt`

The initial event name must be **Road To IABA East Java Chapter**.

### 5.2 Requirements

- Admin can configure event information.
- Every guest, QR token, and attendance record must reference an event.
- Invitation templates must use the selected event's information.
- Dashboard statistics must be scoped to an event.

### 5.3 Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/events` | Create event |
| GET | `/api/v1/events` | List events |
| GET | `/api/v1/events/:id` | Event detail |
| PATCH | `/api/v1/events/:id` | Update event |

## 6. Guest Management

### 6.1 Registration Sources

The system must support:

- `MANUAL`: Guest entered by committee through the application.
- `GOOGLE_FORM`: Guest submitted through Google Form and synchronized from Google Sheets.

Both sources must create or associate records in the same `guests` collection.

### 6.2 Guest Fields

| Field | Type | Description |
|---|---|---|
| `_id` | ObjectId | Guest identifier |
| `eventId` | ObjectId | Event reference |
| `guestCode` | String | Unique guest code |
| `fullName` | String | Full name |
| `email` | String | Normalized email |
| `phoneNumber` | String | Phone number |
| `institution` | String | Organization |
| `position` | String | Job title |
| `guestCategory` | String | VIP, Speaker, Sponsor, General, etc. |
| `registrationSource` | String | MANUAL / GOOGLE_FORM |
| `externalRegistrations` | Array | External source identifiers |
| `registrationDate` | Date | Registration timestamp |
| `invitationStatus` | String | Derived/current invitation status |
| `createdAt` | Date | Creation timestamp |
| `updatedAt` | Date | Update timestamp |

External registration metadata should include `spreadsheetId`, `sheetName`, and `rowNumber`. A guest may have more than one source association without creating duplicate guest records.

### 6.3 Requirements

- Normalize email addresses (trim and lowercase).
- Generate unique guest codes.
- Check duplicates within the same event.
- Use event plus normalized email as the primary matching key, while handling missing or shared email addresses through an admin review process.
- Search by name, email, phone number, institution, and guest code.
- Filter by category, source, invitation status, and attendance status.
- Support pagination and sorting.
- Support create, read, update, and soft-delete operations.
- Do not delete attendance history when guest details are edited.
- Do not automatically overwrite existing guest details with spreadsheet values without a defined field-update policy.

### 6.4 Guest Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/guests` | Create guest |
| GET | `/api/v1/guests` | List guests |
| GET | `/api/v1/guests/:id` | Guest detail |
| PATCH | `/api/v1/guests/:id` | Update guest |
| DELETE | `/api/v1/guests/:id` | Soft-delete guest |
| POST | `/api/v1/guests/bulk` | Bulk create/import |
| GET | `/api/v1/guests/export` | Export guest data |

## 7. QR Code Management

### 7.1 Recommended Library

Use the Node.js package [`qrcode`](https://www.npmjs.com/package/qrcode).

It supports PNG, SVG, Data URL, and Buffer output and can be used to create an inline email image.

### 7.2 QR Token Requirements

- Generate a cryptographically random token using Node.js `crypto`.
- Do not encode personal information, email addresses, or sequential database IDs in the QR Code.
- Store only a hash of the raw token in the database.
- Associate each token with one guest and one event.
- Make tokens revocable.
- Generate a new token only when necessary, and revoke the previous token.
- Validate tokens on the backend, never solely in the frontend.
- Do not expose the raw token in logs or API responses unnecessarily.

Example QR payload:

```text
https://your-frontend-domain.example/check-in?token=<opaque-random-token>
```

The QR image should use PNG output, high contrast, adequate quiet zone, and error correction level Q or H. Test printed and mobile-screen scanning before production.

### 7.3 QR Token Fields

- `_id`
- `eventId`
- `guestId`
- `tokenHash`
- `status` (`ACTIVE`, `REVOKED`)
- `issuedAt`
- `revokedAt`
- `createdAt`

### 7.4 Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/qr/:guestId/generate` | Generate QR token and image |
| GET | `/api/v1/qr/:guestId` | Retrieve QR information for authorized user |
| POST | `/api/v1/qr/:guestId/regenerate` | Revoke old token and issue a new one |
| POST | `/api/v1/qr/:guestId/revoke` | Revoke token |

The raw QR token should be returned only when generating or delivering the QR Code, not when listing guest records.

## 8. Invitation and Email Management

### 8.1 Invitation Workflow: Manual

1. Committee member creates a guest.
2. Backend validates and stores the guest.
3. Backend creates a unique QR token.
4. Backend generates a QR image.
5. Backend creates an invitation email using an HTML template.
6. Backend sends the email through Gmail SMTP.
7. Backend records the result.

### 8.2 Invitation Workflow: Google Form

1. Participant submits Google Form.
2. Google Forms stores the response in the linked Google Sheets spreadsheet.
3. Google Apps Script receives the form-submit event.
4. Apps Script sends the response to the NestJS webhook.
5. Backend validates the webhook and registration data.
6. Backend checks whether the guest already exists.
7. Backend associates the spreadsheet row with the existing guest or creates a new guest.
8. Backend creates or reuses the appropriate active QR token.
9. Backend sends the invitation email if the guest has not already received an invitation.
10. Backend records processing and email status.

### 8.3 Email Provider

Use Nodemailer with Gmail SMTP.

Configuration:

- Host: `smtp.gmail.com`
- Port: `587` with STARTTLS, or `465` with TLS.
- Authentication: Gmail account and Google App Password where available.
- Store credentials in environment variables.
- Never use the normal Gmail account password in application configuration.

Gmail sending limits and account policies must be checked before bulk invitation campaigns. For large-scale sending, use a transactional email provider instead of relying on a personal Gmail account.

### 8.4 Email Content

The invitation email must include:

- Event name: Road To IABA East Java Chapter.
- Guest full name.
- Invitation message.
- Event date and time.
- Event location and venue.
- QR Code image embedded using CID or attached as a PNG.
- Instructions to present the QR Code at the entrance.
- Organizer/contact information.

Admins can configure a separate email subject, HTML body, and enabled data fields for each event. The editor supports bold, italic, underline, and participant/event placeholders; the participant QR code is embedded inline when enabled. The default template includes the event name, participant name and registration number, event date/time/location, invitation message, organizer contact, and QR code. Template HTML is sanitized before storage and sending.

### 8.5 Invitation Status

Use explicit statuses:

- `NOT_SENT`
- `QUEUED`
- `SENDING`
- `SMTP_ACCEPTED`
- `FAILED`

Do not label SMTP acceptance as confirmed inbox delivery. SMTP acceptance means the SMTP server accepted the message for processing.

### 8.6 Invitation Records

Create an `invitations` collection containing:

- `_id`
- `eventId`
- `guestId`
- `recipientEmail`
- `subject`
- `status`
- `providerMessageId`
- `attemptCount`
- `lastError`
- `queuedAt`
- `sentAt`
- `createdAt`
- `updatedAt`

Maintain an invitation history for each guest. Resending should create a new attempt/history entry rather than silently overwriting previous delivery records.

### 8.7 Email Delivery and Retry

- Send email synchronously through SMTP; the request waits for the SMTP result.
- Persist `SENDING`, `SMTP_ACCEPTED`, and `FAILED` delivery states.
- Record errors and allow authorized retry.
- Preserve webhook idempotency to prevent duplicate invitations.

### 8.8 Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/invitations/send/:guestId` | Send invitation |
| POST | `/api/v1/invitations/bulk-send` | Send bulk invitations |
| POST | `/api/v1/invitations/:id/retry` | Retry failed invitation |
| GET | `/api/v1/invitations` | List invitation history |
| GET | `/api/v1/invitations/:id` | Invitation detail |

## 9. Google Forms, Google Sheets, and Apps Script Integration

### 9.1 Recommended Integration Design

Use this integration flow:

```text
Google Form
    |
    v
Linked Google Sheets
    |
    v
Installable Apps Script trigger: On form submit
    |
    v
POST HTTPS request to NestJS webhook
    |
    v
NestJS validation + idempotency
    |
    v
MongoDB guest record
    |
    +----> QR token generation
    |
    +----> SMTP invitation email
```

Apps Script is the event bridge. QR generation, guest matching, database writes, and email delivery must remain in the NestJS backend.

### 9.2 Google Form Setup

- Create the Google Form with participant questions.
- Link the form to a Google Sheets response spreadsheet.
- Open the linked spreadsheet.
- Select **Extensions → Apps Script**.
- Add the Apps Script code provided below.
- Configure Script Properties.
- Create an installable trigger with event source **From spreadsheet** and event type **On form submit**.
- Authorize the script.
- Submit a test response and verify the backend receives it.

### 9.3 Apps Script Example

The Apps Script must be attached to the response spreadsheet, not run manually. It uses the installable spreadsheet form-submit event, which provides `e.namedValues`, `e.range`, and `e.source`.

```javascript
/**
 * Road To IABA East Java Chapter
 * Google Form -> Google Sheets -> NestJS
 *
 * Installable trigger:
 * Function: onFormSubmit
 * Event source: From spreadsheet
 * Event type: On form submit
 */

function onFormSubmit(e) {
  if (!e || !e.range || !e.source || !e.namedValues) {
    throw new Error("Invalid form-submit event. Do not run manually.");
  }

  const properties = PropertiesService.getScriptProperties();
  const webhookUrl = properties.getProperty("BACKEND_WEBHOOK_URL");
  const webhookSecret = properties.getProperty("GOOGLE_WEBHOOK_SECRET");

  if (!webhookUrl || !webhookSecret) {
    throw new Error("Missing webhook Script Properties.");
  }

  const sheet = e.range.getSheet();

  // The keys must exactly match the Google Form question titles.
  const values = e.namedValues;
  const getAnswer = (questionTitle) =>
    String((values[questionTitle] || [""])[0]).trim();

  const payload = {
    source: "GOOGLE_FORM",
    spreadsheetId: e.source.getId(),
    sheetName: sheet.getName(),
    rowNumber: e.range.getRow(),
    timestamp: new Date().toISOString(),
    guest: {
      fullName: getAnswer("Nama Lengkap"),
      email: getAnswer("Email"),
      phoneNumber: getAnswer("Nomor Telepon"),
      institution: getAnswer("Instansi"),
      position: getAnswer("Jabatan")
    }
  };

  if (!payload.guest.fullName || !payload.guest.email) {
    throw new Error("Required guest name or email is missing.");
  }

  const response = UrlFetchApp.fetch(webhookUrl, {
    method: "post",
    contentType: "application/json",
    headers: {
      "x-webhook-secret": webhookSecret
    },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  const statusCode = response.getResponseCode();
  const responseBody = response.getContentText();

  console.log("Backend status: " + statusCode);
  console.log("Backend response: " + responseBody);

  if (statusCode < 200 || statusCode >= 300) {
    throw new Error("Webhook failed with HTTP " + statusCode);
  }
}
```

**Important Apps Script notes:**

- Replace the question titles with the exact titles used in the actual Google Form.
- Add `BACKEND_WEBHOOK_URL` and `GOOGLE_WEBHOOK_SECRET` under Apps Script **Project Settings → Script Properties**.
- Do not hardcode secrets in the script source.
- The trigger owner must authorize the required permissions.
- `onFormSubmit(e)` must be triggered by an actual form submission; clicking Run in the editor does not provide the event object.
- Apps Script execution and URL Fetch quotas apply. Monitor execution failures and quota usage.
- Do not assume a failed trigger will be automatically retried. Provide a reconciliation/sync mechanism in the backend.

### 9.4 Webhook Endpoint

```http
POST /api/v1/integrations/google-sheets/webhook
```

Example request:

```json
{
  "source": "GOOGLE_FORM",
  "spreadsheetId": "SPREADSHEET_ID",
  "sheetName": "Form Responses 1",
  "rowNumber": 15,
  "timestamp": "2026-12-07T09:00:00.000Z",
  "guest": {
    "fullName": "John Doe",
    "email": "john@example.com",
    "phoneNumber": "08123456789",
    "institution": "Example Organization",
    "position": "Manager"
  }
}
```

### 9.5 Webhook Security

- Use HTTPS only.
- Validate a shared secret or HMAC signature.
- Store the secret in environment variables and Apps Script Script Properties.
- Compare secrets safely and never log them.
- Apply rate limiting.
- Validate payload size and DTO fields.
- Reject malformed or unauthorized requests.
- Do not expose this endpoint as a general public guest-creation endpoint.

For stronger request authentication, implement HMAC-SHA256 signatures with a timestamp and request-body digest to reduce replay risk. A static shared-secret header is acceptable as a minimum initial implementation when combined with HTTPS, rate limiting, and idempotency.

### 9.6 Idempotency and Duplicate Handling

Use a unique external submission key based on:

`spreadsheetId + sheetName + rowNumber`

Requirements:

- Create an integration submission record before processing.
- Enforce a unique database index on the external submission key.
- If the same webhook is received again, return the previous processing result without creating another guest or sending another invitation.
- Match an existing guest by event and normalized email.
- If a guest already exists from manual registration, associate the Google Sheets submission with that guest.
- Do not issue a second active QR token for the same guest and event.
- Do not send another invitation automatically if an invitation has already been accepted by SMTP, unless an authorized resend is requested.
- If processing fails after guest creation, allow safe retry of the remaining steps.

### 9.7 Google Sheets API Synchronization

Provide a fallback synchronization feature using Google Sheets API.

Admin must be able to:

- Configure spreadsheet ID and worksheet name.
- Select the target event for imported participants.
- Configure the worksheet data range, such as `A:K`.
- Configure the Google service account.
- Share the spreadsheet with the service account email with read access.
- Configure column mapping.
- Preview rows before importing.
- Import new records.
- Identify duplicates.
- View failed rows.
- Retry failed imports.

Do not store Google service-account private keys in the database as plain text. Prefer deployment secrets or a secure secret manager.

### 9.8 Integration Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/integrations/google-sheets/webhook` | Receive Apps Script submission |
| POST | `/api/v1/integrations/google-sheets/sync` | Start manual synchronization |
| GET | `/api/v1/integrations/google-sheets/preview` | Preview spreadsheet rows |
| GET | `/api/v1/integrations/google-sheets/logs` | View integration logs |
| POST | `/api/v1/integrations/google-sheets/retry/:id` | Retry failed submission |
| GET | `/api/v1/integrations/google-sheets/status` | Integration status |

## 10. Attendance and QR Check-in

### 10.1 Workflow

1. Guest arrives and presents the QR Code.
2. Committee member scans the code using the frontend camera scanner.
3. Frontend sends the raw token to the backend over HTTPS.
4. Backend hashes the token and finds the matching active token.
5. Backend validates the event and guest.
6. Backend checks whether the guest has already checked in.
7. Backend atomically records attendance.
8. Backend returns guest information and check-in result.
9. Frontend displays success or a meaningful rejection message.
10. Dashboard statistics reflect the new attendance record.

### 10.2 Attendance Collection

Fields:

- `_id`
- `eventId`
- `guestId`
- `checkInTime`
- `checkInBy`
- `checkInMethod` (`QR_CODE`, `MANUAL`)
- `notes`
- `createdAt`

### 10.3 Requirements

- Only active QR tokens may be checked in.
- QR token must belong to the selected event.
- Each guest may have only one successful check-in per event.
- Use an atomic operation and a unique compound index on `eventId + guestId`.
- Record the authenticated committee user.
- Support manual check-in with authorization and audit logging.
- Provide a clear `ALREADY_CHECKED_IN` response for duplicate scans.
- Do not trust attendance status supplied by the frontend.

### 10.4 Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/attendance/check-in` | Validate QR and check in |
| POST | `/api/v1/attendance/manual` | Manual check-in |
| GET | `/api/v1/attendance` | List attendance |
| GET | `/api/v1/attendance/:guestId` | Guest attendance detail |
| GET | `/api/v1/attendance/export` | Export attendance |

Example check-in request:

```json
{
  "eventId": "EVENT_OBJECT_ID",
  "token": "RAW_QR_TOKEN"
}
```

Successful response:

```json
{
  "success": true,
  "message": "Guest successfully checked in",
  "data": {
    "guestCode": "IABA-00001",
    "fullName": "John Doe",
    "institution": "Example Organization",
    "attendanceStatus": "CHECKED_IN",
    "checkInTime": "2026-12-07T09:30:00.000Z"
  }
}
```

Duplicate response:

```json
{
  "success": false,
  "code": "ALREADY_CHECKED_IN",
  "message": "This guest has already checked in"
}
```

## 11. Dashboard and Reporting

### 11.1 Dashboard Metrics

Provide:

- Total registered guests.
- Total invitations queued.
- Total invitations accepted by SMTP.
- Total invitations failed.
- Total guests checked in.
- Total guests not yet checked in.
- Attendance percentage.
- Recent check-ins.
- Guest list with invitation and attendance status.

### 11.2 Calculation Rules

- `totalGuests`: valid, non-deleted guests for the event.
- `totalAttended`: guests with a successful attendance record.
- `totalNotCheckedIn`: total guests minus total attended.
- `attendancePercentage`: total attended divided by total guests, multiplied by 100.
- Invitation metrics must be calculated from invitation records, not inferred from guest count.

Before the event is completed, use **Not Yet Checked In** rather than claiming that every non-checked-in guest is absent. After the event, the dashboard may label them as **Not Attended**.

### 11.3 Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/dashboard/overview` | Main statistics |
| GET | `/api/v1/dashboard/attendance` | Attendance statistics |
| GET | `/api/v1/dashboard/invitations` | Invitation statistics |
| GET | `/api/v1/dashboard/recent-checkins` | Recent check-ins |
| GET | `/api/v1/dashboard/guests` | Guest summary |

Use MongoDB aggregation pipelines and indexes for dashboard queries.

## 12. Audit Logs

Record important actions:

- Login and logout.
- Create, update, and delete guest.
- Send and retry invitation.
- Generate, regenerate, and revoke QR token.
- Successful and rejected check-in attempts where appropriate.
- Manual attendance.
- Google Sheets synchronization.
- User and configuration changes.

Audit log fields:

- `userId`
- `action`
- `module`
- `description`
- `targetId`
- `ipAddress`
- `userAgent`
- `createdAt`

Only authorized administrators may view audit logs. Do not store passwords, raw QR tokens, SMTP credentials, or webhook secrets in logs.

## 13. MongoDB Atlas Collections and Indexes

Required collections:

| Collection | Purpose |
|---|---|
| `users` | Committee accounts |
| `events` | Event configuration |
| `guests` | Central guest database |
| `qr_tokens` | Hashed QR token records |
| `invitations` | Invitation and delivery history |
| `attendances` | Check-in records |
| `integration_submissions` | Idempotency and processing state for Google Form rows |
| `integration_logs` | Integration execution logs |
| `audit_logs` | Administrative activity |

Recommended indexes:

- `users`: unique `email`.
- `events`: `status`, `eventDate`.
- `guests`: unique `guestCode`; compound `eventId + normalizedEmail`; `registrationSource`; `guestCategory`.
- `qr_tokens`: unique `tokenHash`; `eventId + guestId + status`.
- `attendances`: unique compound `eventId + guestId`; `checkInTime`.
- `integration_submissions`: unique compound external submission key.
- `invitations`: `guestId`, `eventId`, `status`, `createdAt`.

Use transactions where appropriate and supported by the MongoDB Atlas deployment. Enforce uniqueness through indexes rather than relying only on application-level checks.

## 14. API Standards and Swagger

### 14.1 API Prefix

All endpoints must use:

```text
/api/v1/
```

### 14.2 Standard Success Response

```json
{
  "success": true,
  "message": "Operation successful",
  "data": {},
  "meta": null
}
```

### 14.3 Standard Error Response

```json
{
  "success": false,
  "message": "Validation failed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": []
  }
}
```

### 14.4 HTTP Status Codes

| Code | Meaning |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 400 | Invalid request |
| 401 | Unauthenticated |
| 403 | Forbidden |
| 404 | Resource not found |
| 409 | Duplicate or conflicting operation |
| 422 | Validation failure |
| 429 | Rate limit exceeded |
| 500 | Internal server error |
| 503 | External dependency unavailable |

### 14.5 Swagger

- Use `@nestjs/swagger`.
- Document every endpoint, DTO, query parameter, and response.
- Configure JWT Bearer authentication.
- Organize endpoints using tags.
- Provide request and response examples.
- Restrict or disable Swagger in production if required.

Development URL:

```text
http://localhost:3000/api/docs
```

Documentation: https://docs.nestjs.com/recipes/swagger

## 15. Security Requirements

- JWT authentication and RBAC.
- bcrypt password hashing.
- DTO validation and payload-size limits.
- Helmet security headers.
- CORS allowlist.
- Rate limiting for login and webhook endpoints.
- HTTPS in production.
- Secure secret management.
- Hashed QR tokens at rest.
- Webhook authentication and replay protection.
- Atomic check-in operations.
- Restricted access to personal guest information.
- No sensitive credentials in source control or logs.
- Validate uploaded files if file upload is implemented.
- Use least-privilege access for Google service accounts.

## 16. Environment Variables

Create `.env.example`:

```env
# Application
NODE_ENV=development
PORT=3000
APP_NAME="Road To IABA East Java Chapter"
API_PREFIX=api/v1
FRONTEND_URL=http://localhost:3001
PUBLIC_APP_URL=http://localhost:3001

# MongoDB Atlas
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/iaba_guest_db

# JWT
JWT_SECRET=replace_with_strong_random_secret
JWT_EXPIRES_IN=15m
JWT_REFRESH_SECRET=replace_with_another_strong_secret
JWT_REFRESH_EXPIRES_IN=7d

# Gmail SMTP
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your_email@gmail.com
SMTP_PASSWORD=your_gmail_app_password
SMTP_FROM_NAME="Road To IABA East Java Chapter"
SMTP_FROM_EMAIL=your_email@gmail.com

# Google Sheets
GOOGLE_CLIENT_EMAIL=service-account@project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="replace_with_private_key"
GOOGLE_SHEET_ID=your_spreadsheet_id
GOOGLE_SHEET_RANGE="Form Responses 1!A:K"
GOOGLE_WEBHOOK_SECRET=replace_with_strong_random_secret

# QR Code
QR_CODE_SIZE=400
QR_CODE_ERROR_CORRECTION=H

# Swagger
SWAGGER_ENABLED=true
```

Never commit `.env` or real credentials. Keep `.env.example` free of real secrets. Validate required environment variables at application startup.

## 17. Recommended NestJS Folder Structure

```text
src/
├── main.ts
├── app.module.ts
├── common/
│   ├── decorators/
│   ├── filters/
│   ├── guards/
│   ├── interceptors/
│   ├── pipes/
│   ├── enums/
│   ├── interfaces/
│   └── utils/
├── config/
│   ├── app.config.ts
│   ├── database.config.ts
│   ├── jwt.config.ts
│   ├── mail.config.ts
│   └── google.config.ts
├── modules/
│   ├── auth/
│   ├── users/
│   ├── events/
│   ├── guests/
│   ├── invitations/
│   ├── qr-code/
│   ├── attendance/
│   ├── dashboard/
│   ├── mail/
│   ├── google-sheets/
│   ├── integrations/
│   └── audit-logs/
└── database/
    ├── database.module.ts
    └── database.providers.ts
```

Each feature module should contain its controller, service, DTOs, schemas, and tests as appropriate.

## 18. Testing Requirements

### 18.1 Unit Tests

- Authentication and authorization.
- Guest creation and duplicate matching.
- QR token generation and validation.
- Invitation sending, failure recording, and retry.
- Google Sheets payload mapping.
- Webhook authentication and idempotency.
- Attendance validation and atomic check-in.
- Dashboard calculations.

### 18.2 Integration Tests

- MongoDB Atlas connection.
- Login and JWT validation.
- Manual guest creation.
- QR generation and email sending (use a test SMTP transport in automated tests).
- Google webhook request processing.
- Duplicate webhook handling.
- Existing manual guest matched to Google Form submission.
- Duplicate check-in rejection.
- Dashboard aggregation.

### 18.3 End-to-End Scenarios

**Scenario A: Manual Invitation**

1. Admin logs in.
2. Admin creates a guest.
3. Backend generates a QR token.
4. Backend sends an invitation email through SMTP.
5. Guest receives the QR Code.
6. Committee scans the QR Code.
7. Backend validates the token and records attendance.
8. Dashboard reflects the attendance.

**Scenario B: Google Form Registration**

1. Participant submits Google Form.
2. Response appears in Google Sheets.
3. Apps Script trigger sends a webhook.
4. Backend authenticates and validates the payload.
5. Backend creates or matches the guest.
6. Backend creates or reuses the active QR token.
7. Backend sends the invitation email through SMTP.
8. Guest presents the QR Code at the event.
9. Committee scans the QR Code.
10. Backend records attendance.
11. Dashboard updates.

## 19. Deployment Requirements

- Deploy NestJS backend to a cloud hosting platform.
- Use MongoDB Atlas for production database.
- Configure production secrets securely.
- Configure Gmail SMTP or a transactional email provider.
- Configure Google Sheets API access.
- Expose the webhook through HTTPS.
- Configure CORS for the production frontend.
- Provide health-check endpoint.
- Implement structured logs and error monitoring.
- Implement graceful shutdown.
- Restrict Swagger in production where appropriate.

Health endpoint:

```http
GET /api/v1/health
```

## 20. Development Phases

### Phase 1: Foundation

- Initialize NestJS and TypeScript.
- Configure MongoDB Atlas.
- Configure environment validation.
- Configure Swagger.
- Implement global validation and exception handling.

### Phase 2: Authentication and Guest Management

- Implement users and roles.
- Implement login and JWT.
- Implement guest CRUD.
- Implement duplicate guest matching.

### Phase 3: QR Code and Invitations

- Implement secure QR tokens.
- Generate QR images with `qrcode`.
- Configure Gmail SMTP.
- Create invitation templates.
- Implement synchronous email sending and authorized retry.
- Implement invitation history.

### Phase 4: Google Integration

- Configure Google Sheets API.
- Configure Apps Script webhook.
- Implement webhook security and idempotency.
- Implement data mapping and duplicate handling.
- Implement spreadsheet preview and manual synchronization.

### Phase 5: Attendance

- Implement QR validation.
- Implement atomic check-in.
- Implement manual check-in.
- Implement attendance history.

### Phase 6: Dashboard and Reporting

- Implement dashboard aggregations.
- Implement guest and attendance lists.
- Implement export.
- Implement audit logs.

### Phase 7: Testing and Deployment

- Unit, integration, and E2E tests.
- Security review.
- Production deployment.
- End-to-end rehearsal using test participants and printed QR Codes.

## 21. Acceptance Criteria

- [ ] Admin and panitia can log in.
- [ ] JWT and role permissions work correctly.
- [ ] Guest CRUD works.
- [ ] Manual registration stores guests in MongoDB Atlas.
- [ ] Google Form submissions reach the backend through Apps Script.
- [ ] Google Sheets synchronization works.
- [ ] Duplicate submissions do not create duplicate guests.
- [ ] Each guest has one active QR token per event.
- [ ] QR Code is included in invitation email.
- [ ] Email sending status and failures are recorded.
- [ ] Failed email jobs can be retried safely.
- [ ] QR Code validation works.
- [ ] Duplicate check-ins are rejected.
- [ ] Check-in records identify the guest, event, and committee user.
- [ ] Dashboard statistics are accurate.
- [ ] Not-yet-checked-in guests are distinguished from confirmed absentees.
- [ ] Swagger documents the API.
- [ ] Security and integration tests pass.
- [ ] Production deployment uses HTTPS and secure secrets.

## 22. Official References

- NestJS: https://docs.nestjs.com/
- NestJS Swagger: https://docs.nestjs.com/openapi/introduction
- MongoDB Atlas: https://www.mongodb.com/docs/atlas/
- Mongoose: https://mongoosejs.com/docs/
- Nodemailer: https://nodemailer.com/
- QRCode npm package: https://www.npmjs.com/package/qrcode
- Google Sheets API: https://developers.google.com/workspace/sheets/api
- Google Apps Script installable triggers: https://developers.google.com/apps-script/guides/triggers/installable
- Google Apps Script event objects: https://developers.google.com/apps-script/guides/triggers/events
- Google Apps Script URL Fetch: https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app
- Gmail SMTP: https://support.google.com/mail/answer/185833

---

## Final Development Goal

Build a secure, modular, and maintainable NestJS backend for Road To IABA East Java Chapter. The backend must centralize manual guest invitations and Google Form registrations, generate unique QR Codes, send email invitations, validate check-ins, and provide accurate attendance reporting through MongoDB Atlas.
