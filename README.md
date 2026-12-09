# IABA East Java Chapter Backend

NestJS REST API for event registration, invitations, QR check-in, attendance, and reporting. All backend project files are kept in this `backend` directory.

## Requirements

- Node.js 20+
- MongoDB Atlas (or a MongoDB replica set for transactions)
- Gmail SMTP App Password for invitation delivery
- Google service-account credentials for spreadsheet sync (optional)

## Run locally

```powershell
Copy-Item .env.example .env
npm install
npm run seed:users
npm run start:dev
```

Set strong `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `GOOGLE_WEBHOOK_SECRET` values in `.env`; JWT secrets must contain at least 32 characters. Configure `MONGODB_URI`. SMTP and Google Sheets settings can remain unset until those integrations are used.
For deployment, set `FRONTEND_URL` to the deployed frontend origin and set `CORS_ORIGINS` to the allowed frontend origin(s), comma-separated. If `CORS_ORIGINS` is unset, the backend uses `FRONTEND_URL` for CORS.

The example configures Admin as `admin` / `admin.iaba@example.com` and Panitia as `panitia` / `panitia.iaba@example.com`. Run the account seeder from an interactive terminal before starting the backend:

```powershell
npm run seed:users
```

For each account that does not already exist, the seeder prompts for its password without displaying typed characters; passwords must be at least 8 characters. The seeder assigns usernames to legacy accounts using their email local part, creates the unique username index, and creates the configured Admin and Panitia accounts when absent. If a configured seed email already belongs to an account, its username is aligned with the configured username; existing account passwords are never changed. The initial event, **Road To IABA East Java Chapter**, is created automatically and can be configured through the event API. Creating a guest through `POST /api/v1/guests` sends its invitation synchronously through SMTP; bulk guest creation leaves sending under explicit admin control.

Invitation sending requires valid SMTP settings and completes during the request. Successful sends are recorded as `SMTP_ACCEPTED`; failures are recorded as `FAILED` and can be retried by an administrator. Existing `QUEUED` invitations from earlier Redis-backed versions can be resumed with the admin send endpoint.

- API base: `http://localhost:3001/api/v1`
- Swagger: `http://localhost:3001/api/v1/docs` (development only)
- Health: `http://localhost:3001/api/v1/health`
- Readiness: `http://localhost:3001/api/v1/ready` (returns HTTP 503 until MongoDB is connected)

## Google Forms webhook

Create an installable **From spreadsheet → On form submit** Apps Script trigger and configure `BACKEND_WEBHOOK_URL` and `GOOGLE_WEBHOOK_SECRET` in Script Properties. The sample handler is in [`src/modules/integrations/google-apps-script.js`](./src/modules/integrations/google-apps-script.js). Update the field question titles to match the actual form. Duplicate rows are idempotent by spreadsheet, sheet, and row.

For manual spreadsheet sync, share the configured sheet with the service-account email and set `GOOGLE_SHEET_ID`, `GOOGLE_SHEET_RANGE`, `GOOGLE_CLIENT_EMAIL`, and `GOOGLE_PRIVATE_KEY`.
An administrator may persist the spreadsheet ID, worksheet, target event, data range (for example `A:K`), and column mapping through `POST /api/v1/integrations/google-sheets/config`; service-account credentials remain environment secrets. The Integrasi Google Sheets page uses these saved settings for preview and synchronization.
To import existing form responses, configure the header mapping and use **Sinkronkan** on the Integrasi Google Sheets admin page. It reads all existing response rows, creates or associates guest records, and sends invitations to guests without an accepted or pending invitation. Repeating the sync is safe and does not resend invitations that were already accepted by SMTP.

## Validation

```powershell
npm run build
npm test -- --runInBand
```

API endpoints are versioned under `/api/v1`. Authenticated routes require a Bearer access token. The default initial administrator credentials are never generated; provide them explicitly through deployment secrets.
