# Spice Garden - Restaurant Order Management App

A full-stack restaurant app built with React and Node.js (Express). It supports four roles working on the same orders.

## Features
- Waiter: browse the menu by section (Starters, Breads, Curries, Biryani, Desserts, Drinks), filter veg / non-veg, pick a table and place an order. Each table keeps its own cart, and orders are numbered per table with the time they were placed.
- Chef: see incoming orders, mark them as cooking or ready.
- Accountant: see the itemised bill for every order, and mark a table's bill paid, which closes the table. Order numbering restarts for new guests.
- Owner: see the bill for each table, all orders, all-time sales. Manage the menu: add dishes, edit prices, mark Sold out (hidden from waiters) and remove dishes, with no developer needed. The menu is stored in the database.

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

Set the API address at the top of frontend/src/App.jsx to your backend URL.

## Daily sales report (owner)

The owner can pick any date and see sales per dish (quantity and amount), the day total, and the bills of that day for every table with the date and time each order was placed and each bill was paid (India time).

- Every order stores created_at; paying a bill stores paid_at.
- Backend: GET /sales/daily?date=YYYY-MM-DD (owner only, read-only). It totals the item snapshot saved with each order, so old reports stay correct even if a price changes or a dish is removed.
- Orders saved before dates were added show as "Undated older orders" so the totals still tally. "All-time sales" is the sum of every order, paid and open.
- Dates are shown in IST on the chef, accountant and owner screens.


## Possible next steps
- A proper edit form for dishes instead of pop-ups
- Add new menu sections from the owner screen
- Print or download bills