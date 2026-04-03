# SchoolSphere

SchoolSphere is a working school management system demo for a new school. It combines a modern front end with a lightweight Node backend and persistent JSON data, so the portal behaves like a small real application rather than a static concept page.

## Current capabilities

- Demo login for admin, teacher, parent, and student roles
- Role-based dashboard content after sign-in
- Public admissions request form
- Announcement posting for admin and teacher roles
- Role-targeted messaging
- Fee visibility and demo payment recording
- JSON-backed storage that updates when actions are submitted

## Run locally

```bash
node server.js
```

Open `http://localhost:3000`.

## Demo accounts

- Admin: `admin@schoolsphere.edu` / `admin123`
- Teacher: `teacher@schoolsphere.edu` / `teacher123`
- Parent: `parent@schoolsphere.edu` / `parent123`
- Student: `student@schoolsphere.edu` / `student123`

## Project structure

- `index.html` - marketing page, login area, and live dashboard shell
- `styles.css` - visual design and responsive layout
- `script.js` - frontend state, API calls, and rendering
- `server.js` - Node HTTP server and API routes
- `data/db.json` - persistent demo data for the school
- `package.json` - start script for Node hosting
- `render.yaml` - starter config for deploying to Render

## Deploy online

This version is now a Node app, so it should be deployed to a Node-capable host such as Render, Railway, or a VPS.

### Render example

1. Push the folder to GitHub.
2. Create a new Web Service on Render.
3. Use `node server.js` as the start command.
4. Render will inject `PORT` automatically.

## Recommended production upgrades

- Replace JSON storage with PostgreSQL or MySQL
- Hash passwords and use secure cookie sessions
- Integrate email, SMS, and payment gateways
- Add stronger audit logs and permission rules
