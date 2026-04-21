# Esplitter — Complete Project Plan

> Offline-first group expense tracker for friends, roommates, and trip groups.
> College localhost project — runs with `npm install && npm start`, zero external dependencies.

---

## Tech Decisions

| Decision | Choice | Why |
|----------|--------|-----|
| Database | SQLite via Sequelize | Zero install — DB is a single file. No MySQL server needed |
| Frontend | Vanilla JS SPA | No build tools, no React. One `index.html` with hash routing |
| Backend | Node.js + Express | Standard, well-documented, you already know the basics |
| ORM | Sequelize | Handles migrations, relationships, and works with SQLite out of the box |
| Auth | JWT + refresh token cookie | Stateless auth, no session store needed |
| Offline storage | IndexedDB via Dexie.js | Client-side DB with clean API, persists across sessions |
| Offline shell | Service Worker | Caches app shell for offline access |

---

## Folder Structure

```
esplitter/
├── server/
│   ├── config/
│   │   └── database.js            # Sequelize config (SQLite)
│   ├── controllers/
│   │   ├── authController.js      # Register, login, refresh, logout
│   │   ├── groupController.js     # CRUD, invite, members, admin actions
│   │   ├── expenseController.js   # CRUD, splits, balances
│   │   └── syncController.js      # Push/pull sync endpoint
│   ├── lib/
│   │   ├── constants.js           # App-wide constants
│   │   ├── groupHelpers.js        # Invite code generation, role checks
│   │   ├── logger.js              # Console logger with timestamps
│   │   ├── runAtomic.js           # Sequelize transaction wrapper
│   │   └── idempotencyCache.js    # In-memory cache for sync dedup
│   ├── middleware/
│   │   ├── auth.js                # JWT verification middleware
│   │   ├── validate.js            # Request body validation
│   │   ├── rateLimiter.js         # Rate limiting config
│   │   └── errorHandler.js        # Global error handler
│   ├── models/
│   │   ├── index.js               # Sequelize init + model loader
│   │   ├── User.js
│   │   ├── Group.js
│   │   ├── GroupMember.js
│   │   ├── JoinRequest.js
│   │   ├── Transaction.js
│   │   └── TransactionSplit.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── groups.js
│   │   ├── expenses.js
│   │   ├── sync.js
│   │   ├── user.js
│   │   └── health.js
│   └── services/
│       ├── balanceService.js      # Net balance calculation + debt simplification
│       └── syncService.js         # Push/pull logic
├── public/
│   ├── index.html                 # SPA shell
│   ├── sw.js                      # Service worker
│   ├── manifest.json              # PWA manifest
│   ├── css/
│   │   └── style.css              # All styles
│   └── js/
│       ├── app.js                 # Router + app init
│       ├── api.js                 # HTTP client with auth headers
│       ├── auth.js                # Login/register UI logic
│       ├── db.js                  # Dexie.js IndexedDB setup
│       ├── groups.js              # Group list + detail views
│       ├── expenses.js            # Expense form + list views
│       ├── sync.js                # Sync manager (online/offline detection, retry)
│       └── ui.js                  # Shared UI helpers (toast, modal, loading)
├── tests/
│   ├── auth.test.js
│   ├── groups.test.js
│   ├── expenses.test.js
│   └── sync.test.js
├── .env                           # Environment variables
├── .env.example                   # Template for .env
├── .gitignore
├── package.json
├── server.js                      # Entry point — imports and starts server/
└── README.md
```

---

## Database Schema

### Users

| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK, auto-generated |
| name | STRING(100) | NOT NULL |
| email | STRING(255) | NOT NULL, UNIQUE, indexed |
| passwordHash | STRING(255) | NOT NULL |
| upiId | STRING(100) | nullable |
| createdAt | DATETIME | auto |
| updatedAt | DATETIME | auto |

### Groups

| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK, auto-generated |
| name | STRING(100) | NOT NULL |
| description | STRING(500) | nullable |
| inviteCode | STRING(8) | UNIQUE, indexed, auto-generated |
| adminUserId | UUID | FK → Users.id |
| status | ENUM | 'active' / 'archived', default 'active' |
| createdAt | DATETIME | auto |
| updatedAt | DATETIME | auto |

### GroupMembers

| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| groupId | UUID | FK → Groups.id, indexed |
| userId | UUID | FK → Users.id |
| role | ENUM | 'admin' / 'member' |
| joinedAt | DATETIME | auto |

Composite unique index on (groupId, userId).

### JoinRequests

| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| groupId | UUID | FK → Groups.id |
| userId | UUID | FK → Users.id |
| status | ENUM | 'pending' / 'approved' / 'rejected' |
| createdAt | DATETIME | auto |
| updatedAt | DATETIME | auto |

### Transactions

| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| clientId | UUID | UNIQUE, indexed — set by client for idempotent sync |
| groupId | UUID | FK → Groups.id, indexed |
| type | ENUM | 'expense' / 'payment' |
| amount | DECIMAL(10,2) | NOT NULL |
| currency | STRING(3) | default 'INR' |
| description | STRING(500) | nullable |
| paidByUserId | UUID | FK → Users.id |
| splitMode | ENUM | 'equal' / 'custom' / 'percentage' |
| status | ENUM | 'pending' / 'paid' / 'confirmed' (for payments) |
| createdAt | DATETIME | auto |
| updatedAt | DATETIME | auto, indexed — used for sync pull |
| deletedAt | DATETIME | nullable — soft delete |

### TransactionSplits

| Column | Type | Constraints |
|--------|------|-------------|
| id | UUID | PK |
| transactionId | UUID | FK → Transactions.id, ON DELETE CASCADE |
| userId | UUID | FK → Users.id |
| amount | DECIMAL(10,2) | NOT NULL — the actual amount this user owes |
| percentage | DECIMAL(5,2) | nullable — only for percentage split mode |

---

## API Specification

Base URL: `http://localhost:3000/api`

### Authentication

#### POST /api/auth/register

Request:
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "Password1",
  "upiId": "john@upi"
}
```

Validation: name required, email valid format, password 8+ chars with 1 uppercase + 1 number, upiId optional.

Response (201):
```json
{
  "user": { "id": "uuid", "name": "John Doe", "email": "john@example.com" },
  "accessToken": "jwt..."
}
```
Also sets `refreshToken` as httpOnly cookie.

#### POST /api/auth/login

Request: `{ "email", "password" }`
Response: same as register.

#### POST /api/auth/refresh

No body. Reads `refreshToken` cookie.
Response: `{ "accessToken": "new-jwt..." }` + new cookie.

#### POST /api/auth/logout

Clears refresh cookie. Response: `{ "message": "Logged out" }`

---

### Groups

All group endpoints require `Authorization: Bearer <token>` header.

#### POST /api/sync/groups — Create group

```json
{ "name": "Trip to Goa", "description": "Beach trip expenses" }
```
Response: group object with generated inviteCode. Creator auto-added as admin.

#### POST /api/sync/groups — Join group

```json
{ "inviteCode": "ABC12345" }
```
Creates a JoinRequest (pending admin approval) or auto-joins based on group settings.

#### GET /api/sync/groups — List user's groups

Response: array of groups user belongs to, with member count and user's balance.

#### GET /api/groups/:id — Group detail

Response: group info + member list + balances.

#### PUT /api/groups/:id — Update group (admin only)

#### DELETE /api/groups/:id — Delete group (admin only)

#### POST /api/groups/:id/archive — Archive group (admin only)

#### POST /api/groups/:id/rotate-code — Regenerate invite code (admin only)

#### POST /api/groups/:id/transfer-admin — Transfer admin role

```json
{ "newAdminUserId": "uuid" }
```

#### DELETE /api/groups/:id/members/:userId — Remove member (admin only)

#### POST /api/groups/:id/leave — Leave group

Admin must transfer role before leaving.

#### GET /api/groups/:id/requests — List join requests (admin only)

#### POST /api/groups/:id/requests/:requestId/approve

#### POST /api/groups/:id/requests/:requestId/reject

---

### Expenses

#### POST /api/expenses — Create expense

```json
{
  "clientId": "uuid-from-client",
  "groupId": "group-uuid",
  "amount": 1500.00,
  "description": "Dinner at restaurant",
  "paidByUserId": "user-uuid",
  "splitMode": "equal",
  "splits": [
    { "userId": "user1-uuid" },
    { "userId": "user2-uuid" },
    { "userId": "user3-uuid" }
  ]
}
```

For equal mode: server calculates split amounts automatically (1500/3 = 500 each).

For custom mode:
```json
{
  "splitMode": "custom",
  "splits": [
    { "userId": "user1-uuid", "amount": 800 },
    { "userId": "user2-uuid", "amount": 400 },
    { "userId": "user3-uuid", "amount": 300 }
  ]
}
```
Validation: split amounts must sum to total.

For percentage mode:
```json
{
  "splitMode": "percentage",
  "splits": [
    { "userId": "user1-uuid", "percentage": 50 },
    { "userId": "user2-uuid", "percentage": 30 },
    { "userId": "user3-uuid", "percentage": 20 }
  ]
}
```
Validation: percentages must sum to 100. Server converts to amounts.

#### GET /api/expenses/:groupId — List expenses (paginated)

Query params: `page=1`, `limit=20`
Response: `{ "expenses": [...], "total": 45, "page": 1, "totalPages": 3 }`

#### GET /api/expenses/:groupId/:id — Expense detail with splits

#### PUT /api/expenses/:id — Update expense

#### DELETE /api/expenses/:id — Soft delete (sets deletedAt)

#### GET /api/expenses/:groupId/balances — Group balances

Response:
```json
{
  "balances": [
    { "from": { "id": "uuid", "name": "Alice" }, "to": { "id": "uuid", "name": "Bob" }, "amount": 500.00 },
    { "from": { "id": "uuid", "name": "Charlie" }, "to": { "id": "uuid", "name": "Alice" }, "amount": 200.00 }
  ],
  "memberBalances": [
    { "userId": "uuid", "name": "Alice", "netBalance": 300.00 },
    { "userId": "uuid", "name": "Bob", "netBalance": -500.00 },
    { "userId": "uuid", "name": "Charlie", "netBalance": 200.00 }
  ]
}
```

---

### Settlements

#### POST /api/expenses — Create payment

```json
{
  "clientId": "uuid",
  "groupId": "group-uuid",
  "type": "payment",
  "amount": 500.00,
  "description": "Settlement",
  "paidByUserId": "alice-uuid",
  "splits": [{ "userId": "bob-uuid", "amount": 500.00 }],
  "status": "pending"
}
```

Status flow: pending → paid → confirmed.
UPI link generation: `upi://pay?pa=${upiId}&pn=${name}&am=${amount}&cu=INR`

