# Banao

Banao is a Canva/Adobe Express-style design tool for India — simple templates and a drag-and-drop
editor, priced lower than Canva. This repo starts as a web app (Node.js + React); Android/iOS
apps are planned for later.

## Stack

- **Frontend**: React (Vite) + [react-konva](https://konvajs.org/docs/react/index.html) for the
  canvas editor, React Router for navigation.
- **Backend**: Node.js + Express, [Prisma](https://www.prisma.io/) ORM, PostgreSQL.
- **Auth**: Email/password with JWT.

## Project layout

```
backend/    Express API (auth, projects, templates)
frontend/   React app (dashboard, canvas editor, export)
```

## Getting started

### Backend

```bash
cd backend
cp .env.example .env   # fill in DATABASE_URL and JWT_SECRET
npm install
npm run prisma:migrate # creates the Postgres schema
npm run dev             # starts on http://localhost:4000
```

### Frontend

```bash
cd frontend
cp .env.example .env   # set VITE_API_URL if not http://localhost:4000
npm install
npm run dev             # starts on http://localhost:5173
```

## MVP features (current scope)

- Sign up / log in
- Start a design from a few preset sizes (Instagram post/story, poster, YouTube thumbnail)
- Canvas editor: add text, rectangles, and uploaded images; drag, resize, delete
- Save designs to your account
- Export design as PNG

## Planned next

- Template library with real designs (backed by the `Template` model)
- More shapes, fonts, and color palettes
- PDF export
- Paid plans / usage limits
- Mobile apps (Android/iOS) once the web app stabilizes
