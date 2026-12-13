require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { readDb, writeDb } = require("./db/index");
const { queueEmail, deliverEmailJob, sendPhoneOtp, verifyPhoneOtp, sendAdminSms, ensureNotificationTables } = require("./services/notifications");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "autocare_dev_secret_change_in_prod";

const allowedOrigins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5500",
    "http://127.0.0.1:5500"
];
app.use(cors({
    origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        return cb(new Error("CORS origin not allowed"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json());
app.use(express.static(path.join(__dirname)));

app.get("/api/health", (req, res) => {
    try {
        const db = readDb();
        res.json({
            status: "ok",
            database: Array.isArray(db.users) ? "connected" : "error",
            api: "available",
            port: Number(PORT)
        });
    } catch (err) {
        res.status(500).json({ status: "error", database: "disconnected", error: err.message });
    }
});

// ── AUTHENTICATION MIDDLEWARE ──
function parseCookies(req) {
    const list = {};
    const rc = req.headers.cookie;
    if (rc) {
        rc.split(";").forEach(cookie => {
            const parts = cookie.split("=");
            list[parts.shift().trim()] = decodeURIComponent(parts.join("="));
        });
    }
    return list;
}

function setAuthCookie(res, token) {
    res.cookie("ac_token", token, {
        httpOnly: true,
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000
    });
}

function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;
    const bearer = authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    const cookieToken = parseCookies(req).ac_token;
    const token = bearer || cookieToken;
    if (!token) {
        return res.status(401).json({ error: "Authentication required. Please log in." });
    }
    try {
        req.user = jwt.verify(token, JWT_SECRET);
        next();
    } catch {
        return res.status(401).json({ error: "Session expired or invalid. Please log in again." });
    }
}

function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({ error: "Administrator access required." });
    }
    next();
}

// ── MODEL-SPECIFIC SVG FALLBACK IMAGE ──
app.get("/api/bike-image/:brand/:model", (req, res) => {
    const brand = decodeURIComponent(req.params.brand || "AutoCare");
    const model = decodeURIComponent(req.params.model || "Motorcycle");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
        <defs>
            <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#0a102a"/>
                <stop offset="50%" stop-color="#1e1b4b"/>
                <stop offset="100%" stop-color="#4c1d95"/>
            </linearGradient>
        </defs>
        <rect width="640" height="360" fill="url(#g)"/>
        <circle cx="520" cy="70" r="90" fill="#26d9d0" fill-opacity="0.14"/>
        <circle cx="120" cy="300" r="110" fill="#d946ef" fill-opacity="0.14"/>
        <text x="50%" y="44%" dominant-baseline="middle" text-anchor="middle" fill="#26d9d0" font-family="Segoe UI, sans-serif" font-size="22" font-weight="700">${brand.toUpperCase()}</text>
        <text x="50%" y="56%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Segoe UI, sans-serif" font-size="34" font-weight="800">${model}</text>
        <text x="50%" y="70%" dominant-baseline="middle" text-anchor="middle" fill="#94a3b8" font-family="Segoe UI, sans-serif" font-size="14">AutoCare Verified Motorcycle Model</text>
    </svg>`;
    res.setHeader("Content-Type", "image/svg+xml");
    res.send(svg);
});

// ── DISTINCT PART-SPECIFIC SVG ILLUSTRATION ──
app.get("/api/part-image/:id", (req, res) => {
    const db = readDb();
    const p = db.products.find(x => x.id === req.params.id);
    const title = p ? p.name : "AutoCare Spare Part";
    const cat = p ? p.category : "Spare Parts";
    const sku = p ? p.sku : req.params.id;
    const lower = title.toLowerCase();

    let shape = `<circle cx="320" cy="145" r="54" fill="none" stroke="#26d9d0" stroke-width="10"/><circle cx="320" cy="145" r="22" fill="#d946ef" fill-opacity="0.4"/>`;
    if (lower.includes("bolt") || lower.includes("screw") || lower.includes("washer")) {
        shape = `<polygon points="320,90 365,115 365,165 320,190 275,165 275,115" fill="none" stroke="#26d9d0" stroke-width="8"/><circle cx="320" cy="140" r="18" fill="#d946ef" fill-opacity="0.5"/>`;
    } else if (lower.includes("fuse")) {
        shape = `<rect x="275" y="105" width="90" height="55" rx="10" fill="none" stroke="#f59e0b" stroke-width="8"/><line x1="295" y1="160" x2="295" y2="188" stroke="#26d9d0" stroke-width="8"/><line x1="345" y1="160" x2="345" y2="188" stroke="#26d9d0" stroke-width="8"/>`;
    } else if (lower.includes("tyre")) {
        shape = `<circle cx="320" cy="145" r="62" fill="none" stroke="#e2e8f0" stroke-width="16"/><circle cx="320" cy="145" r="34" fill="none" stroke="#26d9d0" stroke-width="4"/>`;
    } else if (lower.includes("battery")) {
        shape = `<rect x="260" y="100" width="120" height="82" rx="10" fill="none" stroke="#26d9d0" stroke-width="7"/><text x="320" y="148" text-anchor="middle" fill="#f472b6" font-size="26" font-weight="800">12V</text>`;
    } else if (lower.includes("brake")) {
        shape = `<path d="M270,115 Q320,85 370,115 L360,175 Q320,195 280,175 Z" fill="none" stroke="#f472b6" stroke-width="8"/><circle cx="320" cy="142" r="16" fill="#26d9d0" fill-opacity="0.5"/>`;
    } else if (lower.includes("chain") || lower.includes("link")) {
        shape = `<rect x="255" y="122" width="60" height="36" rx="18" fill="none" stroke="#26d9d0" stroke-width="8"/><rect x="325" y="122" width="60" height="36" rx="18" fill="none" stroke="#d946ef" stroke-width="8"/>`;
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
        <defs>
            <linearGradient id="pg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#070b20"/>
                <stop offset="100%" stop-color="#1e1b4b"/>
            </linearGradient>
        </defs>
        <rect width="640" height="360" fill="url(#pg)"/>
        ${shape}
        <text x="320" y="255" text-anchor="middle" fill="#26d9d0" font-family="Segoe UI, sans-serif" font-size="14" font-weight="700">${cat.toUpperCase()} • ${sku}</text>
        <text x="320" y="285" text-anchor="middle" fill="#ffffff" font-family="Segoe UI, sans-serif" font-size="18" font-weight="700">${title.slice(0, 42)}</text>
    </svg>`;
    res.setHeader("Content-Type", "image/svg+xml");
    res.send(svg);
});

// ── META & MOTORCYCLES ──
app.get("/api/meta", (req, res) => {
    const db = readDb();
    res.json({
        brands: db.brands,
        motorcycles: db.motorcycles,
        categories: db.categories,
        serviceTypes: db.serviceTypes,
        serviceSlots: db.serviceSlots,
        orderStages: db.orderStages,
        serviceStages: db.serviceStages,
        mechanics: db.mechanics
    });
});

app.get("/api/motorcycles", (req, res) => {
    const db = readDb();
    let list = db.motorcycles;
    if (req.query.brand) {
        list = list.filter(m => m.brand.toLowerCase() === String(req.query.brand).toLowerCase());
    }
    if (req.query.q) {
        const q = String(req.query.q).toLowerCase();
        list = list.filter(m => m.brand.toLowerCase().includes(q) || m.model.toLowerCase().includes(q));
    }
    res.json({ motorcycles: list });
});

// ── AUTHENTICATION (Fixes HTTP 405 & adds bcrypt + JWT + reset password) ──
app.post("/api/auth/register", (req, res) => {
    const { fullName, email, phone, password, confirmPassword } = req.body || {};
    if (!fullName || !email || !phone || !password) {
        return res.status(400).json({ error: "Full name, email, phone number, and password are required." });
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
        return res.status(400).json({ error: "Passwords do not match." });
    }
    if (String(password).length < 6) {
        return res.status(400).json({ error: "Password must be at least 6 characters." });
    }
    if (!/^\d{10}$/.test(String(phone).trim())) {
        return res.status(400).json({ error: "Please enter a valid 10-digit phone number." });
    }

    const db = readDb();
    const normalizedEmail = String(email).trim().toLowerCase();
    if (db.users.some(u => u.email === normalizedEmail)) {
        return res.status(409).json({ error: "An account with this email already exists." });
    }

    const newUser = {
        id: `USR-${Date.now().toString().slice(-6)}`,
        fullName: String(fullName).trim(),
        email: normalizedEmail,
        phone: String(phone).trim(),
        passwordHash: bcrypt.hashSync(password, 10),
        role: "customer",
        emailVerified: false,
        createdAt: new Date().toISOString()
    };
    db.users.push(newUser);
    ensureNotificationTables(db);

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    db.emailVerifications.unshift({
        id: `EV-${Date.now().toString().slice(-6)}`,
        userId: newUser.id,
        email: newUser.email,
        otpHash: bcrypt.hashSync(otp, 8),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        attempts: 0,
        verifiedAt: null,
        createdAt: new Date().toISOString()
    });
    writeDb(db);

    queueEmail({
        userId: newUser.id,
        to: newUser.email,
        type: "email_verification",
        title: "Verify Your AutoCare Email",
        subject: "AutoCare Email Verification OTP",
        html: `<p>Hi <strong>${newUser.fullName}</strong>,</p><p>Your AutoCare email verification OTP is:</p><h2 style="color:#26d9d0;letter-spacing:4px;">${otp}</h2><p>This code expires in 10 minutes.</p>`,
        text: `Hi ${newUser.fullName}, your AutoCare email verification OTP is ${otp}. It expires in 10 minutes.`,
        referenceId: newUser.id
    });

    const token = jwt.sign({ id: newUser.id, email: newUser.email, role: newUser.role, fullName: newUser.fullName }, JWT_SECRET, { expiresIn: "7d" });
    res.status(201).json({
        requiresVerification: true,
        message: "Registration successful. Please verify the OTP sent to your email.",
        token,
        user: { id: newUser.id, fullName: newUser.fullName, email: newUser.email, phone: newUser.phone, role: newUser.role, emailVerified: false }
    });
});

app.post("/api/auth/verify-email", (req, res) => {
    const { email, otp } = req.body || {};
    if (!email || !otp) {
        return res.status(400).json({ error: "Email and OTP are required." });
    }
    const db = ensureNotificationTables(readDb());
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = db.users.find(u => u.email === normalizedEmail);
    const verif = db.emailVerifications.find(v => v.email === normalizedEmail && !v.verifiedAt);
    if (!user || !verif) {
        return res.status(400).json({ error: "No pending email verification found." });
    }
    if (new Date(verif.expiresAt).getTime() < Date.now()) {
        return res.status(400).json({ error: "Verification OTP has expired." });
    }
    if (verif.attempts >= 5) {
        return res.status(429).json({ error: "Too many failed verification attempts." });
    }
    verif.attempts += 1;
    if (!bcrypt.compareSync(String(otp).trim(), verif.otpHash)) {
        writeDb(db);
        return res.status(400).json({ error: "Invalid verification OTP." });
    }
    verif.verifiedAt = new Date().toISOString();
    user.emailVerified = true;
    writeDb(db);

    queueEmail({
        userId: user.id,
        to: user.email,
        type: "welcome",
        title: "Welcome to AutoCare!",
        subject: "Welcome to AutoCare – Your Ride, Our Care",
        html: `<p>Welcome, <strong>${user.fullName}</strong>!</p><p>Your AutoCare account (<strong>${user.email}</strong>) is now verified and active as of ${new Date(user.createdAt).toLocaleDateString()}.</p><p><a href="http://localhost:${PORT}/log.html" style="color:#26d9d0;">Login to AutoCare →</a></p><p>Need help? Contact support@autocare.in.</p>`,
        text: `Welcome ${user.fullName}! Your AutoCare account (${user.email}) is verified. Login at http://localhost:${PORT}/log.html`,
        referenceId: user.id,
        dedupeKey: `welcome_${user.id}`
    });

    const token = jwt.sign({ id: user.id, email: user.email, role: user.role, fullName: user.fullName }, JWT_SECRET, { expiresIn: "7d" });
    setAuthCookie(res, token);
    res.json({
        message: "Email verified successfully!",
        token,
        user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, role: user.role, emailVerified: true }
    });
});

