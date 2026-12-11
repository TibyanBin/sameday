# SameDay

**Why wait days? Get it fixed SameDay.**

A web app for reporting home internet, TV and landline problems. Customers report a problem, the system notifies verified technicians who serve that postal-code zone and have the right skills, and the first technician to accept claims the job.

CPSC 471 · Fall 2026 · Group 1: Md Tibyan Bin Alam, Samra Shereen, Sunny Singh

| Part     | Tech              | Folder      | Runs on               |
| -------- | ----------------- | ----------- | --------------------- |
| Frontend | React + Vite      | `client/`   | http://localhost:5173 |
| Backend  | Node.js + Express | `server/`   | http://localhost:3001 |
| Database | MySQL 8.4         | `database/` | localhost:3306        |

---

## 1. Install the tools (one time)

You need:

- **Node.js 20.6 or newer**: <https://nodejs.org> (check with `node -v`)
- **MySQL 8.4 LTS**: <https://dev.mysql.com/downloads/mysql/>
  - Pick your OS, download the installer, and click "No thanks, just start my download."
  - **macOS:** use the DMG for your chip (Apple Silicon = ARM, Intel = x86). Homebrew may try to build MySQL from source on older macOS versions, which is very slow.
  - **Windows:** use the MSI installer.
  - During setup, choose **"Use Strong Password Encryption"** and **set a root password. Write it down.**
  - Everyone picks their **own** password. It only protects the MySQL on your laptop, so never share it or commit it.

**macOS only:** the installer doesn't add `mysql` to your terminal. Run this once:

```bash
echo 'export PATH="/usr/local/mysql/bin:$PATH"' >> ~/.zshrc && source ~/.zshrc
```

To start or stop MySQL later: **System Settings → MySQL** (macOS) or **Services → MySQL84** (Windows).

---

## 2. Get the code

```bash
git clone <repo-url>
cd sameday
```

---

## 3. Set up your `.env`

The server reads database settings from `server/.env`. This file is git-ignored, so each person makes their own copy:

```bash
cp server/.env.example server/.env
```

Open `server/.env` and fill in **your** MySQL root password:

```
DB_PASSWORD=your_password_here
```

No quotes, no spaces.

> **Windows:** also change these two lines:
>
> ```
> DB_SOCKET=
> DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true
> ```
>
> The socket file only exists on macOS and Linux. Without the socket, MySQL's login needs to
> fetch the server's public key; this is safe because the database is on your own computer.

---

## 4. Load the database

The `.sql` files are instructions. Loading them makes MySQL build the SameDay database. **Run them in this order** from the project root (each one asks for your MySQL password):

```bash
mysql -u root -p < database/schema.sql
mysql -u root -p < database/triggers.sql
mysql -u root -p < database/procedures.sql
mysql -u root -p < database/seed.sql
```

| File             | What it does                                            |
| ---------------- | ------------------------------------------------------- |
| `schema.sql`     | Creates the `SameDay` database, all tables and the view |
| `triggers.sql`   | Adds triggers that enforce business rules               |
| `procedures.sql` | Adds the stored procedures the server calls             |
| `seed.sql`       | Inserts sample data for testing                         |

> **Warning:** `schema.sql` starts with `DROP DATABASE IF EXISTS SameDay`, so re-running it **wipes your local data**. Re-run all four files after it.
>
> **Windows PowerShell** doesn't support `<`. Use Command Prompt instead, or open `mysql -u root -p` and run `SOURCE database/schema.sql;` (then the other three files).

Check it worked:

```bash
mysql -u root -p -e "USE SameDay; SHOW TABLES;"
```

You should see 22 tables.

**Whenever someone pushes changes to a `.sql` file, pull and re-run all four files** so your database matches.

---

## 5. Install packages (one time, and again whenever `package.json` changes)

```bash
cd server && npm install
cd ../client && npm install
```

---

## 6. Run the app

Use **two terminals**, both started from the project root:

**Terminal 1: backend**

```bash
cd server
npm run dev
```

**Terminal 2: frontend**

```bash
cd client
npm run dev
```

Open **http://localhost:5173**. If everything is connected, the page shows:

```
Backend status: {"server":"ok","database":"connected","tables":22}
```

Both servers restart or refresh automatically when you save a file. The one exception is `.env`: after you edit it, stop the server with Ctrl+C and run `npm run dev` again.

---

## Project structure

```
sameday/
├── client/                    React frontend (Vite)
│   ├── index.html
│   ├── vite.config.js         forwards /api/* requests to the backend
│   └── src/
│       ├── main.jsx           app entry point
│       ├── App.jsx            routes
│       ├── api/               functions that call the backend
│       ├── components/        shared UI (Navbar, ProtectedRoute, StatusBadge)
│       ├── context/           AuthContext (logged-in user)
│       └── pages/
│           ├── customer/      dashboard, new request, request detail, profile
│           ├── technician/    job feed, my jobs, job detail, profile
│           └── admin/         dashboard, pending techs, requests, catalog, reports
├── server/                    Express backend
│   ├── .env.example           template: copy to .env
│   └── src/
│       ├── index.js           starts the server, mounts routes
│       ├── db.js              MySQL connection pool
│       ├── middleware/        auth checks
│       └── routes/            auth, customer, technician, admin, lookup
├── database/                  schema.sql → triggers.sql → procedures.sql → seed.sql
└── docs/                      project reports and diagrams
```

The React app only calls `/api/...`. Vite forwards those requests to Express, and Express queries MySQL and calls the stored procedures.

---

## Git workflow

- Don't commit straight to `main`. Make a branch named `yourname/feature`, e.g. `tibyan/admin` or `sunny/technician`.
- Pull `main` often, and merge it into your branch to stay up to date.
- Open a pull request into `main` when a piece of work is ready.
- **Never commit `server/.env` or `node_modules/`.** `.gitignore` already excludes both.

---

## Troubleshooting

| Error                                       | Fix                                                                                                                                                            |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Access denied for user 'root'`             | Wrong `DB_PASSWORD` in `server/.env`. Test it with `mysql -u root -p`. Restart the server after editing `.env`.                                                |
| `Unknown database 'SameDay'`                | You haven't loaded the SQL files yet (step 4).                                                                                                                 |
| `connect ENOENT /tmp/mysql.sock`            | MySQL isn't running, or you're on Windows: set `DB_SOCKET=` (blank).                                                                                           |
| `caching_sha2_password ... RSA public key`  | **macOS:** `DB_SOCKET` is blank; set it to `/tmp/mysql.sock`. **Windows:** set `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true` in `server/.env`, then restart the server. |
| Page says `Backend status: not running yet` | The backend terminal isn't running or crashed. Check its output.                                                                                               |
| `mysql: command not found`                  | macOS: run the PATH command in step 1. Windows: add `C:\Program Files\MySQL\MySQL Server 8.4\bin` to your PATH.                                                |
| `npm run dev` says `Missing script`         | You're in the wrong folder. `cd` into `client/` or `server/` first.                                                                                            |
