# Spice Garden - Restaurant Order Management App

A full-stack restaurant app built with React and Node.js (Express). It supports four roles working on the same orders.

## Features
- Waiter: browse the menu by section (Starters, Breads, Curries, Biryani, Desserts, Drinks), filter veg / non-veg, pick a table and place an order
- Chef: see incoming orders, mark them as cooking or ready
- Accountant: see the itemised bill for every order
- Owner: see the bill for each table and total sales

## Tech stack
- Frontend: React (Vite)
- Backend: Node.js, Express
- Data: in-memory (resets when the server restarts)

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
- Database (MongoDB or PostgreSQL) instead of in-memory data
- Login for each role
- Mark a table's bill as paid