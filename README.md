<<<<<<< HEAD
# AutoCare – Your Ride, Our Care

A full-stack motorcycle e-commerce and service booking platform built with Node.js, Express, JWT authentication, bcryptjs, and a normalized MySQL schema.

## Quick Start (Local)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure your environment variables.
3. Start the server:
   ```bash
   npm start
   ```
4. Open `http://localhost:3000` in your browser.

## Test Accounts

- **Customer**: `rider@autocare.in` / `rider123`
- **Admin**: `admin@autocare.in` / `admin123`

## MySQL Database Setup (Production)

1. Run the normalized schema in `db/schema.sql`:
   ```bash
   mysql -u root -p < db/schema.sql
   ```
2. Configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` in `.env`.

## External Services & Credentials Required for Production

- **MySQL Server** (e.g., AWS RDS, Railway MySQL, or PlanetScale)
- **Razorpay API Keys** (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`) for live online payments
- **JWT_SECRET** (strong random string in `.env`)
=======
# autocare
Full-stack automobile and motorcycle spare-parts e-commerce and servicing web application featuring product catalogs, service booking, order tracking, and user notifications.
>>>>>>> b7b35fc01b3dac19267af0c7e47b577a93ffb297
