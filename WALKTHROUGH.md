# Expense & Budget API — Complete Walkthrough

A complete reference for running, testing, and understanding the architecture, authentication, data flow, and control flow of `expense-budget-api`.

---

## 1. Local Setup & Startup

### Environment Variables (`.env`)
Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/expense_budget
JWT_SECRET=replace_with_a_long_random_string
```

- `server.js` loads `.env` via `dotenv` and refuses to start if `MONGO_URI` or `JWT_SECRET` is missing.
- `PORT` defaults to `5000`.

### MongoDB (Docker on Arch Linux)
Start the local MongoDB container on port `27017`:

```bash
sudo systemctl start docker
docker run -d --name mongodb -p 27017:27017 -v mongodb_data:/data/db mongo:latest
```

Day-to-day container commands:
- **Start / Stop:** `docker start mongodb` / `docker stop mongodb`
- **Open `mongosh`:** `docker exec -it mongodb mongosh`

### Install & Run the API
```bash
npm install
npm run dev    # development (nodemon auto-restart)
# or
npm start      # production (node server.js)
```

When ready, the server logs `MongoDB connected` and `Server running on port 5000`.

---

## 2. Architecture, Control Flow & Data Flow

### Boot Sequence (`server.js` → `config/db.js` → `app.js`)
1. `server.js` loads environment variables and validates `MONGO_URI` and `JWT_SECRET`.
2. `connectDB(process.env.MONGO_URI)` connects Mongoose to MongoDB.
3. `app.listen(PORT)` starts the Express 5 HTTP server.

### Request Lifecycle (`app.js`)
Every incoming HTTP request passes through this pipeline:

```text
Request
  │
  ▼
express.json({ limit: '10kb' })   ── invalid/oversized JSON ──▶ errorHandler (400/413)
  │
  ▼
Route (/api/auth, /api/categories, /api/transactions, /api/budgets, /api/reports, /api/admin)
  │
  ├──▶ auth middleware (protected routes only)      ── missing/bad JWT ──▶ errorHandler (401)
  ├──▶ role('admin') middleware (admin route only)  ── role !== 'admin' ──▶ errorHandler (403)
  ├──▶ validate.* middleware                        ── invalid input    ──▶ errorHandler (400)
  │
  ▼
Controller (business rules + ownership checks via findOwned)
  │
  ▼
Mongoose Model ↔ MongoDB
  │
  ▼
