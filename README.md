<div align="center">

# Esplitter

**Offline-first group expense tracker for friends, roommates, and trip groups.**

Split bills, track who owes whom, and settle up — even with no signal.

![Status](https://img.shields.io/badge/status-active-success)
![Node](https://img.shields.io/badge/node-%3E%3D18-339933?logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)
![PRs](https://img.shields.io/badge/PRs-welcome-brightgreen)

</div>

---

## Highlights

- **Offline-first UX** — add expenses without internet; auto-sync when back online
- **Flexible splits** — equal, custom amount, or percentage
- **Group management** — invite codes, join requests, admin transfer
- **Settlement tracking** — record payments with pending/paid/confirmed states
- **UPI integration** — generate payment links for Indian users
- **Idempotent sync** — safe retries, no duplicate transactions
- **Bandwidth-efficient** — paginated pull with `hasMore` + optional `groupIds` filter

---

## Tech Stack

<table>
  <tr>
    <td align="center" width="96">
      <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/javascript/javascript-original.svg" width="48" height="48" alt="JavaScript" />
      <br>JavaScript
    </td>
    <td align="center" width="96">
      <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/html5/html5-original.svg" width="48" height="48" alt="HTML5" />
      <br>HTML5
    </td>
    <td align="center" width="96">
      <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/css3/css3-original.svg" width="48" height="48" alt="CSS3" />
      <br>CSS3
    </td>
    <td align="center" width="96">
      <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/nodejs/nodejs-original.svg" width="48" height="48" alt="Node.js" />
      <br>Node.js
    </td>
    <td align="center" width="96">
      <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/express/express-original.svg" width="48" height="48" alt="Express" />
      <br>Express
    </td>
    <td align="center" width="96">
      <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/sequelize/sequelize-original.svg" width="48" height="48" alt="Sequelize" />
      <br>Sequelize
    </td>
    <td align="center" width="96">
      <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/mysql/mysql-original.svg" width="48" height="48" alt="MySQL" />
      <br>MySQL
    </td>
    <td align="center" width="96">
      <img src="https://cdn.jsdelivr.net/gh/devicons/devicon/icons/sqlite/sqlite-original.svg" width="48" height="48" alt="SQLite" />
      <br>SQLite
    </td>
  </tr>
</table>

| Layer | Stack |
| --- | --- |
| **Frontend** | Vanilla JS · HTML5 · CSS3 · Dexie (IndexedDB) · Service Worker |
| **Backend** | Node.js 18+ · Express · Sequelize ORM |
| **Database** | MySQL 8.4 (production) · SQLite (development) |
| **Auth** | JWT access token + HTTP-only refresh cookie |
| **Security** | Helmet · CORS · rate limiting · bcrypt |

---

## Architecture

```
┌──────────────────┐       ┌──────────────────┐       ┌──────────────────┐
│   Browser (SPA)  │       │  Express Server  │       │   MySQL / SQLite │
│                  │       │                  │       │                  │
│  Dexie queue ───>│ POST  │  /api/sync       │       │                  │
│  Service Worker  │──────>│  push + pull     │──────>│  Users           │
│  Offline cache   │<──────│  (paginated)     │<──────│  Groups          │
│                  │       │                  │       │  Transactions    │
└──────────────────┘       └──────────────────┘       └──────────────────┘
       offline-first          idempotent by clientId       atomic mutations
```

- Client writes to a local IndexedDB queue first — UI never blocks on network.
- `/api/sync` is a single endpoint that **pushes pending ops** and **pulls server updates** in one round trip.
- Server de-duplicates by `clientId`, so retries are safe.

---

## Quick Start

```bash
# 1. Clone & install
git clone <repo-url> esplitter
cd esplitter
npm install

# 2. Configure
cp .env.example .env    # then edit values

# 3. Run
npm start
```

Open [http://localhost:3000](http://localhost:3000).

<details>
<summary><b>Windows / PowerShell setup</b></summary>

```powershell
# Free port 3000 if something is already bound
$p = Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue
if ($p) { Stop-Process -Id $p.OwningProcess -Force }

# Start MySQL 8.4
Start-Process "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe" `
  -ArgumentList "--datadir=C:\mysql_data" -NoNewWindow
Start-Sleep -Seconds 5

# Create DB (first time only)
& "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -u root `
  -e "CREATE DATABASE IF NOT EXISTS esplitter CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

npm start
```
</details>

---

## Environment Variables

| Key | Required | Default | Description |
| --- | :---: | --- | --- |
| `PORT` | no | `3000` | HTTP port |
| `NODE_ENV` | no | `development` | `development` / `production` |
| `JWT_SECRET` | **yes** | — | Secret for signing access tokens |
| `DB_DIALECT` | no | `mysql` | `mysql` or `sqlite` |
| `DB_HOST` | mysql | `localhost` | MySQL host |
| `DB_PORT` | mysql | `3306` | MySQL port |
| `DB_NAME` | mysql | `esplitter` | Database name |
| `DB_USER` | mysql | `root` | DB username |
| `DB_PASSWORD` | mysql | — | DB password |
| `DB_SQLITE_PATH` | sqlite | `./esplitter.db` | SQLite file path |

---

## Project Structure

```
esplitter/
├── server/           # Express app
│   ├── config/       # DB configuration
│   ├── controllers/  # Business logic
│   ├── lib/          # Helpers (idempotency, logging, runAtomic)
│   ├── middleware/   # Auth & validation
│   ├── models/       # Sequelize models
│   ├── routes/       # API routes
│   └── services/     # Domain services (balances)
├── public/           # Frontend (HTML, CSS, JS, Service Worker)
├── tests/            # Integration tests
└── package.json
```

---

## API Reference

Base path: `/api`

### Auth
| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/auth/register` | Register new user |
| `POST` | `/auth/login` | Login — returns access token |
| `POST` | `/auth/refresh` | Refresh access token |
| `POST` | `/auth/logout` | Invalidate refresh cookie |

### Sync
| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/sync` | Push pending ops & pull updates |
| `POST` | `/sync/groups` | Create or join a group |
| `GET`  | `/sync/groups` | List current user's groups |

### Expenses
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET`    | `/expenses/:groupId` | List expenses (paginated) |
| `GET`    | `/expenses/:groupId/:id` | Get one expense |
| `POST`   | `/expenses` | Create expense |
| `PUT`    | `/expenses/:id` | Update expense |
| `DELETE` | `/expenses/:id` | Delete expense |
| `GET`    | `/expenses/:groupId/balances` | Group balances |

### Groups
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET`    | `/groups/:id` | Group detail |
| `PUT`    | `/groups/:id` | Update group |
| `DELETE` | `/groups/:id` | Delete group |
| `POST`   | `/groups/:id/archive` | Archive group |
| `POST`   | `/groups/:id/rotate-code` | Regenerate invite code |
| `POST`   | `/groups/:id/transfer-admin` | Transfer admin role |
| `DELETE` | `/groups/:id/members/:userId` | Remove member |
| `POST`   | `/groups/:id/leave` | Leave group |
| `GET`    | `/groups/:id/requests` | List join requests |
| `POST`   | `/groups/:id/requests/:requestId/approve` | Approve request |
| `POST`   | `/groups/:id/requests/:requestId/reject` | Reject request |

### User & Health
| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/user/profile` | Current user profile |
| `PUT` | `/user/profile` | Update profile |
| `GET` | `/health` | Health check |

---

## Sync Model

The `/api/sync` endpoint is the heart of offline behavior.

- **Push** — client sends queued ops keyed by `clientId`; server upserts and ignores duplicates.
- **Pull** — server returns only groups the user belongs to, paginated (`limit` up to 1000, default 100, `hasMore` flag).
- **Filters** — optional `groupIds` array lets the client sync a subset (e.g. the active group on app open).

Payload is trimmed to changed rows only, keeping typical sync requests small.

---

## Development

```bash
npm run dev     # nodemon, auto-restart on change
npm test        # integration test suite
npm run lint    # ESLint
```

### Smoke test

```bash
curl http://localhost:3000/api/health

curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"John","email":"john@example.com","password":"Password1","upiId":"john@upi"}'
```

---

## Roadmap

- [ ] Push notifications on new expense
- [ ] Currency conversion for travel groups
- [ ] CSV / PDF export of settlements
- [ ] Mobile PWA install flow polish

---

## License

MIT — see [LICENSE](LICENSE).
