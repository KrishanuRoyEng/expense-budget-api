# Expense & Budget Management API

Group Task 6. A secure REST API where users manage categories, record income and expenses, set monthly budgets and view spending data.

> Items marked *(team choice)* are not fixed by the task document.

## 1. Tech Stack

| Tool | Purpose | Docs |
|---|---|---|
| Node.js (20.19+) | Runtime | https://nodejs.org/docs |
| Express | Routing and middleware | https://expressjs.com |
| MongoDB + Mongoose | Database and models | https://mongoosejs.com/docs |
| jsonwebtoken | JWT authentication | https://github.com/auth0/node-jsonwebtoken |
| bcryptjs | Password hashing | https://github.com/dcodeIO/bcrypt.js |
| dotenv | Environment variables | https://github.com/motdotla/dotenv |
| nodemon | Auto-restart in development | https://nodemon.io |

## 2. Setup

You need Node.js 20.19 or newer and MongoDB (installed locally, or a free MongoDB Atlas cluster).

```bash
npm install
cp .env.example .env     # Windows: copy .env.example .env
npm run dev              # or: npm start
```

Edit `.env` before starting:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/expense_budget
JWT_SECRET=replace_with_a_long_random_string
```

For Atlas, put your cluster's connection string in `MONGO_URI`. The server prints `MongoDB connected` and `Server running on port 5000` when ready.

### Make an admin

Register a user, then run this in `mongosh`:

```js
use expense_budget
db.users.updateOne({ email: "asha@example.com" }, { $set: { role: "admin" } })
```

## 3. Project Structure

```
project/
├── config/
│   └── db.js                  # MongoDB connection
├── models/
│   ├── User.js
│   ├── Category.js
│   ├── Transaction.js
│   └── Budget.js
├── controllers/
│   ├── authController.js
│   ├── categoryController.js
│   ├── transactionController.js
│   ├── budgetController.js
│   ├── reportController.js
│   └── adminController.js
├── routes/
│   ├── authRoutes.js
│   ├── categoryRoutes.js
│   ├── transactionRoutes.js
│   ├── budgetRoutes.js
│   ├── reportRoutes.js
│   └── adminRoutes.js
├── middleware/
│   ├── auth.js                # verify JWT
│   ├── role.js                # check user role
│   ├── validate.js            # body, ID and query checks
│   └── errorHandler.js        # central error handling
├── utils/
│   ├── httpError.js           # error with a status code
│   └── findOwned.js           # ownership check (404 / 403)
├── postman/
│   └── expense-budget-api.postman_collection.json
├── .env.example               # copy to .env
├── .gitignore
├── app.js                     # Express app, middleware, routes
├── server.js                  # load env, connect DB, listen
└── package.json
```

`uploads/` is left out because no endpoint handles files.

## 4. Architecture (MVC)

```
Request → Route → auth → role (if needed) → validate → Controller → Model → MongoDB
                                                           ↓
                                   JSON response / errorHandler
```

- **Models** define schemas and database rules.
- **Controllers** hold business logic.
- **Routes** map URLs to controllers.
- **Views** are the JSON responses.

## 5. Database Models

**User**

| Field | Rules |
|---|---|
| name | String, required |
| email | String, required, unique |
| password | String, required, stored as a bcrypt hash, never returned |
| role | `user` or `admin`, default `user` |

**Category**

| Field | Rules |
|---|---|
| user_id | User reference, required |
| name | String, required |
| type | `income` or `expense` |

**Transaction**

| Field | Rules |
|---|---|
| user_id | User reference, required |
| category_id | Category reference, required |
| amount | Number, required, min 0.01 |
| type | `income` or `expense` |
| note | String, optional, max 500 |
| transactionDate | Date, required |

**Budget**

| Field | Rules |
|---|---|
| user_id | User reference, required |
| category_id | Category reference, required |
| month | Number, required, 1–12 |
| year | Number, required |
| limit | Number, required, min 0 |

## 6. API Endpoints

Protected routes need the header `Authorization: Bearer <token>`.

| Method | Endpoint | Auth | Description | Success |
|---|---|---|---|---|
| POST | `/api/auth/register` | No | Register user | 201 |
| POST | `/api/auth/login` | No | Log in, receive JWT | 200 |
| POST | `/api/categories` | Yes | Create category | 201 |
| GET | `/api/categories` | Yes | List own categories | 200 |
| PUT | `/api/categories/:id` | Yes | Update own category | 200 |
| DELETE | `/api/categories/:id` | Yes | Delete own category | 200 |
| POST | `/api/transactions` | Yes | Create transaction | 201 |
| GET | `/api/transactions` | Yes | List with filters and pagination | 200 |
| GET | `/api/transactions/:id` | Yes | Own transaction details | 200 |
| POST | `/api/budgets` | Yes | Create monthly category budget | 201 |
| GET | `/api/budgets` | Yes | List own budgets | 200 |
| GET | `/api/reports/summary` | Yes | Total income, expense, balance | 200 |
| GET | `/api/admin/users` | Admin | List users without passwords *(team choice)* | 200 |

The admin route is added so that role middleware and the 403 test have something to protect. It gives no access to financial records. To create an admin, change `role` directly in the database.

### Request Bodies

```json
// POST /api/auth/register
{ "name": "Asha", "email": "asha@example.com", "password": "Secret123" }

