# Spice Garden - Restaurant Order Management App

A full-stack restaurant app built with React and Node.js (Express), with everything stored in SQLite. Four roles work on the same orders and the screens refresh every few seconds: a waiter takes orders, a chef moves them from cooking to ready, an accountant bills the table and marks it paid, and the owner watches sales and manages the menu. Demo logins for all four are in the table below.

What it does today:
- Orders are numbered per table and stamped with the time they were placed, and paying a bill closes that table.
- The menu lives in the database. The owner adds, renames, reprices, marks Sold out or removes a dish, and adds new menu sections, which then appear for waiters.
- A customer books a table from the login page without an account, and can look up or cancel that booking later with the phone number they booked with.
- The owner gets a daily sales report by dish, the day total and that day's bills, and can download any day of it as a CSV that opens in Excel.
- A bill prints, or saves as a PDF, from the accountant screen.
- Logins are stored in the database with scrypt-hashed passwords. Sessions survive a backend restart and expire after 12 hours.

Tests: 39 backend tests cover logins and roles, order totals and numbering, bill payment, menu editing, menu sections, table booking and the sales CSV download. Run `npm test` in the `backend` folder. The tests start their own server on a spare port with a temporary database, so a running app is untouched.

## Features
- Waiter: browse the menu by section (Starters, Breads, Curries, Biryani, Desserts, Drinks), filter veg / non-veg, pick a table and place an order. Each table keeps its own cart, and orders are numbered per table with the time they were placed.
- Chef: see incoming orders, mark them as cooking or ready.
- Accountant: see the itemised bill for every order, and mark a table's bill paid, which closes the table. Order numbering restarts for new guests.
- Owner: see the bill for each table, all orders, all-time sales, the daily sales report and its CSV download. Manage the menu: add dishes, edit prices, mark Sold out (hidden from waiters) and remove dishes, with no developer needed. The menu is stored in the database.

## Demo logins (demo data only)
| Role | Username | Password |
|---|---|---|
| Waiter | waiter | waiter123 |
| Chef | chef | chef123 |
| Accountant | accountant | acc123 |
| Owner | owner | owner123 |

The login page also has demo fill buttons.

## Tech stack
- Frontend: React (Vite)
- Backend: Node.js, Express
- Database: SQLite (restaurant.db is created automatically when the   backend starts, so data stays after a restart)

## How to run
Backend:
cd backend
npm install
node server.js

Frontend:
cd frontend
npm install
npm run dev

The frontend reads the backend address from an environment variable. Copy frontend/.env.example to frontend/.env and set VITE_API_URL to your backend URL (for a Codespace, the port 5000 URL). Vite only reads .env when the dev server starts, so restart it after changing the file. If the variable is not set, the app falls back to the default Codespaces URL in App.jsx.

## Daily sales report (owner)

The owner can pick any date and see sales per dish (quantity and amount), the day total, and the bills of that day for every table with the date and time each order was placed and each bill was paid (India time).

- Every order stores created_at; paying a bill stores paid_at.
- Backend: GET /sales/daily?date=YYYY-MM-DD (owner only, read-only). It totals the item snapshot saved with each order, so old reports stay correct even if a price changes or a dish is removed.
- Orders saved before dates were added show as "Undated older orders" so the totals still tally. "All-time sales" is the sum of every order, paid and open.
- Dates are shown in IST on the chef, accountant and owner screens.
- Download CSV, next to the date picker, saves that day as sales-YYYY-MM-DD.csv for the date on screen. The file has the day total, sales per dish (quantity and amount), the bills of the day per table, and every order with its table, order time, paid time and amount. Backend: GET /sales/daily.csv?date=YYYY-MM-DD (owner only), which builds the same report as GET /sales/daily and sends it as a file download.

## Table reservations

Customers can book a table in the app without logging in. The owner manages tables and sees the day's bookings.

How it works
- Owner: adds the real tables with their seats (2 to 20) under Dining tables. A table with live bookings cannot be removed.
- Customer: on the login page, tap Book a table. Choose the number of guests (1 to 20), pick a time, enter name and a 10 digit phone number. The app offers only times where a table that fits is free.
- Booking is for the same evening only. Times are every 30 minutes from 18:00 to 22:00, so a 90 minute slot ends before closing (23:45, last order 23:15).
- Booking hours (India time): Monday to Friday 11:00 to 15:00, Saturday and Sunday 10:00 to 16:00. Outside these hours the page shows the booking hours and takes no bookings.
- Slot: a table is blocked for 90 minutes from the booked time. The server picks the smallest table that fits and never double books.
- Hold: the table is held 15 minutes after the booked time. After that the booking shows red Overdue on the owner screen. Nothing is cancelled by the system.
- Owner screen: each booking shows time, name, guests, table, held until, slot end and a tap to call phone link. Buttons: Arrived, Hold 15 more min (cannot go past the end of the slot) and Cancel. A cancelled booking frees the table.
- One active booking per phone number per day.

Backend routes
- GET /reservations/slots?guests=N (public): free times for that group size
- POST /reservations (public): book a table
- GET /reservations?date=YYYY-MM-DD (owner): the day's bookings
- PATCH /reservations/:id (owner): arrived, hold or cancel
- GET, POST /tables and DELETE /tables/:id (owner): dining tables and seats
- Data is in two SQLite tables, dining_tables and reservations. Orders and bills are not changed by this feature.

Limits (honest list)
- No SMS or WhatsApp confirmation. The customer only sees the confirmation on screen and has to call if late. Messaging needs a paid service, so it is a later upgrade.
- No rate limit or phone check on the public booking route, so someone could submit fake bookings. The owner can cancel them. A limit or a code check should come before real use.
- The restaurant phone number on the confirmation screen comes from VITE_RESTAURANT_PHONE in frontend/.env, and falls back to the placeholder 9000000000 if it is not set. Restart the frontend after changing it.
- IGNORE_WINDOW in backend/server.js must stay false in real use. It is set to true only to test outside booking hours.
- Booking hours, slot length, hold time and the 18:00 evening start are constants at the top of the reservations code in backend/server.js.
- Editing a table's seats means removing it and adding it again.
- The app works only while the Codespace is running.


## Possible next steps
- Split the single large App.jsx into one component per screen
- Short codes by SMS so only the person who booked can cancel a booking
- Rate limiting on the login route