app.post("/api/auth/login", (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
        return res.status(400).json({ error: "Email and password are required." });
    }
    const db = readDb();
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = db.users.find(u => u.email === normalizedEmail);
    if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
        return res.status(401).json({ error: "Invalid email or password." });
    }
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role, fullName: user.fullName }, JWT_SECRET, { expiresIn: "7d" });
    setAuthCookie(res, token);

    // Rate-limited login email notification (max 1 per 5 minutes per user)
    ensureNotificationTables(db);
    const recentLogin = db.notificationLogs.find(l => l.userId === user.id && l.notificationType === "login_alert" && (Date.now() - new Date(l.createdAt).getTime()) < 5 * 60 * 1000);
    if (!recentLogin) {
        const now = new Date();
        queueEmail({
            userId: user.id,
            to: user.email,
            type: "login_alert",
            title: "New AutoCare Login Detected",
            subject: "AutoCare Account Login Notification",
            html: `<p>Hi <strong>${user.fullName}</strong>,</p><p>Your AutoCare account (<strong>${user.email}</strong>) was logged into on <strong>${now.toLocaleDateString()}</strong> at <strong>${now.toLocaleTimeString()}</strong>.</p><p>If this wasn't you, please reset your password immediately.</p>`,
            text: `Hi ${user.fullName}, your AutoCare account (${user.email}) was logged into on ${now.toLocaleDateString()} at ${now.toLocaleTimeString()}.`,
            referenceId: user.id
        });
    }

    res.json({
        token,
        user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, role: user.role, emailVerified: user.emailVerified !== false }
    });
});

