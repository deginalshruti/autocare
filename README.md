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

## Vercel Deployment

`server.js` exports the Express app as the Vercel request handler. Run `npm run build` to stage the existing root-level HTML, CSS, JavaScript, and image assets into Vercel's `public/` directory; Vercel serves those files from its CDN. The listener and email worker start only for local `npm start`. Configure the production environment variables listed below in Vercel project settings, including the hosted MySQL connection, a unique `JWT_SECRET` of at least 32 characters, and `APP_BASE_URL`.

## MySQL Database Setup (Production)

1. Run the normalized schema in `db/schema.sql`:
   ```bash
   mysql -u root -p < db/schema.sql
   ```
2. Configure `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` in `.env`.
3. Initialize schema and seed the catalog:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. To create an initial administrator, configure `ADMIN_EMAIL`, `ADMIN_PASSWORD` (at least 12 characters), and `ADMIN_PHONE` in the local `.env` before seeding. No default administrator credentials are created.
5. To seed optional development-only demo order and booking records, set `SEED_DEMO_DATA=true` and provide `DEMO_CUSTOMER_EMAIL`, `DEMO_CUSTOMER_PASSWORD`, and `DEMO_CUSTOMER_PHONE`. This fixture is disabled in production.

## External Services & Credentials Required for Production

- **MySQL Server** (e.g., AWS RDS, Railway MySQL, or PlanetScale)
- **Razorpay API Keys** (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`) for live online payments
- **JWT_SECRET** (strong random string in `.env`)
- **APP_BASE_URL** (public site origin used in password reset links)
- **Gmail SMTP** (`SMTP_USER`, `SMTP_PASSWORD` using a Google App Password, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`) for verification and password reset email

Online card, UPI, and Razorpay payments are not enabled until server-side gateway verification is implemented. Cash on Delivery is the only accepted payment method.
