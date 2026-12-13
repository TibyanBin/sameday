# SameDay

**Why wait days? Get it fixed SameDay.**

A web app for reporting home internet, TV and landline problems. A customer reports a problem, verified technicians who serve that postal-code zone and have the right skills are notified, and the first one to accept claims the job.

CPSC 471 · Fall 2026 · Group 1: Md Tibyan Bin Alam, Samra Shereen, Sunny Singh

| Part     | Tech              | Folder      | Runs on               |
| -------- | ----------------- | ----------- | --------------------- |
| Frontend | React + Vite      | `client/`   | http://localhost:5173 |
| Backend  | Node.js + Express | `server/`   | http://localhost:3001 |
| Database | MySQL 8.4         | `database/` | localhost:3306        |

---

## Requirements

| Tool             | Version      | Download                                   |
| ---------------- | ------------ | ------------------------------------------ |
| Node.js (+ npm)  | 20.6 or newer | <https://nodejs.org>                      |
| MySQL Server     | 8.4 LTS      | <https://dev.mysql.com/downloads/mysql/>   |
| Git              | any          | <https://git-scm.com/downloads>            |

When installing MySQL, set a root password and keep it; you will need it below.

---

## 1. MySQL

### Starting and stopping MySQL

MySQL runs in the background. If the app suddenly cannot reach the database (for example after restarting your laptop), check that MySQL is running:

- **macOS:** open **System Settings**, scroll to the bottom of the sidebar and click **MySQL**. If it says stopped, click **Start MySQL Server**. Turn on **"Start MySQL when your computer starts up"** so you do not have to do this every time.
- **Windows:** open **Services**, find **MySQL84** and click **Start**. Set its startup type to **Automatic** so it starts with Windows.

### Using MySQL from the terminal

On macOS the installer does not add `mysql` to your terminal. Run this once:

```bash
echo 'export PATH="/usr/local/mysql/bin:$PATH"' >> ~/.zshrc && source ~/.zshrc
```

On Windows, add `C:\Program Files\MySQL\MySQL Server 8.4\bin` to your PATH.

Now you can open a MySQL prompt to look at the data:

```bash
mysql -u root -p
```

It asks for your MySQL password. Inside the prompt, every command ends with `;`:

```sql
USE SameDay;                      -- work in the SameDay database
SHOW TABLES;                      -- list the tables
SELECT * FROM SERVICE_REQUEST;    -- see every request
DESCRIBE TECHNICIAN;              -- see a table's columns
exit                              -- leave the prompt
```

---

## 2. Set up `server/.env`

The server reads its settings from `server/.env`. The file is git-ignored, so make your own copy:

```bash
cp server/.env.example server/.env
```

Fill in your MySQL password, and any long random string for `JWT_SECRET`:

```
DB_PASSWORD=your_password_here
JWT_SECRET=any-long-random-string
```

No quotes, no spaces. **Windows only:** also set `DB_SOCKET=` (blank) and `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true`.

---

## 3. Load the database

These four `.sql` files build the database, in this order:

| File             | What it does                                     |
| ---------------- | ------------------------------------------------ |
| `schema.sql`     | Creates the `SameDay` database, tables and view  |
| `triggers.sql`   | Adds triggers that enforce business rules        |
| `procedures.sql` | Adds the stored procedures the server calls      |
| `seed.sql`       | Inserts sample data for testing                  |

**macOS:** run the reset script from the project root. It asks for your MySQL password once, then loads all four files:

```bash
./scripts/reset-db.sh
```

**Windows:** run `mysql -u root -p` from the project root, then:

```sql
SOURCE database/schema.sql;
SOURCE database/triggers.sql;
SOURCE database/procedures.sql;
SOURCE database/seed.sql;
```

### Reloading later

Reloading **wipes your local data** and puts the sample data back. Reload when:

- someone pushes a change to a `.sql` file (pull first, then reload), or
- your test data gets messy and you want a fresh start.

Restart the backend after reloading.

### Sample logins

Every seeded account uses the password `SameDay123`.

| Role       | Email                     |
| ---------- | ------------------------- |
| Admin      | `priya.sharma@sameday.ca` |
| Customer   | `emily.chen@gmail.com`    |
| Technician | `jordan@leeconnect.ca`    |

---

## 4. Run the app

Install the packages once, and again whenever a `package.json` changes:

```bash
cd server && npm install && cd ../client && npm install && cd ..
```

Then open **two terminals** in the project root, one for the backend and one for the frontend:

```bash
cd server && npm run dev
```

