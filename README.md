# Spice Garden - Restaurant Order Management App

A full-stack restaurant app built with React and Node.js (Express). It supports four roles working on the same orders.

## Features
- Login for each role (demo accounts below). Each role only sees and does what it is allowed to.
- Waiter: browse the menu by section (Starters, Breads, Curries, Biryani, Desserts, Drinks), filter veg / non-veg, pick a table and place an order
- Chef: see incoming orders, mark them as cooking or ready
- Accountant: see the itemised bill for every order
- Owner: see the bill for each table, all orders and total sales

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
- Move menu items into the database too
- Mark a table's bill as paid