app.post("/api/auth/forgot-password", (req, res) => {
    const { email } = req.body || {};
    const db = readDb();
    const user = db.users.find(u => u.email === String(email || "").trim().toLowerCase());
    if (!user) {
        return res.status(404).json({ error: "No account found with that email address." });
    }
    const resetToken = Math.floor(100000 + Math.random() * 900000).toString();
    user.resetToken = resetToken;
    writeDb(db);
    res.json({ message: "Password reset code generated.", resetToken });
});

app.post("/api/auth/reset-password", (req, res) => {
    const { email, resetToken, newPassword } = req.body || {};
    if (!email || !resetToken || !newPassword || String(newPassword).length < 6) {
        return res.status(400).json({ error: "Email, reset code, and a new password (min 6 chars) are required." });
    }
    const db = readDb();
    const user = db.users.find(u => u.email === String(email).trim().toLowerCase() && u.resetToken === String(resetToken).trim());
    if (!user) {
        return res.status(400).json({ error: "Invalid email or reset code." });
    }
    user.passwordHash = bcrypt.hashSync(newPassword, 10);
    delete user.resetToken;
    writeDb(db);
    res.json({ message: "Password has been reset successfully. You can now log in." });
});

app.get("/api/auth/me", authenticateToken, (req, res) => {
    const db = readDb();
    const user = db.users.find(u => u.id === req.user.id);
    if (!user) return res.status(404).json({ error: "User not found." });
    const bookings = db.bookings.filter(b => b.userId === user.id || b.email === user.email);
    const bikes = [...new Set(bookings.map(b => `${b.brand} ${b.model} (${b.registrationNumber})`))];
    res.json({
        user: {
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            phone: user.phone,
            role: user.role,
            emailVerified: user.emailVerified !== false,
            createdAt: user.createdAt,
            motorcycles: bikes
        }
    });
});