---

### Sync

#### POST /api/sync — Push + Pull

Request:
```json
{
  "push": [
    {
      "clientId": "uuid",
      "groupId": "group-uuid",
      "type": "expense",
      "amount": 300,
      "description": "Coffee",
      "paidByUserId": "uuid",
      "splitMode": "equal",
      "splits": [{ "userId": "uuid1" }, { "userId": "uuid2" }]
    }
  ],
  "pull": {
    "lastSyncTimestamp": "2025-01-15T10:30:00Z",
    "groupIds": ["group-uuid-1", "group-uuid-2"],
    "limit": 100
  }
}
```

Response:
```json
{
  "pushed": {
    "accepted": 1,
    "rejected": 0,
    "errors": []
  },
  "pulled": {
    "transactions": [...],
    "hasMore": false,
    "syncTimestamp": "2025-01-15T12:00:00Z"
  }
}
```

Push behavior:
- Upsert by clientId — if clientId already exists, skip (idempotent)
- Wrapped in a DB transaction (atomic)
- Returns count of accepted/rejected

Pull behavior:
- Returns transactions updated after lastSyncTimestamp
- Filtered by groupIds if provided
- Paginated with limit (default 100, max 1000)
- hasMore flag tells client to request again
- Client loops until hasMore === false

---

### User

#### GET /api/user/profile — Current user profile

#### PUT /api/user/profile — Update name, upiId

---

### Health

#### GET /api/health

Response: `{ "status": "ok", "db": "connected", "uptime": 12345 }`

---

## Balance Calculation Algorithm

The balance service computes simplified debts for a group:

**Step 1 — Net balance per member:**
```
For each transaction in the group:
  - paidByUser gets +amount (they paid)
  - each split user gets -splitAmount (they owe)
  
Net balance = sum of all credits - sum of all debits
Positive = others owe you. Negative = you owe others.
```

**Step 2 — Simplify debts (greedy algorithm):**
```
1. Separate members into creditors (positive balance) and debtors (negative balance)
2. Sort creditors descending, debtors ascending (by absolute value)
3. While both lists non-empty:
   a. Take the largest creditor and largest debtor
   b. Transfer amount = min(creditor.balance, abs(debtor.balance))
   c. Record: debtor pays creditor this amount
   d. Reduce both balances by the transfer amount
   e. Remove anyone whose balance reaches 0
```

This minimizes the number of transactions needed to settle all debts.

---

## Offline Sync Design

### Client Side (IndexedDB via Dexie.js)

Database tables:
```javascript
db.version(1).stores({
  transactions: 'id, clientId, groupId, syncStatus, updatedAt',
  groups: 'id, inviteCode',
  members: 'id, groupId, userId',
  syncMeta: 'key'  // stores lastSyncTimestamp
});
```

SyncStatus for each local transaction:
- `pending` — created locally, not yet pushed to server
- `synced` — successfully pushed and confirmed
- `failed` — push failed, will retry

### Sync Manager Flow

```
1. On app start:
   - Check navigator.onLine
   - If online, trigger sync
   
2. On network change:
   - Listen to 'online' event
   - When connection restored, trigger sync

3. Sync process:
   a. Collect all transactions with syncStatus = 'pending'
   b. POST /api/sync with push array + pull params
   c. On success:
      - Mark pushed transactions as 'synced'
      - Merge pulled transactions into IndexedDB
      - Update lastSyncTimestamp
   d. On failure:
      - Increment retry count
      - Schedule retry with exponential backoff:
        delay = min(1000 * 2^retryCount, 30000)
      - Show error in sync indicator

4. Conflict resolution:
   - Last-write-wins based on updatedAt
   - Server version always takes priority on pull
```