// POST /api/auth/login
{ "email": "asha@example.com", "password": "Secret123" }

// POST /api/categories  (PUT takes name and/or type)
{ "name": "Food", "type": "expense" }

// POST /api/transactions
{ "category_id": "<categoryId>", "amount": 250, "type": "expense",
  "note": "Lunch", "transactionDate": "2026-12-01" }

// POST /api/budgets
{ "category_id": "<categoryId>", "month": 12, "year": 2026, "limit": 5000 }
```

`user_id` is never accepted from the client. It comes from the JWT.

Body rules: `name` up to 100 characters, a valid `email`, `password` of 6 characters to 72 bytes, dates as `YYYY-MM-DD`, amounts and limits as JSON numbers (not strings), `year` from 2000 to 2100.

## 7. Pagination, Filtering, Search and Sorting

For `GET /api/transactions`:

| Parameter | Rules | Default |
|---|---|---|
| page | Integer ≥ 1 | 1 |
| limit | Integer 1–100 | 10 |
| type | `income` or `expense` | |
| category | Valid category ID | |
| minAmount, maxAmount | Numbers ≥ 0, min ≤ max | |
| startDate, endDate | `YYYY-MM-DD`, start ≤ end, both inclusive | |
| search | Case-insensitive match on `note`, up to 100 characters | |
| sortBy | `transactionDate`, `amount`, `createdAt` | `transactionDate` |
| order | `asc` or `desc` | `desc` |

Example:

```
GET /api/transactions?type=expense&minAmount=100&search=lunch&page=1&limit=10&sortBy=amount&order=asc
```

Response:

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "total": 0,
    "totalPages": 0,
    "currentPage": 1,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```

Implementation rules:

- Build the filter field by field. Never pass `req.query` to MongoDB.
- Always include `user_id` from the JWT in the filter.
- Use the same filter for `find()` and `countDocuments()`.
- Escape special characters in `search` before building the regex.
- Invalid values return 400.

## 8. Authentication and Authorization

- Hash passwords with bcrypt before saving.
- Login returns a JWT holding the user ID, with an expiry such as 1 day.
- `auth.js` verifies the token, loads the user and sets `req.user`.
- `role.js` allows only the listed roles.
- Registration ignores any `role` sent by the client.
- Every record is checked for ownership before it is read, changed or used.

## 9. Business Rules

- Categories, transactions and budgets belong to the logged-in user.
- A transaction or budget can only use the user's own category.
- Transaction amount is validated on the server (min 0.01).
- Summary totals are calculated from database records. In `aggregate()`, convert the user ID to an `ObjectId`.
- Balance = total income − total expense.
- Transaction type must match its category type *(team choice)*.
- Budgets are allowed only for expense categories *(team choice)*.
- One budget per user, category, month and year *(team choice)*.
- A category used by a transaction or budget cannot be deleted or change type *(team choice)*.

## 10. Error Handling

All errors go through `errorHandler.js` in one format:

```json
{ "success": false, "message": "Amount must be at least 0.01" }
```

| Status | When |
|---|---|
| 400 | Invalid body, route ID or query value |
| 401 | Missing or invalid token, wrong login details |
| 403 | Wrong role, or record owned by another user |
| 404 | Record or route not found |
| 409 | Duplicate email or budget, category in use |
| 500 | Unexpected server error (no internal details shown) |

Use `return res.status(...).json(...)` consistently.

Note for Express 5: `req.query` is read-only, so store validated values in a separate object.

## 11. Testing with Postman

1. Start the server.
2. In Postman, choose **Import** and select `postman/expense-budget-api.postman_collection.json`.
3. Run the whole collection with the **Collection Runner**, in order. Requests depend on tokens and IDs saved by earlier ones.
4. Change the `baseUrl` collection variable if you use a port other than 5000.

Each run registers two new users, so it can be repeated. For screenshots, capture the runner results and a few individual responses.

The collection covers:

- Registration, duplicate registration, login, wrong password
- Missing token, invalid token, normal user on the admin route (403)
- Category create, read, update, delete
- Transactions, budgets and summary
- Pagination, search, filters, sorting, and all of them combined
- Invalid query values and request bodies (400)
- User B trying to access User A's records (403)
- A failure case for each business rule
- Follow-up reads that confirm what was stored

The admin success case (200) is not in the collection because it needs the manual role change above.

## 12. Deliverables

- [x] Complete source code
- [x] Proper folder structure
- [x] Working MongoDB integration
- [x] Authentication and authorization
- [x] All required APIs
- [x] Postman collection
- [x] README with setup and endpoint documentation
- [x] Meaningful validation and error responses
