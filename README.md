# Debatool

**Debatool is a debate moderator's control room.** Build a debate format, assign speakers, run the schedule with precise timers, manage audio cues, and open a clean presentation display for the audience.

## What is included

- **Dashboard:** create, rename, duplicate, delete, import, export, and template debate projects.
- **Debate builder:** define the sides, participants, speaking order, response rounds, durations, timer behavior, warnings, and presentation settings.
- **Live room:** run the debate with start, pause, resume, reset, skip, previous/next, time adjustment, general timer, and keyboard shortcuts.
- **Audio studio:** add local audio tracks, arrange playlists, set stage-specific tracks, and configure sound effects and levels.
- **Presentation display:** open a separate, simplified screen for a projector or second monitor.
- **Session history:** review completed sessions and export their records.
- **Languages:** English, Georgian, and Russian.
- **Themes:** dark and light modes.

## Run locally

Requirements: Node.js 20.9 or newer and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Production build:

```bash
npm run typecheck
npm run lint
npm run build
npm start
```

## Deployment

Debatool is a Next.js application. The simplest deployment path is **Vercel**:

1. Import this GitHub repository into Vercel.
2. Keep the framework preset set to **Next.js**.
3. Leave the build command and output directory at their defaults.
4. Deploy. No database URL or server-side storage credentials are required.

The repository also runs type-check, lint, and production-build checks through GitHub Actions.

## Data and privacy model

Debatool currently works **locally in the browser**. Debate projects, templates, preferences, live timer state, and session history are stored in that browser's local storage. This means:

- No account or database setup is needed.
- Data does not automatically synchronize between different browsers, devices, or moderators.
- Use the JSON export/import controls to move a debate project between devices.
- Audio files are selected locally in the browser; the app does not upload them to a server.

The presentation window is intended to run in the same browser profile as the moderator's control window. For a remote multi-device production room, a shared backend and real-time synchronization would be a separate future feature.

## Project commands

- `npm run dev` — local development server.
- `npm run build` — production build.
- `npm start` — serve the production build.
- `npm run typecheck` — TypeScript checks.
- `npm run lint` — ESLint checks.
