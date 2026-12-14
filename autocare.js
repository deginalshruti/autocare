/* Shared AutoCare Frontend Client */
(function () {
    const CART_KEY = "autocare_cart_v2";
    const USER_KEY = "autocare_user_v2";
    const TOKEN_KEY = "autocare_token_v2";
    let currentUser = null;
    let cartCache = null;
    let cartLoadPromise = null;

    window.AutoCare = {
        getToken() {
            return localStorage.getItem(TOKEN_KEY) || "";
        },
        getUser() {
            if (currentUser) return currentUser;
            try {
                return JSON.parse(localStorage.getItem(USER_KEY) || "null");
            } catch {
                return null;
            }
        },
        setSession(token, user) {
            const previousEmail = this.getUser()?.email || "";
            if (previousEmail && user?.email && previousEmail.toLowerCase() !== user.email.toLowerCase()) {
                cartCache = null;
            }
            currentUser = user || null;
            if (token) localStorage.setItem(TOKEN_KEY, token);
            if (user) {
                localStorage.setItem(USER_KEY, JSON.stringify(user));
            } else {
                localStorage.removeItem(USER_KEY);
                localStorage.removeItem(TOKEN_KEY);
            }
            this.renderAuthControls();
        },
        async logout() {
            try {
                await this.api("/api/auth/logout", { method: "POST" });
            } catch {}
            currentUser = null;
            cartCache = null;
            localStorage.removeItem(USER_KEY);
            localStorage.removeItem(TOKEN_KEY);
            window.location.href = "./log.html";
        },
        async syncSession() {
            if (!this.getToken() && !this.getUser()) {
                currentUser = null;
                this.renderAuthControls();
                return null;
            }
            try {
                const { user } = await this.api("/api/auth/me");
                currentUser = user || null;
                if (currentUser) {
                    localStorage.setItem(USER_KEY, JSON.stringify(currentUser));
                } else {
                    localStorage.removeItem(USER_KEY);
                    localStorage.removeItem(TOKEN_KEY);
                }
                this.renderAuthControls();
                return currentUser;
            } catch {
                currentUser = null;
                cartCache = null;
                localStorage.removeItem(USER_KEY);
                localStorage.removeItem(TOKEN_KEY);
                this.renderAuthControls();
                return null;
            }
        },
        getCart() {
            let cart = cartCache;
            if (!cart) {
                try {
                    cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
                } catch {
                    cart = [];
                }
            }
            return Array.isArray(cart) ? cart.map(item => ({ ...item })) : [];
        },
        async loadCart() {
            if (cartLoadPromise) return cartLoadPromise;
            cartLoadPromise = (async () => {
                const user = this.getUser();
                if (!user) {
                    try {
                        cartCache = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
                    } catch {
                        cartCache = [];
                    }
                    this.updateCartBadges();
                    return cartCache;
                }

                let localCart = [];
                try {
                    localCart = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
                } catch {
                    localCart = [];
                }
                localCart = Array.isArray(localCart) ? localCart.map(item => ({ productId: item.productId, qty: Number(item.qty) })) : [];
                const { cart: serverCart } = await this.api("/api/cart");
                const merged = new Map(serverCart.map(item => [item.productId, Number(item.qty)]));
                for (const item of localCart) {
                    if (item.productId && Number.isInteger(item.qty) && item.qty > 0) {
                        merged.set(item.productId, (merged.get(item.productId) || 0) + item.qty);
                    }
                }
                cartCache = localCart.length
                    ? (await this.api("/api/cart", {
                        method: "PUT",
                        body: JSON.stringify({ items: [...merged].map(([productId, qty]) => ({ productId, qty })) })
                    })).cart
                    : serverCart;
                localStorage.removeItem(CART_KEY);
                this.updateCartBadges();
                return cartCache;
            })();
            try {
                return await cartLoadPromise;
            } finally {
                cartLoadPromise = null;
            }
        },
        async saveCart(cart) {
            if (this.getUser()) {
                const { cart: savedCart } = await this.api("/api/cart", {
                    method: "PUT",
                    body: JSON.stringify({ items: cart.map(item => ({ productId: item.productId, qty: item.qty })) })
                });
                cartCache = savedCart;
                localStorage.removeItem(CART_KEY);
            } else {
                cartCache = cart;
                localStorage.setItem(CART_KEY, JSON.stringify(cart));
            }
            this.updateCartBadges();
            return cartCache;
        },
        async addToCart(product, qty = 1) {
            if (!Number.isInteger(Number(qty)) || Number(qty) < 1) {
                throw new Error("Choose a whole-number quantity greater than zero.");
            }
            const stock = Number(product.stock);
            if (!Number.isFinite(stock) || stock < 1) throw new Error("This product is out of stock.");
            if (this.getUser() && !cartCache) await this.loadCart();
            const cart = this.getCart();
            const existing = cart.find(i => i.productId === product.id);
            if (existing) {
                if (Number(existing.qty) + Number(qty) > stock) {
                    throw new Error(`Only ${stock} unit(s) are currently available.`);
                }
                existing.qty = Number(existing.qty) + Number(qty);
            } else {
                cart.push({
                    productId: product.id,
                    name: product.name,
                    price: Number(product.price),
                    stock: Number(product.stock),
                    image: product.image || this.partFallbackUrl(product.id),
                    qty: Number(qty)
                });
            }
            return this.saveCart(cart);
        },
        updateCartBadges() {
            const count = this.getCart().reduce((sum, item) => sum + Number(item.qty || 0), 0);
            document.querySelectorAll("[data-cart-count]").forEach(el => {
                el.textContent = count;
            });
        },
        async api(url, options = {}) {
            const host = window.location.hostname || "localhost";
            const apiBase = (window.location.protocol === "file:" || (window.location.port && window.location.port !== "3000"))
                ? `http://${host}:3000`
                : "";
            const fullUrl = url.startsWith("http") ? url : `${apiBase}${url}`;
            const token = this.getToken();
            const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
            if (token) headers["Authorization"] = `Bearer ${token}`;

            const res = await fetch(fullUrl, { ...options, headers, credentials: "include" });
            const text = await res.text();
            let data = {};
            try {
                data = text ? JSON.parse(text) : {};
            } catch {
                data = { error: `HTTP ${res.status}: ${text.slice(0, 120) || res.statusText}` };
            }
            if (!res.ok) {
                throw new Error(data.error || `Request failed with HTTP ${res.status}`);
            }
            return data;
        },
        bikeFallbackUrl(brand, model) {
            return `/api/bike-image/${encodeURIComponent(brand)}/${encodeURIComponent(model)}`;
        },
        partFallbackUrl(productId) {
            return `/api/part-image/${encodeURIComponent(productId)}`;
        },
        escapeHTML(value) {
            return String(value ?? "").replace(/[&<>"']/g, character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[character]);
        },
        profileDropdownHtml(user) {
            const name = this.escapeHTML(user.fullName || user.email || "Rider");
            const email = this.escapeHTML(user.email || "");
            const initials = name.split(" ").map(p => p[0]).join("").slice(0, 2).toUpperCase();
            return `
                <div class="ac-profile-wrap" style="position:relative;display:inline-block;">
                    <button type="button" id="ac-profile-btn" onclick="AutoCare.toggleDropdown(event)" style="display:inline-flex;align-items:center;gap:8px;background:rgba(38,217,208,0.14);border:1px solid rgba(38,217,208,0.4);color:#fff;padding:5px 12px 5px 6px;border-radius:999px;cursor:pointer;font-weight:600;font-size:13px;">
                        <span style="width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,#26d9d0,#7c3aed,#d946ef);display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;color:#fff;">${initials}</span>
                        <span>${name.split(" ")[0]} ▾</span>
                    </button>
                    <div id="ac-profile-menu" style="display:none;position:absolute;right:0;top:115%;min-width:220px;background:#0a102a;border:1px solid rgba(38,217,208,0.35);border-radius:12px;box-shadow:0 16px 40px rgba(0,0,0,0.6);padding:8px;z-index:200;">
                        <div style="padding:8px 10px;border-bottom:1px solid rgba(148,163,184,0.16);margin-bottom:6px;">
                            <div style="font-weight:700;font-size:13.5px;color:#fff;">${name}</div>
                            <div style="font-size:11.5px;color:#94a3b8;">${email}</div>
                        </div>
                        <a href="./profile.html" style="display:block;padding:8px 10px;border-radius:8px;font-size:13px;color:#e2e8f0;">My Profile</a>
                        <a href="./orders.html" style="display:block;padding:8px 10px;border-radius:8px;font-size:13px;color:#e2e8f0;">My Orders</a>
                        <a href="./booking.html" style="display:block;padding:8px 10px;border-radius:8px;font-size:13px;color:#e2e8f0;">My Service Bookings</a>
                        <a href="./track.html" style="display:block;padding:8px 10px;border-radius:8px;font-size:13px;color:#e2e8f0;">Track My Order / Service</a>
                        <a href="./notifications.html" style="display:block;padding:8px 10px;border-radius:8px;font-size:13px;color:#e2e8f0;">My Notifications</a>
                        <a href="./profile.html#addresses" style="display:block;padding:8px 10px;border-radius:8px;font-size:13px;color:#e2e8f0;">Saved Addresses</a>
                        <a href="./profile.html#settings" style="display:block;padding:8px 10px;border-radius:8px;font-size:13px;color:#e2e8f0;">Account Settings</a>
                        ${user.role === "admin" ? `<a href="./admin.html" style="display:block;padding:8px 10px;border-radius:8px;font-size:13px;color:#26d9d0;font-weight:700;">Admin Dashboard</a>` : ""}
                        <button type="button" onclick="AutoCare.logout()" style="width:100%;text-align:left;padding:8px 10px;border-radius:8px;font-size:13px;color:#fca5a5;background:transparent;border:none;cursor:pointer;margin-top:4px;border-top:1px solid rgba(148,163,184,0.16);">Logout</button>
                    </div>
                </div>
            `;
        },
        toggleDropdown(e) {
            e.stopPropagation();
            const menu = document.getElementById("ac-profile-menu");
            if (menu) menu.style.display = menu.style.display === "block" ? "none" : "block";
        },
        renderAuthControls() {
            const isAuthPage = /(?:log|signup)\.html$/i.test(window.location.pathname);
            const user = isAuthPage ? null : this.getUser();

            const homeAuth = document.getElementById("nav-auth");
            if (homeAuth) {
                const cartCount = this.getCart().reduce((s, i) => s + Number(i.qty || 0), 0);
                homeAuth.innerHTML = `
                    ${user
                        ? this.profileDropdownHtml(user)
                        : `<a href="./log.html" class="apw-icon-link"><span>👤</span><span>Login / Signup</span></a>`
                    }
                    <a href="./services.html#cart" class="apw-icon-link" aria-label="Cart">
                        <span>🛒</span>
                        <span>Cart</span>
                        <span class="apw-cart-badge" data-cart-count>${cartCount}</span>
                    </a>
                `;
            }

            const subAuth = document.getElementById("ac-nav-auth");
            if (subAuth) {
                subAuth.innerHTML = user
                    ? this.profileDropdownHtml(user)
                    : `<a href="./log.html" class="ac-btn ac-btn-primary" style="padding:7px 14px;font-size:13px;">Login / Signup</a>`;
            }
        },
        renderHeader(activePage) {
            const headerEl = document.getElementById("ac-site-header");
            if (!headerEl) return;
            const isAuthPage = /(?:log|signup)\.html$/i.test(window.location.pathname);
            const user = isAuthPage ? null : this.getUser();
            const isAdmin = user && user.role === "admin";
            const navLinks = [
                { href: "./index.html", label: "Home", id: "home" },
                { href: "./index.html#bike-selector", label: "Select Your Bike", id: "bike" },
                { href: "./services.html", label: "Spare Parts", id: "parts" },
                { href: "./orders.html", label: "My Orders", id: "orders" },
                { href: "./booking.html", label: "Book a Service", id: "booking" },
                { href: "./track.html", label: "Track Service", id: "track" },
                { href: "./notifications.html", label: "Notifications", id: "notifications" },
                { href: "./feedback.html", label: "Feedback", id: "feedback" }
            ];
            if (isAdmin) {
                navLinks.push({ href: "./admin.html", label: "Admin Dashboard", id: "admin" });
            }

            headerEl.innerHTML = `
                <div class="ac-topbar">
                    <div class="ac-container ac-topbar-inner">
                        <span>AutoCare – Your Ride, Our Care</span>
                        <span>Genuine Motorcycle Spare Parts &amp; Doorstep Servicing</span>
                    </div>
                </div>
                <header class="ac-header">
                    <div class="ac-container ac-header-main">
                        <a href="./index.html" class="ac-logo">
                            <img src="logo.webp" alt="AutoCare Logo">
                            <div class="ac-logo-text">
                                <strong>AUTOCARE</strong>
                                <small>Your Ride, Our Care</small>
                            </div>
                        </a>
                        <nav class="ac-nav" aria-label="Primary Navigation">
                            ${navLinks.map(l => `<a href="${l.href}" class="${l.id === activePage ? "active" : ""}">${l.label}</a>`).join("")}
                        </nav>
                        <div class="ac-nav-actions">
                            <a href="./services.html#cart" class="ac-cart-pill">
                                🛒 Cart <span class="ac-badge" data-cart-count>0</span>
                            </a>
                            <div id="ac-nav-auth"></div>
                        </div>
                    </div>
                </header>
            `;
            this.renderAuthControls();
            this.updateCartBadges();
        }
    };

    document.addEventListener("click", () => {
        const menu = document.getElementById("ac-profile-menu");
        if (menu) menu.style.display = "none";
    });

    document.addEventListener("DOMContentLoaded", () => {
        AutoCare.renderAuthControls();
        AutoCare.updateCartBadges();
        AutoCare.syncSession();
    });
})();