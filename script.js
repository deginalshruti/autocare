/* =========================================
   AUTOCARE - FRONTEND INTERACTION SCRIPT
   Auth, Services Filter, Booking & Dashboard
========================================= */

(function () {
    const STORAGE_KEYS = {
        USERS: "autocare_users",
        CURRENT_USER: "autocare_current_user",
        BOOKINGS: "autocare_bookings",
        VEHICLES: "autocare_vehicles",
        SUBSCRIBERS: "autocare_subscribers"
    };

    const BOOKING_STAGES = ["Order Placed", "Confirmed", "In Progress", "Ready", "Completed"];
    const SESSION_KEY = "autocare_session";
    const REMEMBER_KEY = "autocare_remember";

    const DEFAULT_USERS = [
        {
            name: "Alex Rider",
            email: "demo@autocare.com",
            phone: "9876543210",
            password: "Demo@1234",
            vehicleModel: "Royal Enfield Bullet 350",
            role: "customer"
        },
        {
            name: "AutoCare Admin",
            email: "admin@autocare.com",
            phone: "9876543210",
            password: "admin123",
            vehicleModel: "",
            role: "admin"
        }
    ];

    const DEFAULT_VEHICLES = [
        {
            id: "veh-1",
            type: "Motorcycle",
            model: "Royal Enfield Bullet 350",
            reg: "KA 01 RE 3500"
        },
        {
            id: "veh-2",
            type: "Motorcycle",
            model: "KTM RC 390",
            reg: "KA 05 KT 3901"
        }
    ];

    const DEFAULT_BOOKINGS = [
        {
            id: "AC-2026-1042",
            name: "Alex Rider",
            phone: "9876543210",
            email: "demo@autocare.com",
            vehicleType: "Motorcycle",
            vehicleModel: "Royal Enfield Bullet 350",
            regNumber: "KA 01 RE 3500",
            serviceKey: "full-service",
            serviceName: "Full Bike Servicing",
            addons: ["Chain Clean & Lube"],
            mode: "Workshop Drop-off",
            date: getOffsetDate(1),
            slot: "11:30 AM",
            total: 1749,
            duration: "2–3 hrs",
            stageIndex: 2,
            cancelled: false,
            notes: "Check rear brake squeak.",
            mechanic: "Ravi Kumar",
            expected: getOffsetDate(2)
        },
        {
            id: "AC-2026-0987",
            name: "Alex Rider",
            phone: "9876543210",
            email: "demo@autocare.com",
            vehicleType: "Motorcycle",
            vehicleModel: "KTM RC 390",
            regNumber: "KA 05 KT 3901",
            serviceKey: "detailing",
            serviceName: "Foam Wash & Ceramic Detailing",
            addons: [],
            mode: "Workshop Drop-off",
            date: getOffsetDate(-3),
            slot: "02:30 PM",
            total: 899,
            duration: "1.5 hrs",
            stageIndex: 4,
            cancelled: false,
            notes: "Matte finish protection.",
            mechanic: "Sneha Patil",
            expected: getOffsetDate(-2)
        }
    ];

    function getOffsetDate(daysOffset) {
        const d = new Date();
        d.setDate(d.getDate() + daysOffset);
        return d.toISOString().split("T")[0];
    }

    function readJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (err) {
            return fallback;
        }
    }

    function writeJSON(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function isValidPhone(phone) {
        let digits = String(phone).replace(/\D/g, "");
        if (digits.length === 12 && digits.indexOf("91") === 0) digits = digits.slice(2);
        if (digits.length === 11 && digits.charAt(0) === "0") digits = digits.slice(1);
        return /^[6-9]\d{9}$/.test(digits);
    }

    function readSession() {
        try {
            const raw = sessionStorage.getItem(SESSION_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (err) {
            return null;
        }
    }

    function getSession() {
        let session = readSession();
        if (!session) {
            session = readJSON(REMEMBER_KEY, null);
            if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        }
        return session;
    }

    function syncAutoCareAuthControls() {
        if (window.AutoCare && typeof window.AutoCare.renderAuthControls === "function") {
            window.AutoCare.renderAuthControls();
        }
    }

    function setSession(user, remember) {
        const session = {
            name: user.name,
            email: user.email,
            phone: user.phone || "",
            role: user.role || "customer"
        };
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
        writeJSON(STORAGE_KEYS.CURRENT_USER, session);
        if (remember) writeJSON(REMEMBER_KEY, session);
        else localStorage.removeItem(REMEMBER_KEY);
        syncAutoCareAuthControls();
        return session;
    }

    function clearSession() {
        sessionStorage.removeItem(SESSION_KEY);
        localStorage.removeItem(REMEMBER_KEY);
        localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
        syncAutoCareAuthControls();
    }

    function shiftDate(iso, days) {
        const parts = String(iso).split("-");
        const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        dt.setDate(dt.getDate() + days);
        const month = String(dt.getMonth() + 1).padStart(2, "0");
        const day = String(dt.getDate()).padStart(2, "0");
        return dt.getFullYear() + "-" + month + "-" + day;
    }

    function redirectAfterAuth(role) {
        const params = new URLSearchParams(window.location.search);
        let next = params.get("next") || "";
        next = next.replace(/^\.\//, "");
        if (next.indexOf("..") !== -1 || next.indexOf("//") !== -1 || next.indexOf("\\") !== -1 || next.indexOf(":") !== -1) {
            next = "";
        }
        const allowed = /^[A-Za-z0-9\-]+\.html(\?[A-Za-z0-9\-._~%=&+]*)?$/;
        if (next && allowed.test(next)) {
            const file = next.split("?")[0].toLowerCase();
            if (file === "admin.html" && role !== "admin") return "./dashboard.html";
            return "./" + next;
        }
        return role === "admin" ? "./admin.html" : "./dashboard.html";
    }

    function ensureSeedData() {
        const users = readJSON(STORAGE_KEYS.USERS, null);
        if (!users) {
            writeJSON(STORAGE_KEYS.USERS, DEFAULT_USERS);
        } else {
            DEFAULT_USERS.forEach(function (seed) {
                const found = users.find(function (user) {
                    return user.email.toLowerCase() === seed.email.toLowerCase();
                });
                if (!found) users.push(seed);
                else if (!found.role) found.role = seed.role;
            });
            writeJSON(STORAGE_KEYS.USERS, users);
        }
        if (!localStorage.getItem(STORAGE_KEYS.VEHICLES)) {
            writeJSON(STORAGE_KEYS.VEHICLES, DEFAULT_VEHICLES);
        }
        if (!localStorage.getItem(STORAGE_KEYS.BOOKINGS)) {
            writeJSON(STORAGE_KEYS.BOOKINGS, DEFAULT_BOOKINGS);
        }
    }

    function showMessage(element, text, type) {
        if (!element) return;
        element.textContent = text;
        element.className = "message " + type;
    }

    function clearMessage(element) {
        if (!element) return;
        element.textContent = "";
        element.className = "message";
    }

    function isValidEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    }

    function isStrongPassword(password) {
        return (
            password.length >= 8 &&
            /[A-Z]/.test(password) &&
            /[a-z]/.test(password) &&
            /[0-9]/.test(password) &&
            /[^A-Za-z0-9]/.test(password)
        );
    }

    function escapeHTML(str) {
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    /* 1. NAVBAR & AUTH STATUS */
    function initNavigation() {
        const navToggle = document.getElementById("nav-toggle");
        const navMenu = document.getElementById("nav-menu");

        if (navToggle && navMenu) {
            navToggle.addEventListener("click", function () {
                const isOpen = navMenu.classList.toggle("open");
                navToggle.setAttribute("aria-expanded", String(isOpen));
                navToggle.textContent = isOpen ? "✕" : "☰";
            });
        }

        const dashLogoutBtn = document.getElementById("dash-logout-btn");
        const currentUser = readJSON(STORAGE_KEYS.CURRENT_USER, null);

        if (dashLogoutBtn && currentUser && currentUser.name) {
            dashLogoutBtn.style.display = "inline-flex";
            dashLogoutBtn.addEventListener("click", function () {
                clearSession();
                window.location.href = "./index.html";
            });
        }
    }

    /* 2. PASSWORD VISIBILITY TOGGLES */
    function initPasswordToggles() {
        const toggleButtons = document.querySelectorAll(".toggle-password");
        toggleButtons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                const targetId = btn.getAttribute("data-target");
                const input = document.getElementById(targetId);
                if (!input) return;

                const show = input.type === "password";
                input.type = show ? "text" : "password";
                btn.textContent = show ? "Hide" : "Show";
            });
        });
    }

    /* 3. LOGIN & SIGNUP FORMS */
    function initAuthForms() {
        const loginForm = document.getElementById("login-form");
        const fillDemoBtn = document.getElementById("fill-demo-login");

        if (fillDemoBtn) {
            fillDemoBtn.addEventListener("click", function () {
                const emailInput = document.getElementById("login-email");
                const passwordInput = document.getElementById("login-password");
                if (emailInput) emailInput.value = "demo@autocare.com";
                if (passwordInput) passwordInput.value = "Demo@1234";
                clearMessage(document.getElementById("login-message"));
            });
        }

        const fillAdminBtn = document.getElementById("fill-admin-login");
        if (fillAdminBtn) {
            fillAdminBtn.addEventListener("click", function () {
                const emailInput = document.getElementById("login-email");
                const passwordInput = document.getElementById("login-password");
                if (emailInput) emailInput.value = "admin@autocare.com";
                if (passwordInput) passwordInput.value = "admin123";
                clearMessage(document.getElementById("login-message"));
            });
        }

        if (loginForm) {
            loginForm.addEventListener("submit", function (event) {
                event.preventDefault();

                const email = document.getElementById("login-email").value.trim();
                const password = document.getElementById("login-password").value;
                const messageEl = document.getElementById("login-message");

                if (!email || !password) {
                    showMessage(messageEl, "Please enter both your email address and password.", "error");
                    return;
                }

                if (!isValidEmail(email)) {
                    showMessage(messageEl, "Please enter a valid email address.", "error");
                    return;
                }

                const users = readJSON(STORAGE_KEYS.USERS, DEFAULT_USERS);
                const matchedUser = users.find(function (u) {
                    return u.email.toLowerCase() === email.toLowerCase();
                });

                if (!matchedUser) {
                    showMessage(messageEl, "No account found with this email. Please sign up first.", "error");
                    return;
                }

                if (matchedUser.password !== password) {
                    showMessage(messageEl, "Incorrect password for this account.", "error");
                    return;
                }

                const remember = document.getElementById("remember-me");
                setSession(matchedUser, !!(remember && remember.checked));

                showMessage(messageEl, "Login successful. Opening your workshop dashboard...", "success");
                setTimeout(function () {
                    window.location.href = redirectAfterAuth(matchedUser.role || "customer");
                }, 600);
            });
        }

        const signupForm = document.getElementById("signup-form");
        if (signupForm) {
            signupForm.addEventListener("submit", function (event) {
                event.preventDefault();

                const name = document.getElementById("name").value.trim();
                const phone = document.getElementById("phone").value.trim();
                const email = document.getElementById("email").value.trim();
                const vehicleModel = document.getElementById("vehicle-model").value.trim();
                const password = document.getElementById("password").value;
                const confirmPassword = document.getElementById("confirm-password").value;
                const messageEl = document.getElementById("signup-message");

                if (!name || !phone || !email || !password || !confirmPassword) {
                    showMessage(messageEl, "Please fill in all required fields.", "error");
                    return;
                }

                if (name.length < 2) {
                    showMessage(messageEl, "Please enter your full name.", "error");
                    return;
                }

                if (!isValidPhone(phone)) {
                    showMessage(messageEl, "Please enter a valid 10-digit Indian mobile number.", "error");
                    return;
                }

                if (!isValidEmail(email)) {
                    showMessage(messageEl, "Please enter a valid email address.", "error");
                    return;
                }

                if (password.length < 6) {
                    showMessage(messageEl, "Password must be at least 6 characters.", "error");
                    return;
                }

                if (password !== confirmPassword) {
                    showMessage(messageEl, "Passwords do not match.", "error");
                    return;
                }

                const users = readJSON(STORAGE_KEYS.USERS, DEFAULT_USERS);
                const exists = users.some(function (u) {
                    return u.email.toLowerCase() === email.toLowerCase();
                });

                if (exists) {
                    showMessage(messageEl, "An account with this email already exists. Please login instead.", "error");
                    return;
                }

                const newUser = {
                    name: name,
                    phone: phone,
                    email: email,
                    password: password,
                    vehicleModel: vehicleModel,
                    role: "customer"
                };
                users.push(newUser);
                writeJSON(STORAGE_KEYS.USERS, users);
                setSession(newUser, false);

                if (vehicleModel) {
                    const vehicles = readJSON(STORAGE_KEYS.VEHICLES, DEFAULT_VEHICLES);
                    vehicles.unshift({
                        id: "veh-" + Date.now(),
                        type: "Motorcycle",
                        model: vehicleModel,
                        reg: "NEW VEHICLE"
                    });
                    writeJSON(STORAGE_KEYS.VEHICLES, vehicles);
                }

                showMessage(messageEl, "Account created. Opening your dashboard...", "success");
                setTimeout(function () {
                    window.location.href = redirectAfterAuth("customer");
                }, 700);
            });
        }
    }

    /* 4. NEWSLETTER SUBSCRIBE FORM */
    function initSubscribeForm() {
        const subscribeForm = document.getElementById("subscribe-form");
        if (!subscribeForm) return;

        subscribeForm.addEventListener("submit", function (event) {
            event.preventDefault();
            const emailInput = document.getElementById("subscribe-email");
            const messageEl = document.getElementById("subscribe-message");
            const email = emailInput ? emailInput.value.trim() : "";

            if (!email || !isValidEmail(email)) {
                showMessage(messageEl, "Please enter a valid email address to subscribe.", "error");
                return;
            }

            const subscribers = readJSON(STORAGE_KEYS.SUBSCRIBERS, []);
            if (!subscribers.includes(email.toLowerCase())) {
                subscribers.push(email.toLowerCase());
                writeJSON(STORAGE_KEYS.SUBSCRIBERS, subscribers);
            }

            showMessage(messageEl, "Thanks for subscribing! Maintenance updates will be sent to " + email + ".", "success");
            subscribeForm.reset();
        });
    }

    /* 5. SERVICES PAGE FILTER & SEARCH */
    function initServicesPage() {
        const catalog = document.getElementById("services-catalog");
        if (!catalog) return;

        const filterButtons = document.querySelectorAll(".filter-tab");
        const searchInput = document.getElementById("service-search");
        const cards = catalog.querySelectorAll(".catalog-card");
        const emptyState = document.getElementById("services-empty");

        let activeCategory = "all";

        const params = new URLSearchParams(window.location.search);
        const paramCategory = params.get("category");
        if (paramCategory) {
            activeCategory = paramCategory;
            filterButtons.forEach(function (btn) {
                btn.classList.toggle("active", btn.getAttribute("data-category") === paramCategory);
            });
        }

        function applyFilters() {
            const query = searchInput ? searchInput.value.trim().toLowerCase() : "";
            let visibleCount = 0;

            cards.forEach(function (card) {
                const cat = card.getAttribute("data-category");
                const titleText = (card.getAttribute("data-title") || "") + " " + card.textContent.toLowerCase();
                const matchesCat = activeCategory === "all" || cat === activeCategory;
                const matchesQuery = !query || titleText.includes(query);

                const show = matchesCat && matchesQuery;
                card.style.display = show ? "flex" : "none";
                if (show) visibleCount++;
            });

            if (emptyState) {
                emptyState.style.display = visibleCount === 0 ? "block" : "none";
            }
        }

        filterButtons.forEach(function (btn) {
            btn.addEventListener("click", function () {
                activeCategory = btn.getAttribute("data-category");
                filterButtons.forEach(function (b) {
                    b.classList.remove("active");
                });
                btn.classList.add("active");
                applyFilters();
            });
        });

        if (searchInput) {
            searchInput.addEventListener("input", applyFilters);
        }

        applyFilters();
    }

    /* 6. BOOKING PAGE INTERACTIONS */
    function initBookingPage() {
        const bookingForm = document.getElementById("booking-form");
        if (!bookingForm) return;
        if (!getSession()) return;

        const currentUser = readJSON(STORAGE_KEYS.CURRENT_USER, null);
        const nameInput = document.getElementById("book-name");
        const phoneInput = document.getElementById("book-phone");
        const emailInput = document.getElementById("book-email");
        const modelInput = document.getElementById("book-vehicle-model");
        const regInput = document.getElementById("book-reg-number");
        const serviceSelect = document.getElementById("book-service");
        const dateInput = document.getElementById("book-date");
        const modeInput = document.getElementById("book-mode");
        const slotInput = document.getElementById("book-slot");
        const addonBoxes = bookingForm.querySelectorAll('input[name="addons"]');
        const modePills = document.querySelectorAll(".mode-pill");
        const slotPills = document.querySelectorAll(".slot-pill");

        if (currentUser) {
            if (nameInput && !nameInput.value) nameInput.value = currentUser.name || "";
            if (phoneInput && !phoneInput.value) phoneInput.value = currentUser.phone || "";
            if (emailInput && !emailInput.value) emailInput.value = currentUser.email || "";
        }

        const today = getOffsetDate(0);
        if (dateInput) {
            dateInput.min = today;
            if (!dateInput.value) dateInput.value = getOffsetDate(1);
        }

        const params = new URLSearchParams(window.location.search);
        const serviceParam = params.get("service");
        const vehicleParam = params.get("vehicle");
        const regParam = params.get("reg");

        if (serviceParam && serviceSelect) {
            const matchingOption = Array.from(serviceSelect.options).find(function (opt) {
                return opt.value === serviceParam;
            });
            if (matchingOption) serviceSelect.value = serviceParam;
        }
        if (vehicleParam && modelInput) modelInput.value = vehicleParam;
        if (regParam && regInput) regInput.value = regParam;

        let pickupFee = 0;

        function updateSummary() {
            const selectedOption = serviceSelect.options[serviceSelect.selectedIndex];
            const basePrice = Number(selectedOption.getAttribute("data-price") || 0);
            const duration = selectedOption.getAttribute("data-duration") || "1–2 hrs";
            const serviceLabel = selectedOption.textContent.split("—")[0].trim();

            let addonsTotal = 0;
            const selectedAddons = [];
            addonBoxes.forEach(function (box) {
                if (box.checked) {
                    addonsTotal += Number(box.getAttribute("data-price") || 0);
                    selectedAddons.push(box.value);
                }
            });

            const total = basePrice + addonsTotal + pickupFee;
            const vehicleText = modelInput.value.trim()
                ? modelInput.value.trim() + (regInput.value.trim() ? " (" + regInput.value.trim().toUpperCase() + ")" : "")
                : "Not specified yet";

            document.getElementById("summary-service").textContent = serviceLabel;
            document.getElementById("summary-vehicle").textContent = vehicleText;
            document.getElementById("summary-mode").textContent = modeInput.value;
            document.getElementById("summary-schedule").textContent = (dateInput.value || "Select date") + " · " + slotInput.value;
            document.getElementById("summary-addons").textContent = selectedAddons.length ? selectedAddons.join(", ") : "None";
            document.getElementById("summary-duration").textContent = duration;
            document.getElementById("summary-total").textContent = "₹" + total.toLocaleString("en-IN");

            return { serviceLabel: serviceLabel, duration: duration, selectedAddons: selectedAddons, total: total };
        }

        modePills.forEach(function (pill) {
            pill.addEventListener("click", function () {
                modePills.forEach(function (p) { p.classList.remove("active"); });
                pill.classList.add("active");
                modeInput.value = pill.getAttribute("data-mode");
                pickupFee = Number(pill.getAttribute("data-fee") || 0);
                updateSummary();
            });
        });

        slotPills.forEach(function (pill) {
            pill.addEventListener("click", function () {
                slotPills.forEach(function (p) { p.classList.remove("active"); });
                pill.classList.add("active");
                slotInput.value = pill.getAttribute("data-slot");
                updateSummary();
            });
        });

        [serviceSelect, modelInput, regInput, dateInput].forEach(function (el) {
            if (el) el.addEventListener("input", updateSummary);
            if (el) el.addEventListener("change", updateSummary);
        });
        addonBoxes.forEach(function (box) {
            box.addEventListener("change", updateSummary);
        });

        updateSummary();

        bookingForm.addEventListener("submit", function (event) {
            event.preventDefault();
            const messageEl = document.getElementById("booking-message");
            const confirmationBox = document.getElementById("booking-confirmation");

            const name = nameInput.value.trim();
            const phone = phoneInput.value.trim();
            const email = emailInput.value.trim();
            const vehicleType = document.getElementById("book-vehicle-type").value;
            const vehicleModel = modelInput.value.trim();
            const regNumber = regInput.value.trim().toUpperCase();
            const dateVal = dateInput.value;
            const notes = document.getElementById("book-notes").value.trim();

            if (!name || !phone || !email || !vehicleModel || !regNumber || !dateVal) {
                showMessage(messageEl, "Please complete all required owner, vehicle, and schedule fields.", "error");
                return;
            }

            if (!isValidEmail(email)) {
                showMessage(messageEl, "Please enter a valid email address.", "error");
                return;
            }

            if (!isValidPhone(phone)) {
                showMessage(messageEl, "Please enter a valid 10-digit Indian mobile number.", "error");
                return;
            }

            clearMessage(messageEl);
            const summary = updateSummary();
            const bookingId = "AC-2026-" + Math.floor(1000 + Math.random() * 9000);

            const newBooking = {
                id: bookingId,
                name: name,
                phone: phone,
                email: email,
                vehicleType: vehicleType,
                vehicleModel: vehicleModel,
                regNumber: regNumber,
                serviceKey: serviceSelect.value,
                serviceName: summary.serviceLabel,
                addons: summary.selectedAddons,
                mode: modeInput.value,
                date: dateVal,
                slot: slotInput.value,
                total: summary.total,
                duration: summary.duration,
                stageIndex: 0,
                cancelled: false,
                notes: notes,
                mechanic: "",
                expected: shiftDate(dateVal, 1)
            };

            const bookings = readJSON(STORAGE_KEYS.BOOKINGS, DEFAULT_BOOKINGS);
            bookings.unshift(newBooking);
            writeJSON(STORAGE_KEYS.BOOKINGS, bookings);

            document.getElementById("confirmed-booking-id").textContent = bookingId;
            document.getElementById("confirmed-booking-summary").textContent =
                summary.serviceLabel + " for " + vehicleModel + " (" + regNumber + ") on " + dateVal + " at " + slotInput.value +
                " · Est. ₹" + summary.total.toLocaleString("en-IN");

            confirmationBox.classList.add("visible");
            confirmationBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
    }

    /* 7. USER DASHBOARD */
    function initDashboardPage() {
        const bookingsEl = document.getElementById("dashboard-bookings");
        const vehiclesEl = document.getElementById("dashboard-vehicles");
        if (!bookingsEl || !vehiclesEl) return;

        const session = getSession();
        if (!session) return;

        const currentUser = session;
        const welcomeEl = document.getElementById("dash-welcome");
        const subtitleEl = document.getElementById("dash-subtitle");

        if (welcomeEl) {
            welcomeEl.textContent = currentUser
                ? "Welcome back, " + currentUser.name
                : "Welcome, Alex Rider (Demo View)";
        }
        if (subtitleEl) {
            subtitleEl.textContent = currentUser
                ? "Signed in as " + currentUser.email + " · Manage your bookings and garage below."
                : "Viewing interactive demo garage. Login or Sign Up anytime to personalize your profile.";
        }

        function renderDashboard() {
            const bookings = readJSON(STORAGE_KEYS.BOOKINGS, DEFAULT_BOOKINGS).filter(function (b) {
                return String(b.email || "").toLowerCase() === session.email.toLowerCase();
            });
            const vehicles = readJSON(STORAGE_KEYS.VEHICLES, DEFAULT_VEHICLES);

            const activeCount = bookings.filter(function (b) { return !b.cancelled && b.stageIndex < 4; }).length;
            const completedCount = bookings.filter(function (b) { return !b.cancelled && b.stageIndex >= 4; }).length;
            const totalSpent = bookings
                .filter(function (b) { return !b.cancelled; })
                .reduce(function (sum, b) { return sum + Number(b.total || 0); }, 0);

            document.getElementById("stat-active").textContent = String(activeCount);
            document.getElementById("stat-vehicles").textContent = String(vehicles.length);
            document.getElementById("stat-completed").textContent = String(completedCount);
            document.getElementById("stat-total-spent").textContent = "₹" + totalSpent.toLocaleString("en-IN");

            if (bookings.length === 0) {
                bookingsEl.innerHTML =
                    '<div class="empty-state">' +
                        'No service bookings yet. <a href="./booking.html" style="color: var(--cyan); font-weight: 700;">Book your first service →</a>' +
                    '</div>';
            } else {
                bookingsEl.innerHTML = bookings.map(function (b) {
                    const statusClass = b.cancelled
                        ? "status-cancelled"
                        : ["status-booked", "status-inspection", "status-progress", "status-ready", "status-completed"][b.stageIndex] || "status-booked";
                    const statusText = b.cancelled ? "Cancelled" : BOOKING_STAGES[b.stageIndex];
                    const addonsText = b.addons && b.addons.length ? b.addons.join(", ") : "None";

                    const stepsHtml = BOOKING_STAGES.map(function (stage, idx) {
                        const done = !b.cancelled && idx <= b.stageIndex;
                        return '<div class="progress-step ' + (done ? "done" : "") + '">' + stage + '</div>';
                    }).join("");

                    const actionButtons = b.cancelled
                        ? '<button type="button" class="btn-sm danger" data-action="delete" data-id="' + escapeHTML(b.id) + '">Remove</button>'
                        : (b.stageIndex < 4
                            ? '<button type="button" class="btn-sm danger" data-action="cancel" data-id="' + escapeHTML(b.id) + '">Cancel Booking</button>'
                            : '<span class="duration-tag">Completed</span>');

                    return (
                        '<article class="booking-item">' +
                            '<div class="booking-top">' +
                                '<span class="booking-id">' + escapeHTML(b.id) + '</span>' +
                                '<span class="status-badge ' + statusClass + '">' + escapeHTML(statusText) + '</span>' +
                            '</div>' +
                            '<h3 style="font-size: 18px; margin-bottom: 8px;">' + escapeHTML(b.serviceName) + '</h3>' +
                            '<div class="booking-meta">' +
                                '<strong>Vehicle:</strong> ' + escapeHTML(b.vehicleModel) + ' (' + escapeHTML(b.regNumber) + ')<br>' +
                                '<strong>Schedule:</strong> ' + escapeHTML(b.date) + ' · ' + escapeHTML(b.slot) + ' (' + escapeHTML(b.mode) + ')<br>' +
                                '<strong>Add-Ons:</strong> ' + escapeHTML(addonsText) + ' · <strong>Total:</strong> ₹' + Number(b.total).toLocaleString("en-IN") +
                                (b.expected ? '<br><strong>Expected completion:</strong> ' + escapeHTML(b.expected) : '') +
                                (b.mechanic ? '<br><strong>Mechanic:</strong> ' + escapeHTML(b.mechanic) : '') +
                            '</div>' +
                            '<div class="progress-track">' + stepsHtml + '</div>' +
                            '<div class="booking-actions">' + actionButtons + '</div>' +
                        '</article>'
                    );
                }).join("");
            }

            if (vehicles.length === 0) {
                vehiclesEl.innerHTML = '<div class="empty-state">No vehicles saved yet. Add one below.</div>';
            } else {
                vehiclesEl.innerHTML = vehicles.map(function (v) {
                    const bookUrl = "./booking.html?vehicle=" + encodeURIComponent(v.model) + "&reg=" + encodeURIComponent(v.reg);
                    return (
                        '<div class="vehicle-item">' +
                            '<div>' +
                                '<h4>' + escapeHTML(v.model) + '</h4>' +
                                '<p>' + escapeHTML(v.type) + ' · ' + escapeHTML(v.reg) + '</p>' +
                            '</div>' +
                            '<div style="display: flex; gap: 8px; flex-wrap: wrap;">' +
                                '<a href="' + bookUrl + '" class="btn-sm">Book</a>' +
                                '<button type="button" class="btn-sm danger" data-veh-remove="' + escapeHTML(v.id) + '">✕</button>' +
                            '</div>' +
                        '</div>'
                    );
                }).join("");
            }
        }

        bookingsEl.addEventListener("click", function (event) {
            const btn = event.target.closest("button[data-action]");
            if (!btn) return;

            const action = btn.getAttribute("data-action");
            const id = btn.getAttribute("data-id");
            let bookings = readJSON(STORAGE_KEYS.BOOKINGS, DEFAULT_BOOKINGS);

            if (action === "advance") {
                bookings = bookings.map(function (b) {
                    if (b.id === id && b.stageIndex < 3) b.stageIndex += 1;
                    return b;
                });
            } else if (action === "cancel") {
                bookings = bookings.map(function (b) {
                    if (b.id === id) b.cancelled = true;
                    return b;
                });
            } else if (action === "delete") {
                bookings = bookings.filter(function (b) { return b.id !== id; });
            }

            writeJSON(STORAGE_KEYS.BOOKINGS, bookings);
            renderDashboard();
        });

        vehiclesEl.addEventListener("click", function (event) {
            const btn = event.target.closest("button[data-veh-remove]");
            if (!btn) return;
            const id = btn.getAttribute("data-veh-remove");
            const vehicles = readJSON(STORAGE_KEYS.VEHICLES, DEFAULT_VEHICLES).filter(function (v) {
                return v.id !== id;
            });
            writeJSON(STORAGE_KEYS.VEHICLES, vehicles);
            renderDashboard();
        });

        const addVehicleForm = document.getElementById("add-vehicle-form");
        if (addVehicleForm) {
            addVehicleForm.addEventListener("submit", function (event) {
                event.preventDefault();
                const type = document.getElementById("veh-type").value;
                const model = document.getElementById("veh-model").value.trim();
                const reg = document.getElementById("veh-reg").value.trim().toUpperCase();
                const msgEl = document.getElementById("veh-message");

                if (!model || !reg) {
                    showMessage(msgEl, "Please enter both vehicle model and registration number.", "error");
                    return;
                }

                const vehicles = readJSON(STORAGE_KEYS.VEHICLES, DEFAULT_VEHICLES);
                vehicles.unshift({
                    id: "veh-" + Date.now(),
                    type: type,
                    model: model,
                    reg: reg
                });
                writeJSON(STORAGE_KEYS.VEHICLES, vehicles);
                addVehicleForm.reset();
                showMessage(msgEl, "Vehicle added to your garage!", "success");
                renderDashboard();
            });
        }

        const resetDemoBtn = document.getElementById("reset-demo-btn");
        if (resetDemoBtn) {
            resetDemoBtn.addEventListener("click", function () {
                const keep = readJSON(STORAGE_KEYS.USERS, []).find(function (user) {
                    return user.email.toLowerCase() === session.email.toLowerCase();
                });
                const users = DEFAULT_USERS.slice();
                if (keep && !users.some(function (user) { return user.email.toLowerCase() === keep.email.toLowerCase(); })) {
                    users.push(keep);
                }
                writeJSON(STORAGE_KEYS.USERS, users);
                writeJSON(STORAGE_KEYS.VEHICLES, DEFAULT_VEHICLES);
                writeJSON(STORAGE_KEYS.BOOKINGS, DEFAULT_BOOKINGS);
                ["autocare_orders", "autocare_installations", "autocare_feedback", "autocare_carts", "autocare_part_overrides", "autocare_custom_parts"].forEach(function (key) {
                    localStorage.removeItem(key);
                });
                window.location.reload();
            });
        }

        renderDashboard();
    }

    document.addEventListener("DOMContentLoaded", function () {
        ensureSeedData();
        initNavigation();
        initPasswordToggles();
        initAuthForms();
        initSubscribeForm();
        initServicesPage();
        initBookingPage();
        initDashboardPage();
    });

    window.AutoCare = Object.assign(window.AutoCare || {}, {
        STORAGE_KEYS: STORAGE_KEYS,
        STATUSES: BOOKING_STAGES,
        readJSON: readJSON,
        writeJSON: writeJSON,
        showMessage: showMessage,
        clearMessage: clearMessage,
        escapeHTML: escapeHTML,
        isValidEmail: isValidEmail,
        isValidPhone: isValidPhone,
        getSession: getSession,
        setSession: setSession,
        clearSession: clearSession,
        shiftDate: shiftDate
    });
})();