JSON Response  OR  thrown error ──▶ errorHandler
```

- Unmatched routes fall through to `notFound` (`404 { "success": false, "message": "Route not found" }`).
- All errors flow to `middleware/errorHandler.js`, which maps:
  - `HttpError` → `err.status` and `err.message`
  - Malformed JSON (`entity.parse.failed`) → `400`
  - Mongoose `ValidationError` / `CastError` → `400`
  - MongoDB duplicate key (`code === 11000`) → `409`
  - Unhandled errors → `500` (`"Something went wrong"`, logged to stderr without leaking internals)

---

## 3. Authentication, Roles & Ownership

### Password Hashing & JWT Login (`controllers/authController.js`)
- **Register (`POST /api/auth/register`)**:
  - Checks if `email` already exists (`409` if duplicate).
  - Hashes password with `bcryptjs` (10 salt rounds).
  - Creates the user with default `role: 'user'` (any `role` sent by the client is ignored).
  - Returns `{ _id, name, email, role }` without `password`.
- **Login (`POST /api/auth/login`)**:
  - Fetches user with `.select('+password')` and compares against the bcrypt hash (`401` if missing or mismatch).
  - Signs a JWT containing `{ id: user.id }` with `JWT_SECRET` (`HS256`, `expiresIn: '1d'`).
  - Returns `{ success: true, token, data: { _id, name, email, role } }`.

### JWT Verification (`middleware/auth.js`)
1. Reads `Authorization: Bearer <token>`. Missing or non-`Bearer` → `401`.
2. Verifies token with `jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] })`. Invalid or expired → `401`.
3. Loads `User.findById(payload.id)` and attaches `req.user`. Deleted user → `401`.

### Role-Based Access (`middleware/role.js`)
- `role('admin')` checks `allowed.includes(req.user.role)`. Non-admins receive `403 Insufficient permission`.
- **Promoting a user to admin** (cannot be done via the API; must be done in MongoDB):
  ```js
  // inside: docker exec -it mongodb mongosh
  use expense_budget
  db.users.updateOne({ email: "asha@example.com" }, { $set: { role: "admin" } })
  ```
  Then log in again with `POST /api/auth/login` to use that user's token on admin routes.

### Record-Level Ownership (`utils/findOwned.js`)
- `user_id` is **never** accepted from `req.body` or `req.query`; controllers always derive it from `req.user._id` (from the verified JWT).
- `findOwned(Model, id, req.user._id, label)` fetches the record by ID:
  - Missing → `404 <Label> not found`
  - `record.user_id` does not match `req.user._id` → `403 You do not have access to this <label>`
  - Match → returns the record.

---

## 4. All Routes & Business Rules

### Auth (`/api/auth`) — Public
| Method | Path | Middleware | Controller | Success |
|---|---|---|---|---|
| `POST` | `/api/auth/register` | `validate.register` | `register` | `201` |
| `POST` | `/api/auth/login` | `validate.login` | `login` | `200` |

### Categories (`/api/categories`) — `auth` required on all
| Method | Path | Middleware | Behavior | Success |
|---|---|---|---|---|
| `POST` | `/api/categories` | `validate.createCategory` | Creates category owned by `req.user._id` | `201` |
| `GET` | `/api/categories` | — | Lists `req.user._id` categories sorted by `name` | `200` |
| `PUT` | `/api/categories/:id` | `validate.idParam`, `validate.updateCategory` | `findOwned`; blocks `type` change (`409`) if used by any transaction or budget | `200` |
| `DELETE` | `/api/categories/:id` | `validate.idParam` | `findOwned`; blocks deletion (`409`) if used by any transaction or budget | `200` |

### Transactions (`/api/transactions`) — `auth` required on all
| Method | Path | Middleware | Behavior | Success |
|---|---|---|---|---|
| `POST` | `/api/transactions` | `validate.createTransaction` | `findOwned` on `category_id`; requires `category.type === req.body.type` (`400` otherwise) | `201` |
| `GET` | `/api/transactions` | `validate.transactionQuery` | Builds Mongo filter field-by-field from `req.filters` (always scoped to `user_id: req.user._id`); supports `page`, `limit`, `type`, `category`, `minAmount`/`maxAmount`, `startDate`/`endDate`, regex-escaped `search` on `note`, `sortBy`, `order` | `200` |
| `GET` | `/api/transactions/:id` | `validate.idParam` | `findOwned` on transaction | `200` |

### Budgets (`/api/budgets`) — `auth` required on all
| Method | Path | Middleware | Behavior | Success |
|---|---|---|---|---|
| `POST` | `/api/budgets` | `validate.createBudget` | `findOwned` on `category_id`; requires `category.type === 'expense'` (`400`); rejects duplicate `(user_id, category_id, month, year)` (`409`) | `201` |
| `GET` | `/api/budgets` | — | Lists `req.user._id` budgets sorted by `year` desc, `month` desc | `200` |

### Reports (`/api/reports`) — `auth` required
| Method | Path | Middleware | Behavior | Success |
|---|---|---|---|---|
| `GET` | `/api/reports/summary` | `auth` | Aggregates `Transaction` by `$type` for `user_id: req.user._id`; returns `{ totalIncome, totalExpense, balance }` rounded to 2 decimals | `200` |

### Admin (`/api/admin`) — `auth` + `role('admin')` required
| Method | Path | Middleware | Behavior | Success |
|---|---|---|---|---|
| `GET` | `/api/admin/users` | `auth`, `role('admin')` | Lists all users selecting only `name email role createdAt` (no passwords or financial records) | `200` |

---

## 5. Testing

### Option A: Postman GUI
1. Import `postman/expense-budget-api.postman_collection.json`.
2. No separate Postman Environment is needed — `baseUrl` (`http://localhost:5000`) and dynamic variables (`tokenA`, `tokenB`, `emailA`, `emailB`, `expenseCat`, `incomeCat`, `tempCat`, `txId`) are built into the collection.
3. Run the entire collection in order via **Collection Runner**.

### Option B: Newman CLI (No GUI needed)
```bash
npx newman run postman/expense-budget-api.postman_collection.json
```

### Option C: Quick `curl` Test with a Token
```bash
TOKEN="<paste_jwt_from_login>"

curl -H "Authorization: Bearer $TOKEN" http://localhost:5000/api/categories
curl -H "Authorization: Bearer $TOKEN" http://localhost:5000/api/reports/summary
curl -H "Authorization: Bearer $TOKEN" http://localhost:5000/api/admin/users
```