app.post("/api/auth/logout", (req, res) => {
    res.clearCookie("ac_token");
    res.json({ message: "Logged out successfully." });
});

app.patch("/api/auth/profile", authenticateToken, (req, res) => {
    const { fullName, phone } = req.body || {};
    const db = readDb();
    const user = db.users.find(u => u.id === req.user.id);
    if (!user) return res.status(404).json({ error: "User not found." });
    if (fullName) user.fullName = String(fullName).trim();
    if (phone) {
        if (!/^\d{10}$/.test(String(phone).trim())) {
            return res.status(400).json({ error: "Please enter a valid 10-digit phone number." });
        }
        user.phone = String(phone).trim();
    }
    writeDb(db);
    res.json({ user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, role: user.role, emailVerified: user.emailVerified !== false, createdAt: user.createdAt } });
});

app.post("/api/auth/change-password", authenticateToken, (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
        return res.status(400).json({ error: "Current password and a new password (min 6 chars) are required." });
    }
    const db = readDb();
    const user = db.users.find(u => u.id === req.user.id);
    if (!user || !bcrypt.compareSync(currentPassword, user.passwordHash)) {
        return res.status(400).json({ error: "Current password is incorrect." });
    }
    user.passwordHash = bcrypt.hashSync(newPassword, 10);
    writeDb(db);
    res.json({ message: "Password updated successfully." });
});

// ── PRODUCTS CATALOGUE ──
app.get("/api/products", (req, res) => {
    const db = readDb();
    let items = db.products;
    const { brand, model, category, q, maxPrice, combo } = req.query;
    if (brand) items = items.filter(p => p.brand.toLowerCase() === String(brand).toLowerCase());
    if (model) items = items.filter(p => (p.compatibleModels || []).some(m => m.toLowerCase() === String(model).toLowerCase()));
    if (category) items = items.filter(p => p.category.toLowerCase() === String(category).toLowerCase());
    if (maxPrice) items = items.filter(p => Number(p.price) <= Number(maxPrice));
    if (combo === "true") items = items.filter(p => Boolean(p.isCombo));
    if (q) {
        const term = String(q).toLowerCase();
        items = items.filter(p =>
            p.name.toLowerCase().includes(term) ||
            p.sku.toLowerCase().includes(term) ||
            p.brand.toLowerCase().includes(term) ||
            p.category.toLowerCase().includes(term) ||
            p.description.toLowerCase().includes(term)
        );
    }
    res.json({ products: items });
});

app.get("/api/products/:id", (req, res) => {
    const db = readDb();
    const product = db.products.find(p => p.id === req.params.id);
    if (!product) return res.status(404).json({ error: "Product not found." });
    res.json({ product });
});