```bash
cd client && npm run dev
```

Open **http://localhost:5173**. To check that the backend can reach the database, open http://localhost:3001/api/health. It should say `"database":"connected"`.

Both servers reload when you save a file. After editing `.env`, stop the backend with Ctrl+C and start it again.

---

## Using SameDay

Everyone logs in on the same page and only sees the pages for their role. The User Guide in our final report has screenshots of every page.

- **Customers** add an address on their **Profile**, then use **Report a problem** to pick the category, address, priority and time. **My requests** shows each request's progress. Once the job is done, they record the payment and leave a review.
- **Technicians** sign up, then wait for an administrator to approve them. After that, they go on shift from their **Profile**, claim a request from the **Job feed**, and post updates from **My jobs** (En route, In progress, Completed). They record the fault side before completing a job.
- **Administrators** approve or reject technicians on **Technicians**, reassign or cancel requests on **Requests**, manage categories, skills and zones on **Catalog**, and view **Reports**.

---

## Project structure

```
sameday/
├── client/      React frontend (what the user sees)
├── server/      Express backend (the API the frontend calls)
├── database/    SQL that builds the MySQL database
└── scripts/     helper scripts
```

How a request flows: a React page calls `/api/...` → Vite forwards it to Express → the Express route checks the login and calls a stored procedure → MySQL runs it (triggers enforce the rules) → the result goes back to the page as JSON.

### `database/`

