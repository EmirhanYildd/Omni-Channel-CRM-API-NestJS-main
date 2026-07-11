# Omni Channel CRM

This repository now contains the NestJS backend in the project root and a
React + Vite frontend under [`frontend/`](/c:/Users/berka/omni-channel-crm-api/frontend).

## Structure

- `src/`: NestJS backend
- `prisma/`: Prisma schema, seed, and migrations
- `frontend/`: React application for auth, onboarding, dashboard, people, and admin flows
- `docs/change-audit/`: generated audit and learning documents
- [`docs/team-setup-tr.md`](/c:/Users/berka/omni-channel-crm-api/docs/team-setup-tr.md): Turkish setup guide for teammates joining the project

## Backend

```bash
npm install
npm run start:dev
```

Backend runs on `http://localhost:3000`.

## Frontend

```bash
npm run frontend:install
npm run frontend:dev
```

Frontend runs on `http://localhost:5173`.

Use `VITE_API_URL` inside [`frontend/.env.example`](/c:/Users/berka/omni-channel-crm-api/frontend/.env.example)
to point the frontend at the Nest API.

## Environment

Add `FRONTEND_ORIGIN` to the backend environment when running the frontend in
development.

```env
FRONTEND_ORIGIN=http://localhost:5173
```

## Build

```bash
npm run build
npm run frontend:build
```