// ── ORDERS & CHECKOUT (Protected) ──
app.get("/api/orders", authenticateToken, (req, res) => {
    const db = readDb();
    const orders = req.user.role === "admin"
        ? db.orders
        : db.orders.filter(o => o.userId === req.user.id || o.email === req.user.email);
    res.json({ orders });
});

app.post("/api/orders", authenticateToken, (req, res) => {
    const { customerName, phone, deliveryAddress, deliveryOption, paymentMethod, items } = req.body || {};
    if (!customerName || !phone || !deliveryAddress || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "Customer details, delivery address, and cart items are required." });
    }

    const db = readDb();
    let subtotal = 0;
    const verifiedItems = [];

    for (const item of items) {
        const prod = db.products.find(p => p.id === item.productId);
        if (!prod) return res.status(404).json({ error: `Product ${item.productId} not found.` });
        const qty = Number(item.quantity || item.qty || 1);
        if (qty <= 0 || qty > prod.stock) {
            return res.status(400).json({ error: `Insufficient stock for "${prod.name}". Available: ${prod.stock}.` });
        }
        prod.stock -= qty;
        subtotal += prod.price * qty;
        verifiedItems.push({ productId: prod.id, name: prod.name, quantity: qty, unitPrice: prod.price });
    }

    const deliveryCharge = deliveryOption === "Express" ? 149 : (subtotal >= 999 ? 0 : 79);
    const gstAmount = Math.round(subtotal * 0.18);
    const totalAmount = subtotal + deliveryCharge + gstAmount;

    const order = {
        id: `ORD-2026-${Math.floor(1000 + Math.random() * 9000)}`,
        userId: req.user.id,
        customerName: String(customerName).trim(),
        email: req.user.email,
        phone: String(phone).trim(),
        deliveryAddress: String(deliveryAddress).trim(),
        deliveryOption: deliveryOption || "Standard",
        paymentMethod: paymentMethod || "COD",
        paymentStatus: paymentMethod === "COD" ? "Pending" : "Paid",
        items: verifiedItems,
        subtotal,
        deliveryCharge,
        gstAmount,
        totalAmount,
        status: "Order Placed",
        history: [{ status: "Order Placed", changedAt: new Date().toISOString() }],
        createdAt: new Date().toISOString()
    };

    db.orders.unshift(order);
    writeDb(db);

    const paymentLabel = order.paymentMethod === "COD" ? "Payment Pending / Cash on Delivery" : order.paymentStatus;
    const itemsHtml = order.items.map(i => `<li>${i.name} × ${i.quantity} — ₹${i.unitPrice * i.quantity}</li>`).join("");
    queueEmail({
        userId: order.userId,
        to: order.email,
        type: "order_confirmation",
        title: `Order Confirmed: ${order.id}`,
        subject: `AutoCare Order Confirmation – ${order.id}`,
        html: `<p>Hi <strong>${order.customerName}</strong>,</p><p>Thank you for your order! Order ID: <strong>${order.id}</strong> (${new Date(order.createdAt).toLocaleDateString()})</p><ul>${itemsHtml}</ul><p>Subtotal: ₹${order.subtotal} | GST (18%): ₹${order.gstAmount} | Delivery: ₹${order.deliveryCharge}<br><strong>Grand Total: ₹${order.totalAmount}</strong></p><p>Payment: ${order.paymentMethod} (${paymentLabel})<br>Delivery Address: ${order.deliveryAddress}</p><p><a href="http://localhost:${PORT}/orders.html" style="color:#26d9d0;">Track Your Order →</a></p>`,
        text: `Order ${order.id} confirmed! Total: ₹${order.totalAmount}. Payment: ${paymentLabel}. Track at http://localhost:${PORT}/orders.html`,
        referenceId: order.id,
        dedupeKey: `order_confirm_${order.id}`
    });

    res.status(201).json({ order });
});

app.post("/api/orders/:id/cancel", authenticateToken, (req, res) => {
    const db = readDb();
    const order = db.orders.find(o => o.id === req.params.id && (o.userId === req.user.id || req.user.role === "admin"));
    if (!order) return res.status(404).json({ error: "Order not found." });
    if (["Shipped", "Out for Delivery", "Delivered", "Cancelled"].includes(order.status)) {
        return res.status(400).json({ error: `Order cannot be cancelled once it is "${order.status}".` });
    }
    order.status = "Cancelled";
    order.history.push({ status: "Cancelled", changedAt: new Date().toISOString() });
    writeDb(db);
    res.json({ order });
});

// ── SERVICE BOOKINGS & TRACKING ──
app.get("/api/bookings", authenticateToken, (req, res) => {
    const db = readDb();
    const bookings = req.user.role === "admin"
        ? db.bookings
        : db.bookings.filter(b => b.userId === req.user.id || b.email === req.user.email);
    res.json({ bookings });
});