### Service Worker

```
Cache strategy:
- App shell (HTML, CSS, JS): cache-first, update in background
- API calls: network-first, fall back to cached response
- Static assets (images, fonts): cache-first

Update strategy:
- New SW version triggers 'updatefound' event
- Show "Update available" banner
- On user click or next visit, activate new SW via skipWaiting
```

---

## Frontend Screens

### 1. Login / Register
- Toggle between login and register forms
- Email + password + name (register only) + UPI ID (optional)
- Client-side validation before submit
- Error messages below fields
- On success: store access token in memory, redirect to groups

### 2. Group List (home screen after login)
- Card for each group showing name, member count, your net balance
- Color-coded balance: green (you're owed), red (you owe), gray (settled)
- "Create Group" button → modal with name + description
- "Join Group" button → modal with invite code input
- Pull-to-refresh on mobile

### 3. Group Detail
- Header: group name, invite code (tap to copy), settings gear
- Balance summary: who owes whom, "Settle Up" button
- Expense list: infinite scroll, each showing description, amount, paid by, date
- Floating "+" button to add expense
- Tab bar: Expenses | Balances | Members

### 4. Add / Edit Expense
- Amount input (large, prominent)
- Description text field
- "Paid by" dropdown (defaults to current user)
- Split mode toggle: Equal | Custom | Percentage
- Member list with checkboxes (all checked by default for equal)
- For custom: amount input next to each member
- For percentage: percentage input next to each member, live total shown
- Save button — writes to IndexedDB immediately, queues for sync

### 5. Settle Up
- Shows simplified debts from balance service
- "Pay" button next to each debt
- Opens UPI deep link on mobile: `upi://pay?pa=...`
- Manual "Mark as Paid" option
- Payment confirmation by the creditor

### 6. Group Settings (admin only)
- Edit group name/description
- View/copy invite code, regenerate button
- Member list with remove buttons
- Transfer admin dropdown
- Archive / Delete group buttons
- Pending join requests with approve/reject

### 7. Profile
- Edit name, UPI ID
- Logout button

### 8. Sync Status Indicator (persistent, bottom of screen)
- States: "All synced ✓" | "2 pending..." | "Syncing..." | "Offline — changes saved locally"
- Tap to force sync

---

## npm Scripts

```json
{
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js",
    "test": "jest --verbose",
    "lint": "eslint server/ tests/"
  }
}
```

---

## Dependencies

### Production
```
express           — Web framework
sequelize         — ORM
sqlite3           — SQLite driver
bcryptjs          — Password hashing
jsonwebtoken      — JWT creation and verification
cookie-parser     — Parse refresh token cookies
helmet            — Security headers
cors              — Cross-origin config
express-rate-limit — Rate limiting
dotenv            — Environment variable loading
uuid              — UUID generation
```

### Development
```
nodemon           — Auto-restart on file changes
jest              — Test runner
supertest         — HTTP assertion library for tests
eslint            — Code linting
```

---

## Environment Variables (.env)

```env
# Database
DB_DIALECT=sqlite
DB_SQLITE_PATH=./esplitter.db

# Auth
JWT_SECRET=generate_with_node_e_require_crypto_randomBytes_64_toString_hex
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# Server
PORT=3000
NODE_ENV=development

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=100
AUTH_RATE_LIMIT_MAX=5
```

---

## How to Run

```bash
# 1. Clone and install
git clone <repo>
cd esplitter
npm install

# 2. Create .env
cp .env.example .env
# Edit JWT_SECRET — generate one with:
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# 3. Start development server
npm run dev

# 4. Open browser
# http://localhost:3000

# 5. Run tests
npm test
```

That's it. No MySQL, no Docker, no build tools. One command to install, one command to run.

---

## Build Order

| Phase | What | Files | Est. Time |
|-------|------|-------|-----------|
| 1 | Project scaffold + SQLite config | package.json, server.js, server/config/database.js, server/models/index.js, health route, .env | Day 1-2 |
| 2 | Auth system | User model, authController, auth middleware, auth routes, rateLimiter | Day 3-5 |
| 3 | Groups + members | Group/GroupMember/JoinRequest models, groupController, group routes, authorization middleware | Day 6-9 |
| 4 | Expenses + balances | Transaction/TransactionSplit models, expenseController, balanceService, expense routes | Day 10-14 |
| 5 | Offline sync | syncController, syncService, runAtomic, idempotencyCache, Dexie setup, sync manager JS | Day 15-20 |
| 6 | Frontend SPA + service worker | index.html, all public/js files, style.css, sw.js, manifest.json | Day 21-25 |

Each phase produces a working, testable increment. You can demo the app to your professor after Phase 4 — offline sync and the polished frontend are bonus marks.
