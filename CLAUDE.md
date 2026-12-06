# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

ShopEase: a single-artifact eCommerce app. One Node process serves both the React (Vite) SPA and the Express `/api`, backed by Neon Postgres. There are no tests or linter configured.

## Commands

- `npm run dev` — starts Express with Vite embedded as middleware (one process, one port, http://localhost:3000, HMR works). Needs `DATABASE_URL` in `.env` (see `.env.example`); the server exits at startup without it.
- `npm run build && npm start` — production: `vite build` to `dist/`, then Express serves `dist/` plus a SPA fallback. This is exactly what Render runs.
- Node is not on PATH on the dev machine; use fnm: `eval "$(/opt/homebrew/bin/fnm env)" && fnm use 20`.

## Architecture

- **Single process, dev and prod differ in one branch** (`server/index.js`): dev mounts Vite middleware, prod serves static `dist/`. `vite` is a devDependency, so deploy builds must install dev deps (`npm ci --include=dev`). Express is v5: catch-all routes must be `app.use(...)`, not `app.get('*')` (that path syntax throws at startup, and only in production mode).
- **Schema and seed live in code**: `server/db.js` runs `CREATE TABLE IF NOT EXISTS` and seeds products from `server/seed.js` only when the `products` table is empty. There are no migrations; changing seed data does not update an already-seeded database.
- **No auth yet**: every `/api` request needs an `X-Client-Id` header, an anonymous UUID the browser generates and keeps in localStorage (`src/lib/api.js`). Cart, wishlist and orders are scoped by it. When real auth is added, this is the seam to replace (middleware in `server/routes.js`).
- **Checkout is authoritative on the server** (`POST /api/orders`): one transaction locks product rows, checks stock, decrements stock, writes the order and clears the cart. The server recomputes totals (free shipping at $100+, otherwise $7.99, 8% tax). `src/lib/cart.js` duplicates those rules for display only, so change both together.
- **Frontend state** is a single context (`src/context/ShopContext.jsx`) that holds products, cart, wishlist and orders. Every mutation calls the API and replaces local state with the server's response. Errors surface as a toast, except `placeOrder`, which throws so the checkout form can show the message.
- **Support chat runs a local Claude agent** (`server/chat.js`, `src/components/ChatWidget.jsx`): the agent is `customer-support-agent` (`.claude/agents/`), called through the Claude Agent SDK `query()`. It has only the `Read` tool and answers solely from `src/faq/faq.pdf`, else "I don't know." It uses the developer's local Claude Code login, so it can only run on the laptop. Two modes from the same code: with `AGENT_URL` set (Render), `POST /api/chat` forwards to `AGENT_URL/api/agent/chat` with an `x-agent-secret` header; without it (laptop), `/api/chat` runs the agent directly and `/api/agent/chat` (guarded by `AGENT_SECRET`) serves the Render copy. To run it: laptop `.env` has `PORT=8080` and `AGENT_SECRET`; start `npm run dev` and `ngrok http 8080 --url <static-domain>`; Render has `AGENT_URL` (the ngrok URL) and the same `AGENT_SECRET`. If the laptop or tunnel is off, the Render chat returns 503 "Support is offline". The FAQ's address, contact details and promo dates are placeholders.
- The client uses `HashRouter`, so no server-side route handling is needed for SPA URLs.

## Deployment

Render web service `shopease` (free plan), auto-deploys from `main` of `AIArchitectsClub/ecommerce-9`. The service was created through the Render API, not as a Blueprint, so editing `render.yaml` does not change the live service; update its settings on Render too. `DATABASE_URL` is set on Render, never committed. `.env` is git-ignored. The free plan sleeps when idle, so cold starts take about 30–60s.