app.get("/api/bookings/:id", (req, res) => {
    const db = readDb();
    const id = req.params.id.toUpperCase();
    const booking = db.bookings.find(b => b.id.toUpperCase() === id);
    if (!booking) return res.status(404).json({ error: `No service booking found for ID "${id}".` });
    res.json({ booking, stages: db.serviceStages });
});

app.post("/api/bookings", authenticateToken, (req, res) => {
    const { brand, model, registrationNumber, customerName, phone, serviceType, serviceDescription, preferredDate, timeSlot, address, pickupDrop } = req.body || {};
    if (!brand || !model || !registrationNumber || !customerName || !phone || !serviceType || !preferredDate || !timeSlot || !address) {
        return res.status(400).json({ error: "Please complete all required service booking fields." });
    }

    const db = readDb();
    const conflict = db.bookings.find(b => b.preferredDate === preferredDate && b.timeSlot === timeSlot && b.status !== "Cancelled");
    if (conflict) {
        return res.status(409).json({ error: `The time slot "${timeSlot}" on ${preferredDate} is already booked. Please choose another slot.` });
    }

    const booking = {
        id: `BK-2026-${Math.floor(1000 + Math.random() * 9000)}`,
        userId: req.user.id,
        customerName: String(customerName).trim(),
        phone: String(phone).trim(),
        email: req.user.email,
        brand,
        model,
        registrationNumber: String(registrationNumber).trim().toUpperCase(),
        serviceType,
        serviceDescription: String(serviceDescription || "").trim(),
        preferredDate,
        timeSlot,
        address: String(address).trim(),
        pickupDrop: Boolean(pickupDrop),
        mechanicId: null,
        mechanicName: "Unassigned",
        estimatedCompletion: preferredDate,
        status: "Booking Confirmed",
        history: [{ status: "Booking Confirmed", changedAt: new Date().toISOString() }],
        createdAt: new Date().toISOString()
    };

    db.bookings.unshift(booking);
    writeDb(db);

    queueEmail({
        userId: booking.userId,
        to: booking.email,
        type: "service_confirmation",
        title: `Service Booking Confirmed: ${booking.id}`,
        subject: `AutoCare Service Booking – ${booking.id}`,
        html: `<p>Hi <strong>${booking.customerName}</strong>,</p><p>Your motorcycle service booking <strong>${booking.id}</strong> is confirmed!</p><p><strong>Bike:</strong> ${booking.brand} ${booking.model} (${booking.registrationNumber})<br><strong>Service:</strong> ${booking.serviceType}<br><strong>Date &amp; Slot:</strong> ${booking.preferredDate} • ${booking.timeSlot}<br><strong>Pickup &amp; Drop:</strong> ${booking.pickupDrop ? "Yes" : "No"}<br><strong>Address:</strong> ${booking.address}</p><p><a href="http://localhost:${PORT}/track.html?id=${booking.id}" style="color:#26d9d0;">Track Service Progress →</a></p>`,
        text: `Service booking ${booking.id} confirmed for ${booking.brand} ${booking.model} on ${booking.preferredDate} (${booking.timeSlot}).`,
        referenceId: booking.id,
        dedupeKey: `booking_confirm_${booking.id}`
    });

    res.status(201).json({ booking });
});

// ── FEEDBACK & REVIEWS (Protected) ──
app.get("/api/feedback", (req, res) => {
    const db = readDb();
    res.json({ feedback: db.feedback });
});

app.post("/api/feedback", authenticateToken, (req, res) => {
    const { referenceId, rating, comment } = req.body || {};
    const refId = String(referenceId || "").trim().toUpperCase();
    const stars = Number(rating);
    if (!refId || !stars || stars < 1 || stars > 5 || !comment) {
        return res.status(400).json({ error: "Reference ID, rating (1-5), and comment are required." });
    }

    const db = readDb();
    if (db.feedback.some(f => f.userId === req.user.id && f.referenceId === refId)) {
        return res.status(409).json({ error: "You have already submitted feedback for this reference ID." });
    }

    const booking = db.bookings.find(b => b.id.toUpperCase() === refId);
    const order = db.orders.find(o => o.id.toUpperCase() === refId);

    if (booking) {
        if (!["Ready for Delivery", "Completed"].includes(booking.status)) {
            return res.status(400).json({ error: `Feedback can only be submitted after service completion. Current status: "${booking.status}".` });
        }
    } else if (order) {
        if (order.status !== "Delivered") {
            return res.status(400).json({ error: `Feedback can only be submitted after order delivery. Current status: "${order.status}".` });
        }
    } else {
        return res.status(404).json({ error: `No booking or order found with ID "${refId}".` });
    }

    const entry = {
        id: `FB-${Date.now().toString().slice(-6)}`,
        userId: req.user.id,
        referenceId: refId,
        referenceType: booking ? "service" : "product",
        customerName: req.user.fullName,
        rating: stars,
        comment: String(comment).trim(),
        createdAt: new Date().toISOString()
    };
    db.feedback.unshift(entry);
    writeDb(db);
    res.status(201).json({ feedback: entry });
});