| File             | What it does                                                                                                                                                                                                                                                                                       |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema.sql`     | Drops and recreates the `SameDay` database. Creates all 21 tables (users and their roles, addresses, zones, categories, skills, requests, jobs, status updates, payments, reviews and the linking tables) with their keys and checks, plus the `TECHNICIAN_RATING` view (each technician's average rating). |
| `triggers.sql`   | Business rules MySQL enforces on its own: a user has only one role; a technician is independent or carrier, not both; only an Open request can be claimed, and only by a verified technician; claiming makes the request Claimed; a Completed update completes the request; payments and reviews only for completed jobs; completed or cancelled requests cannot change. |
| `procedures.sql` | Every stored procedure the server calls, grouped by role. Customer: profile, addresses, submit/cancel a request, payment, review. Technician: job feed, claim, status updates, fault side, profile, skills, zones, shift. Admin: verify technicians, list/reassign/cancel requests, dashboard, reports. |
| `seed.sql`       | Sample data: zones, categories, skills, customers, technicians, an admin, and requests in every state, so every page has something to show.                                                                                                                                                        |

### `server/` (Express backend)

| File                       | What it does                                                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `.env.example`             | Template for your own `server/.env` (MySQL password, login secret).                                                                       |
| `src/index.js`             | Starts the server on port 3001, adds the `/api/health` check, and mounts each route file under its own `/api/...` path.                  |
| `src/db.js`                | One shared pool of MySQL connections, using the settings in `.env`.                                                                       |
| `src/middleware/auth.js`   | Creates login tokens and checks them. Blocks requests that are not logged in or come from the wrong role.                                  |
| `src/routes/auth.js`       | `/api/auth`: log in, register a customer or technician, and get the logged-in user.                                                       |
| `src/routes/lookup.js`     | `/api/lookup`: read-only lists of zones, skills and categories for dropdowns. Public, because the sign-up page needs them.                 |
| `src/routes/customer.js`   | `/api/customer`: profile and addresses, submitting and cancelling requests, viewing a request, recording payment and leaving a review.    |
| `src/routes/technician.js` | `/api/technician`: the job feed, claiming a job, my jobs, posting status updates and the fault side, profile, skills, zones and going on/off shift. |
| `src/routes/admin.js`      | `/api/admin`: approve or reject technicians, reassign or cancel requests, the dashboard, reports, and editing categories, skills and zones. |

### `client/` (React frontend)

| File                | What it does                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| `index.html`        | The single HTML page React renders into. Loads the fonts and tab icon.                           |
| `vite.config.js`    | Runs the dev server on port 5173 and forwards `/api/*` calls to the backend.                      |
| `src/main.jsx`      | Entry point: starts React and wraps the app in the router and login context.                     |
| `src/App.jsx`       | Every page's URL, and which role is allowed to open it.                                          |
| `src/index.css`     | All the styling: colours, fonts, buttons, cards, forms, tables and the navbar.                   |
| `src/api/client.js` | One helper for every backend call. Adds the login token and turns server errors into messages.   |
| `src/context/AuthContext.jsx` | Keeps track of who is logged in. Any page can use `useAuth()` to get the user, log in or log out. |
| `src/utils/format.js` | Formats dates and times from MySQL for display.                                                |

**Shared components** (`src/components/`)

| File                 | What it does                                                                         |
| -------------------- | ------------------------------------------------------------------------------------ |
| `Layout.jsx`         | Wraps every page: navbar on top, plus a notice for technicians not yet verified.     |
| `Navbar.jsx`         | The top bar, with different links for customers, technicians and admins.             |
| `ProtectedRoute.jsx` | Sends you to the login page if you are not logged in or open another role's page.     |
| `StatusBadge.jsx`    | The coloured label for statuses and priorities (Open, Claimed, Completed, High...). |
| `PageTitle.jsx`      | Sets the browser tab title for a page.                                               |

**Pages** (`src/pages/`)

| Page                                | What it does                                                                                           |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `Home.jsx`                          | Public landing page. Logged-in users are sent to their own home page.                                  |
| `Login.jsx`                         | Log in for every role.                                                                                 |
| `Register.jsx`                      | Sign up as a customer or technician (technicians also pick skills and zones). Admins are only added in the database. |
| `customer/CustomerDashboard.jsx`    | The customer's active and past requests. Checks for updates every 30 seconds.                          |
| `customer/NewRequest.jsx`           | Report a problem: category, address, priority, preferred time and description.                          |
| `customer/RequestDetail.jsx`        | One request: its technician, status updates, cancelling, paying and reviewing.                         |
| `customer/Profile.jsx`              | Edit contact details and add, edit or delete addresses.                                                |
| `customer/CustomerHelp.jsx`         | Help page for customers.                                                                               |
| `technician/JobFeed.jsx`            | Open requests in the technician's zones that match their skills, with a Claim button.                   |
| `technician/MyJobs.jsx`             | The technician's active and past jobs.                                                                 |
| `technician/JobDetail.jsx`          | One job: customer details, posting status updates and recording which side the fault was on.           |
| `technician/TechProfile.jsx`        | Profile, shift on/off, current zone, skills, zones served and reviews.                                 |
| `technician/ProfileForms.jsx`       | The edit forms used on the technician profile page.                                                    |
| `technician/TechHelp.jsx`           | Help page for technicians.                                                                             |
| `admin/AdminDashboard.jsx`          | Counts at a glance and the latest admin actions.                                                       |
| `admin/PendingTechs.jsx`            | Approve or reject technician sign-ups.                                                                 |
| `admin/ManageRequests.jsx`          | Every request, with reassigning to another technician or cancelling.                                   |
| `admin/ManageCatalog.jsx`           | Add, edit and delete categories, skills and zones.                                                     |
| `admin/Reports.jsx`                 | Response times, top technicians and fault sides.                                                       |

### `scripts/`

| File          | What it does                                                         |
| ------------- | -------------------------------------------------------------------- |
| `reset-db.sh` | Asks for your MySQL password once and loads the four `.sql` files in order. |

---

## Limitations

- **No photos.** Customers cannot attach photos of the problem. Uploading and storing image files needs file storage outside the database, which did not make sense for a web app of this scope, so it was left out. Customers describe the problem in the request instead (and potentially email photos if needed). A future extension would be a phone app, where customers could take a photo with their camera and attach it to the request.
- **No email or text notifications.** Matching technicians see new requests in their feed, but nothing is sent to them.
- **Payments are recorded, not processed.** The app saves the amount and payment method. No card is charged.
- **Carrier technicians are not truly verified.** A carrier technician enters their carrier and employee number when they sign up, but the app cannot confirm that the number is real or that the person works there. Carriers like Telus and Rogers do not offer a public way to look up their employees, and we do not have access to their staff records. An administrator approves these accounts by hand, based only on what the technician entered.
- **Skills are not re-checked.** Skills are reviewed when a technician is approved. Skills added later count without another review.
- **Updates every 30 seconds.** Pages refresh on a timer, so changes do not show up instantly.
- **Runs locally only.** The app is set up to run on your own computer and is not deployed anywhere.

---

## Troubleshooting

| Problem                                         | Fix                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------- |
| `Access denied for user 'root'`                 | Wrong `DB_PASSWORD` in `server/.env`. Fix it and restart the backend. |
| `ENOENT /tmp/mysql.sock` or cannot connect       | MySQL is not running. Start it (step 1).                               |
| `Unknown database 'SameDay'` or missing columns | Reload the database (step 3).                                         |
| `mysql: command not found`                      | Add MySQL to your PATH (step 1).                                      |
