# Spice Garden - Restaurant Order Management App

A full-stack restaurant app built with React and Node.js (Express). It supports four roles working on the same orders.

## Features
- Waiter: browse the menu by section (Starters, Breads, Curries, Biryani, Desserts, Drinks), filter veg / non-veg, pick a table and place an order. Each table keeps its own cart, and orders are numbered per table with the time they were placed.
- Chef: see incoming orders, mark them as cooking or ready.
- Accountant: see the itemised bill for every order, and mark a table's bill paid, which closes the table. Order numbering restarts for new guests.
- Owner: see the bill for each table, all orders and total sales. Manage the menu: add dishes, edit prices, mark Sold out (hidden from waiters) and remove dishes, with no developer needed. The menu is stored in the database.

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

## Possible next steps
- A proper edit form for dishes instead of pop-ups
- Add new menu sections from the owner screen
- Print or download bills