// ── ADMIN APIs (Protected: Admin Only) ──
app.get("/api/admin/overview", authenticateToken, requireAdmin, (req, res) => {
    const db = readDb();
    const totalSales = db.orders.filter(o => o.status !== "Cancelled").reduce((s, o) => s + o.totalAmount, 0);
    res.json({
        stats: {
            customers: db.users.filter(u => u.role === "customer").length,
            orders: db.orders.length,
            bookings: db.bookings.length,
            totalSales
        },
        customers: db.users.filter(u => u.role === "customer").map(({ passwordHash, ...u }) => u),
        orders: db.orders,
        bookings: db.bookings,
        products: db.products,
        feedback: db.feedback,
        mechanics: db.mechanics
    });
});

app.patch("/api/admin/orders/:id", authenticateToken, requireAdmin, (req, res) => {
    const db = readDb();
    const order = db.orders.find(o => o.id === req.params.id);
    if (!order) return res.status(404).json({ error: "Order not found." });
    const prevStatus = order.status;
    if (req.body.status && req.body.status !== prevStatus) {
        order.status = req.body.status;
        order.history.push({ status: req.body.status, changedAt: new Date().toISOString() });
        writeDb(db);

        queueEmail({
            userId: order.userId,
            to: order.email,
            type: "order_status",
            title: `Order ${order.id}: ${order.status}`,
            subject: `AutoCare Order Update (${order.id}) – ${order.status}`,
            html: `<p>Hi <strong>${order.customerName}</strong>,</p><p>Your order <strong>${order.id}</strong> status has been updated from <strong>${prevStatus}</strong> to <strong style="color:#26d9d0;">${order.status}</strong>.</p><p><a href="http://localhost:${PORT}/orders.html" style="color:#26d9d0;">Track Order →</a></p>`,
            text: `Order ${order.id} updated from ${prevStatus} to ${order.status}.`,
            referenceId: order.id,
            dedupeKey: `order_${order.id}_${order.status}`
        });
    } else {
        writeDb(db);
    }
    res.json({ order });
});

app.patch("/api/admin/bookings/:id", authenticateToken, requireAdmin, (req, res) => {
    const db = readDb();
    const booking = db.bookings.find(b => b.id === req.params.id);
    if (!booking) return res.status(404).json({ error: "Booking not found." });
    if (req.body.mechanicName !== undefined) {
        booking.mechanicName = req.body.mechanicName;
    }
    const prevStatus = booking.status;
    if (req.body.status) {
        booking.status = req.body.status;
        booking.history.push({ status: req.body.status, changedAt: new Date().toISOString() });
    }
    writeDb(db);

    if (booking.email && (req.body.status !== prevStatus || req.body.mechanicName)) {
        queueEmail({
            userId: booking.userId,
            to: booking.email,
            type: "service_status",
            title: `Service ${booking.id}: ${booking.status}`,
            subject: `AutoCare Service Update (${booking.id}) – ${booking.status}`,
            html: `<p>Hi <strong>${booking.customerName}</strong>,</p><p>Your service booking <strong>${booking.id}</strong> (${booking.brand} ${booking.model}) is now <strong style="color:#26d9d0;">${booking.status}</strong>.</p><p><strong>Assigned Mechanic:</strong> ${booking.mechanicName}<br><strong>Estimated Completion:</strong> ${booking.estimatedCompletion}</p><p><a href="http://localhost:${PORT}/track.html?id=${booking.id}" style="color:#26d9d0;">Track Service →</a></p>`,
            text: `Service ${booking.id} (${booking.brand} ${booking.model}) is now ${booking.status}. Mechanic: ${booking.mechanicName}.`,
            referenceId: booking.id,
            dedupeKey: `booking_${booking.id}_${booking.status}_${booking.mechanicName}`
        });
    }
    res.json({ booking });
});

