# SystemFlow

SystemFlow is an internal management system for creative agencies and small teams. It brings daily operations, client data, sales pipeline, team communication and an AI assistant into a single workspace.

The interface is a React single page application served by an Express API backed by SQLite. All monetary values are stored in BRL and converted only for display, so changing the display currency never rewrites the data.

## Features

### Workspace
- Personalized dashboard with large KPIs, financial flow, task overview and upcoming events
- Daily quick actions with smooth motion and a first-visit guided tour
- Four languages: Brazilian Portuguese, European Portuguese, English and Spanish
- Dark and light themes, fixed lime accent, square corners and compact density mode
- Integrated footer with subtle blur and notification center

### Operations
- **Tasks**: boards, columns, priorities, due dates and drag and drop
- **Calendar**: month, week and day views with categories and event details
- **Finance**: income, expenses, recurring entries, employees and monthly goals
- **Marketing / CRM**: customizable pipeline stages, deals, owners, priorities and a client timeline with notes, calls, meetings, emails, WhatsApp events, proposals and tasks

### Internal chat
- Group conversations and direct messages
- Per-member nicknames and role labels inside each room
- Editable message background colors
- Instant messaging with short polling, unread badges and read receipts
- Image and video attachments, emoji picker, message editing and deletion for everyone

### Clients
- Portfolio with company, contact, segment, status, contract dates and notes
- Monthly fee, media budget, services, tools and internal tags
- Search by any field plus status and service filters, with sorting by name, fee or budget

### Users and access
- Full user list with roles, presence status and admin badges
- Registration requests wait in an approval screen with live polling
- Administrators can approve, edit, kick or delete accounts and manage admin rights
- A minimum of one administrator is always enforced

### AI assistant
- Reads real system data through `/api/ai/overview` and answers questions through `/api/ai/chat`
- Covers finance, tasks, clients, CRM, calendar, team and chat
- Conversation history is kept locally in the browser
- A dedicated page demonstrates connecting the assistant to a phone through WhatsApp, with QR code, link code, permissions and an interactive phone preview

## Tech stack

- Frontend: React 19, TypeScript, Vite 8, React Router, Lucide icons, Recharts
- Backend: Node.js, Express 5, `node:sqlite`, bcryptjs, cookie-parser
- Data: SQLite with automatic schema creation and migrations on startup
- Styling: plain CSS with design tokens, no UI framework

## Requirements

- Node.js 22 or newer (Node 24 recommended for the built-in `node:sqlite` module)
- npm

## Getting started

```bash
git clone https://github.com/Gabriel-Tobar/SystemFlow.git
cd SystemFlow
npm install
```

### Development

Runs the API with automatic restart and the web app with hot reload:

```bash
npm run dev
```

Open `http://localhost:5173` for the web app. The API runs on port `8787`.

Individual processes:

```bash
npm run dev:api
npm run dev:web
```

### Production

```bash
npm run build
npm start
```

Open `http://localhost:8787`. The Express server serves the built frontend from `dist`.

`npm run build` also runs the TypeScript type check, so it is the fastest way to validate a change.

## Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | API and web app in watch mode |
| `npm run dev:api` | API only, with automatic restart |
| `npm run dev:web` | Vite dev server only |
| `npm run build` | Type check and production build |
| `npm start` | Start the production server |
| `npm run preview` | Preview the built frontend with Vite |

## Environment variables

All variables are optional.

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `8787` | Port used by the API and production server |
| `SYSTEMFLOW_DB` | `data/systemflow.db` | SQLite database file path |
| `COOKIE_SECURE` | unset | Set to `true` to require HTTPS for the session cookie |

## Seed data

On first run the database is created, migrated and populated with idempotent demo data: an initial administrator, a five-person team, clients, CRM stages and deals, and internal chat rooms. Registration requests created later stay pending until an administrator approves them.

Demo credentials are defined in `server/seed.js`. Change them before exposing this system publicly.

## Project structure

```
.
├── data/               SQLite database (ignored by git)
├── dist/               Production build (ignored by git)
├── public/             Favicon and static assets
├── server/
│   ├── db.js           Schema, migrations and database helpers
│   ├── index.js        Express API and static file server
│   ├── seed.js         Original demo data
│   └── seed-extras.js  Chat, clients, CRM and team seeds
├── src/
│   ├── components/     Shared UI components
│   ├── context/        App context, session and theme handling
│   ├── lib/            Formatting and date helpers
│   ├── pages/          Dashboard, tasks, calendar, finance, CRM, clients, chat, users, AI and settings
│   ├── styles/         Design tokens and page styles
│   ├── api.ts          Fetch wrapper
│   ├── i18n.ts         Generated translation dictionary
│   └── types.ts        Shared TypeScript types
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## API overview

| Group | Main endpoints |
| --- | --- |
| Auth | `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`, `GET /api/auth/status`, `POST /api/auth/logout` |
| Users | `GET/POST /api/users`, `PUT/DELETE /api/users/:id`, `POST /api/users/:id/approve`, `POST /api/users/:id/kick` |
| Clients | `GET/POST /api/clients`, `PUT/DELETE /api/clients/:id` |
| CRM | `GET /api/crm`, stage and deal CRUD, `PUT /api/crm/stages/reorder`, activity CRUD |
| Chat | `GET/POST /api/chat/rooms`, messages, read receipts, room edits and message edits |
| AI | `GET /api/ai/overview`, `POST /api/ai/chat` |
| System | `GET /api/health`, `GET /api/notifications`, `GET /api/export` |

All API responses use camelCase. Authorization is session cookie based, with separate checks for approved users and administrators.

## Internationalization

Translation keys are strictly typed through `TKey`. Every key must exist in all four languages. The dictionary in `src/i18n.ts` is generated from source JSON files, and new text must avoid typographic dashes to keep the visual style consistent.

## Design notes

- Global rule: `border-radius: 0 !important`, so all corners are square
- Accent color is always lime
- Amounts are stored in BRL and displayed through the selected currency
- The top bar is fixed with a solid background, with no transparency on scroll
- The logo has no hover rotation
- The guided tour only appears on the first visit

## License

Unlicensed. This project is private and all rights are reserved to the author.
