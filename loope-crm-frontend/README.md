# Loope CRM frontend

Nuxt 4, Vue 3, Pinia, and Tailwind. The backend is in the sibling `loope-crm-backend` directory. See the workspace README for full setup and verification instructions.

```powershell
npm ci --include=optional
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Open `http://localhost:3195`.

Set `NUXT_PUBLIC_API_BASE` (default `http://localhost:5000/api`) and `NUXT_PUBLIC_SOCKET_URL` (default `http://localhost:5000`) to the actual browser-accessible API and Socket.IO addresses. The socket plugin honors this setting directly.

```powershell
npm run build
node .output/server/index.mjs
```

If the build reports a missing native binding after moving the project between operating systems, run `npm install --include=optional` and retry. Preserve `package-lock.json`.