app.post("/api/admin/products", authenticateToken, requireAdmin, (req, res) => {
    const { name, brand, model, category, price, stock, description } = req.body || {};
    if (!name || !brand || !model || !category || !price) {
        return res.status(400).json({ error: "Name, brand, model, category, and price are required." });
    }
    const db = readDb();
    const product = {
        id: `PRD-${Date.now().toString().slice(-6)}`,
        sku: `AC-${brand.slice(0, 2).toUpperCase()}-${Date.now().toString().slice(-4)}`,
        name: String(name).trim(),
        brand,
        compatibleModels: [model],
        category,
        price: Number(price),
        stock: Number(stock || 10),
        image: "spare.webp",
        description: String(description || `Genuine ${brand} ${model} spare part.`).trim(),
        specifications: { Brand: brand, Model: model }
    };
    db.products.unshift(product);
    writeDb(db);
    res.status(201).json({ product });
});

// ── PHONE OTP TRACKING (Never reveals registration before OTP verification) ──
app.post("/api/otp/send", async (req, res) => {
    try {
        const result = await sendPhoneOtp(req.body && req.body.phone);
        res.json({
            message: "If this number is valid, an OTP request has been processed.",
            deliveryStatus: result.deliveryStatus,
            providerMessage: result.providerMessage
        });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.post("/api/otp/verify", (req, res) => {
    try {
        const { phone, otp } = req.body || {};
        verifyPhoneOtp(phone, otp);
        const trackingToken = jwt.sign({ phone: String(phone).trim(), scope: "phone_tracking" }, JWT_SECRET, { expiresIn: "30m" });
        res.json({ verified: true, trackingToken });
    } catch (err) {
        res.status(400).json({ error: err.message });
    }
});

app.get("/api/track/phone", (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!token) {
        return res.status(401).json({ error: "OTP verification required to view tracking details." });
    }
    try {
        const payload = jwt.verify(token, JWT_SECRET);
        if (payload.scope !== "phone_tracking" || !payload.phone) {
            return res.status(403).json({ error: "Invalid tracking session." });
        }
        const db = readDb();
        const orders = db.orders.filter(o => o.phone === payload.phone);
        const bookings = db.bookings.filter(b => b.phone === payload.phone);
        res.json({ phone: payload.phone, orders, bookings, serviceStages: db.serviceStages, orderStages: db.orderStages });
    } catch {
        res.status(401).json({ error: "Tracking session expired. Please verify OTP again." });
    }
});

// ── CUSTOMER NOTIFICATION HISTORY ──
app.get("/api/notifications", authenticateToken, (req, res) => {
    const db = ensureNotificationTables(readDb());
    const list = db.notificationLogs.filter(n => n.userId === req.user.id || n.recipientEmail === req.user.email);
    res.json({ notifications: list });
});

app.patch("/api/notifications/:id/read", authenticateToken, (req, res) => {
    const db = ensureNotificationTables(readDb());
    const n = db.notificationLogs.find(x => x.id === req.params.id && (x.userId === req.user.id || x.recipientEmail === req.user.email));
    if (!n) return res.status(404).json({ error: "Notification not found." });
    n.isRead = true;
    writeDb(db);
    res.json({ notification: n });
});

// ── ADMIN NOTIFICATION MANAGEMENT ──
app.get("/api/admin/notifications", authenticateToken, requireAdmin, (req, res) => {
    const db = ensureNotificationTables(readDb());
    res.json({
        emailLogs: db.notificationLogs,
        smsOtps: db.otpVerifications.map(({ otpHash, ...rest }) => rest)
    });
});

app.post("/api/admin/notifications/:id/retry", authenticateToken, requireAdmin, async (req, res) => {
    const result = await deliverEmailJob(req.params.id);
    if (!result.ok) {
        return res.status(400).json({ error: result.error, retried: true });
    }
    res.json({ message: "Email retried and sent successfully.", result });
});

// ── WISHLIST (Protected) ──
app.get("/api/wishlist", authenticateToken, (req, res) => {
    const db = readDb();
    if (!db.wishlists) db.wishlists = [];
    const items = db.wishlists.filter(w => w.userId === req.user.id);
    res.json({ wishlist: items });
});

app.post("/api/wishlist", authenticateToken, (req, res) => {
    const { productId } = req.body || {};
    if (!productId) return res.status(400).json({ error: "Product ID is required." });
    const db = readDb();
    if (!db.wishlists) db.wishlists = [];
    const prod = db.products.find(p => p.id === productId);
    if (!prod) return res.status(404).json({ error: "Product not found." });
    if (!db.wishlists.some(w => w.userId === req.user.id && w.productId === productId)) {
        db.wishlists.unshift({ id: `WL-${Date.now().toString().slice(-6)}`, userId: req.user.id, productId, name: prod.name, price: prod.price, image: prod.image, createdAt: new Date().toISOString() });
        writeDb(db);
    }
    res.json({ message: "Added to wishlist.", wishlist: db.wishlists.filter(w => w.userId === req.user.id) });
});

app.listen(PORT, () => {
    console.log(`AutoCare production server running at http://localhost:${PORT}`);
});
