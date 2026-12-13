/* AutoCare workshop features: catalogue, cart, bookings, tracking, feedback, admin. */
(function () {
    if (!window.AutoCare) return;

    const AC = window.AutoCare;
    const PROTECTED = [
        "dashboard.html",
        "booking.html",
        "parts.html",
        "cart.html",
        "install.html",
        "orders.html",
        "service-status.html",
        "my-bookings.html",
        "feedback.html",
        "admin.html"
    ];
    const KEYS = {
        ORDERS: "autocare_orders",
        INSTALLS: "autocare_installations",
        FEEDBACK: "autocare_feedback",
        CARTS: "autocare_carts",
        OVERRIDES: "autocare_part_overrides",
        CUSTOM: "autocare_custom_parts",
        BIKE: "autocare_selected_bike"
    };
    const LABOUR_FEE = 499;

    function pageName() {
        const file = (window.location.pathname.split("/").pop() || "index.html").toLowerCase();
        return file || "index.html";
    }

    function rupee(value) {
        return "₹" + Number(value || 0).toLocaleString("en-IN");
    }

    function todayISO() {
        const date = new Date();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return date.getFullYear() + "-" + month + "-" + day;
    }

    function makeId(prefix) {
        return prefix + "-" + String(1000 + Math.floor(Math.random() * 9000));
    }

    function session() {
        if (typeof AC.getSession === "function") {
            const s = AC.getSession();
            if (s) return s;
        }
        if (typeof AC.getUser === "function") {
            const u = AC.getUser();
            if (u) {
                return {
                    name: u.fullName || u.name || u.email || "Rider",
                    email: u.email || "",
                    phone: u.phone || "",
                    role: u.role || "customer"
                };
            }
        }
        return null;
    }

    function catalog() {
        if (!window.AutoCareData) return [];
        const overrides = AC.readJSON(KEYS.OVERRIDES, {});
        const custom = AC.readJSON(KEYS.CUSTOM, []);
        const merged = window.AutoCareData.getProducts().map(function (part) {
            const extra = overrides[part.id];
            return extra ? Object.assign({}, part, extra) : part;
        }).filter(function (part) {
            return !part.hidden;
        });
        return merged.concat(custom);
    }

    function partsForBike(brand, model, year) {
        const yearNum = Number(year);
        return catalog().filter(function (part) {
            return part.brand === brand &&
                part.models.indexOf(model) !== -1 &&
                yearNum >= Number(part.yearFrom) &&
                yearNum <= Number(part.yearTo);
        });
    }

    function findPart(id) {
        return catalog().find(function (part) { return part.id === id; }) || null;
    }

    function cartItems() {
        const user = session();
        if (!user || !user.email) return [];
        const all = AC.readJSON(KEYS.CARTS, {});
        return all[user.email.toLowerCase()] || [];
    }

    function saveCart(items) {
        const user = session();
        if (!user || !user.email) return;
        const all = AC.readJSON(KEYS.CARTS, {});
        all[user.email.toLowerCase()] = items;
        AC.writeJSON(KEYS.CARTS, all);
        updateCartBadge();
    }

    function updateCartBadge() {
        const count = cartItems().reduce(function (sum, item) { return sum + Number(item.qty || 0); }, 0);
        document.querySelectorAll("[data-cart-count]").forEach(function (el) {
            el.textContent = String(count);
        });
    }

    function compatibleText(part) {
        const names = part.models.map(function (model) { return part.brand + " " + model; });
        if (names.length <= 3) return names.join(", ");
        return names.slice(0, 3).join(", ") + " +" + (names.length - 3) + " more";
    }

    function seedCommerce() {
        if (!localStorage.getItem(KEYS.ORDERS)) {
            AC.writeJSON(KEYS.ORDERS, [
                {
                    id: "AC-O-2401",
                    email: "demo@autocare.com",
                    name: "Alex Rider",
                    phone: "9876543210",
                    bike: "Royal Enfield Bullet 350",
                    year: "2022",
                    items: [{ name: "Bullet 350 Front Disc Brake Pads", qty: 1, price: 710 }],
                    total: 710,
                    statusIndex: 1,
                    date: AC.shiftDate(todayISO(), -2),
                    expected: AC.shiftDate(todayISO(), 2),
                    cancelled: false
                },
                {
                    id: "AC-O-2388",
                    email: "demo@autocare.com",
                    name: "Alex Rider",
                    phone: "9876543210",
                    bike: "KTM RC 390",
                    year: "2023",
                    items: [{ name: "RC 390 Chain Sprocket Kit", qty: 1, price: 2290 }],
                    total: 2290,
                    statusIndex: 2,
                    date: AC.shiftDate(todayISO(), -5),
                    expected: AC.shiftDate(todayISO(), 1),
                    cancelled: false
                }
            ]);
        }
        if (!localStorage.getItem(KEYS.INSTALLS)) {
            AC.writeJSON(KEYS.INSTALLS, [
                {
                    id: "AC-I-3310",
                    email: "demo@autocare.com",
                    name: "Alex Rider",
                    phone: "9876543210",
                    bike: "KTM Duke 390",
                    year: "2023",
                    parts: [{ name: "Duke 390 Front Disc Brake Pads", price: 730 }],
                    date: AC.shiftDate(todayISO(), 1),
                    time: "11:30 AM",
                    total: 1229,
                    statusIndex: 0,
                    mechanic: "",
                    expected: AC.shiftDate(todayISO(), 2),
                    notes: "Customer will bring the bike at the slot."
                },
                {
                    id: "AC-I-3184",
                    email: "demo@autocare.com",
                    name: "Alex Rider",
                    phone: "9876543210",
                    bike: "Royal Enfield Classic 350",
                    year: "2021",
                    parts: [{ name: "Classic 350 Chain Sprocket Kit", price: 2250 }],
                    date: AC.shiftDate(todayISO(), -1),
                    time: "02:30 PM",
                    total: 2749,
                    statusIndex: 3,
                    mechanic: "Arjun Mehta",
                    expected: todayISO(),
                    notes: ""
                }
            ]);
        }
        if (!localStorage.getItem(KEYS.FEEDBACK)) {
            AC.writeJSON(KEYS.FEEDBACK, [
                {
                    id: "FB-1001",
                    email: "demo@autocare.com",
                    name: "Alex Rider",
                    rating: 5,
                    topic: "Workshop Service",
                    comment: "The full service on my Bullet was explained clearly and finished on time.",
                    date: AC.shiftDate(todayISO(), -4)
                }
            ]);
        }
    }

    function guardPage() {
        const page = pageName();
        if (page === "index.html" || page === "log.html") return true;
        const user = session();
        if (PROTECTED.indexOf(page) !== -1 && !user) {
            const next = page + window.location.search;
            window.location.replace("./login.html?next=" + encodeURIComponent(next.replace(/^\//, "")));
            return false;
        }
        if (page === "admin.html" && user && user.role !== "admin") {
            window.location.replace("./dashboard.html");
            return false;
        }
        if ((page === "login.html" || page === "signup.html") && user) {
            window.location.replace(user.role === "admin" ? "./admin.html" : "./dashboard.html");
            return false;
        }
        return true;
    }

    function bindLogout() {
        document.addEventListener("click", function (event) {
            const button = event.target.closest(".js-logout");
            if (!button) return;
            event.preventDefault();
            if (typeof AC.logout === "function") {
                AC.logout();
            } else {
                AC.clearSession();
                window.location.href = "./index.html";
            }
        });
    }

    function updateNav() {
        const user = session();
        document.querySelectorAll(".js-admin-only").forEach(function (el) {
            if (user && user.role === "admin") el.classList.remove("is-hidden");
        });

        document.querySelectorAll("a[href]").forEach(function (link) {
            const href = link.getAttribute("href");
            if (!href || href.charAt(0) === "#" || href.indexOf("http") === 0 || href.indexOf("mailto:") === 0) return;
            const clean = href.replace(/^\.\//, "");
            const file = clean.split("?")[0].toLowerCase();
            if (user && (file === "login.html" || file === "signup.html" || file === "log.html")) {
                link.setAttribute("href", user.role === "admin" ? "./admin.html" : "./dashboard.html");
                return;
            }
            if (!user && PROTECTED.indexOf(file) !== -1) {
                link.setAttribute("href", "./login.html?next=" + encodeURIComponent(clean));
            }
        });

        if (!user) {
            if (typeof AC.renderAuthControls === "function") {
                AC.renderAuthControls();
            }
            return;
        }

        const slot = document.getElementById("nav-auth");
        if (!slot) return;
        const displayName = user.name || user.email || "Rider";
        const initial = AC.escapeHTML(displayName.trim().charAt(0).toUpperCase() || "R");
        const first = AC.escapeHTML(displayName.split(" ")[0]);
        const adminLink = user.role === "admin" ? '<a href="./admin.html" class="login-btn">Admin</a>' : "";
        slot.innerHTML =
            '<a href="./dashboard.html" class="user-pill"><span class="user-avatar">' + initial + "</span> " + first + "</a>" +
            '<a href="./cart.html" class="login-btn">Cart <span data-cart-count>0</span></a>' +
            adminLink +
            '<button type="button" class="logout-btn js-logout">Logout</button>';
        updateCartBadge();
    }

    function bindBikeSelect(brandId, modelId, yearId) {
        const brandEl = document.getElementById(brandId);
        const modelEl = document.getElementById(modelId);
        if (!brandEl || !modelEl || !window.AutoCareData) return null;
        const yearEl = yearId ? document.getElementById(yearId) : null;
        const brandNames = Object.keys(window.AutoCareData.brands);

        brandEl.innerHTML = '<option value="">Select brand</option>' + brandNames.map(function (brand) {
            return '<option value="' + AC.escapeHTML(brand) + '">' + AC.escapeHTML(brand) + "</option>";
        }).join("");

        if (yearEl) {
            yearEl.innerHTML = '<option value="">Select year</option>' + window.AutoCareData.years.map(function (year) {
                return '<option value="' + year + '">' + year + "</option>";
            }).join("");
        }

        function fillModels() {
            const models = window.AutoCareData.brands[brandEl.value] || [];
            modelEl.innerHTML = '<option value="">Select model</option>' + models.map(function (model) {
                return '<option value="' + AC.escapeHTML(model) + '">' + AC.escapeHTML(model) + "</option>";
            }).join("");
        }

        brandEl.addEventListener("change", fillModels);
        fillModels();

        return {
            get: function () {
                return {
                    brand: brandEl.value,
                    model: modelEl.value,
                    year: yearEl ? yearEl.value : ""
                };
            },
            set: function (bike) {
                if (!bike) return;
                brandEl.value = bike.brand || "";
                fillModels();
                modelEl.value = bike.model || "";
                if (yearEl && bike.year) yearEl.value = String(bike.year);
            }
        };
    }

    function statusMarkup(index, cancelled) {
        const labels = AC.STATUSES;
        const steps = labels.map(function (label, step) {
            const done = !cancelled && step <= index;
            return '<div class="progress-step ' + (done ? "done" : "") + '">' + AC.escapeHTML(label) + "</div>";
        }).join("");
        const label = cancelled ? "Cancelled" : (labels[index] || labels[0]);
        const css = cancelled ? "status-cancelled" : ["status-booked", "status-inspection", "status-progress", "status-ready", "status-completed"][index] || "status-booked";
        return {
            label: label,
            css: css,
            steps: '<div class="progress-track">' + steps + "</div>"
        };
    }

    function initPartsPage() {
        const grid = document.getElementById("parts-grid");
        if (!grid) return;

        const picker = bindBikeSelect("part-brand", "part-model", "part-year");
        const messageEl = document.getElementById("parts-message");
        const catalogWrap = document.getElementById("catalog-section");
        const filtersEl = document.getElementById("part-filters");
        const searchEl = document.getElementById("part-search");
        const sortEl = document.getElementById("part-sort");
        const countEl = document.getElementById("part-count");
        const modal = document.getElementById("part-modal");
        let category = "all";
        let modalId = "";

        filtersEl.innerHTML = '<button type="button" class="filter-tab active" data-category="all">All</button>' +
            window.AutoCareData.categories.map(function (name) {
                return '<button type="button" class="filter-tab" data-category="' + AC.escapeHTML(name) + '">' + AC.escapeHTML(name) + "</button>";
            }).join("");

        function currentList() {
            const bike = picker.get();
            if (!bike.brand || !bike.model || !bike.year) return [];
            let list = partsForBike(bike.brand, bike.model, bike.year);
            const query = searchEl.value.trim().toLowerCase();
            if (category !== "all") {
                list = list.filter(function (part) { return part.category === category; });
            }
            if (query) {
                list = list.filter(function (part) {
                    return (part.name + " " + part.description + " " + part.category).toLowerCase().indexOf(query) !== -1;
                });
            }
            if (sortEl.value === "low") list = list.slice().sort(function (a, b) { return a.price - b.price; });
            if (sortEl.value === "high") list = list.slice().sort(function (a, b) { return b.price - a.price; });
            return list;
        }

        function render() {
            const bike = picker.get();
            if (!bike.brand || !bike.model || !bike.year) {
                catalogWrap.classList.add("is-hidden");
                return;
            }
            catalogWrap.classList.remove("is-hidden");
            const list = currentList();
            countEl.textContent = list.length + " compatible parts for " + bike.brand + " " + bike.model + " · " + bike.year;
            if (!list.length) {
                grid.innerHTML = '<div class="empty-state">No parts match this search or filter. Try another category.</div>';
                return;
            }
            grid.innerHTML = list.map(function (part) {
                const inStock = part.stock > 0;
                return '<article class="catalog-card">' +
                    '<div class="catalog-card-img"><img src="' + AC.escapeHTML(part.image) + '" alt="' + AC.escapeHTML(part.name) + '">' +
                    '<span class="category-badge">' + AC.escapeHTML(part.category) + "</span></div>" +
                    '<div class="catalog-card-body">' +
                    "<h3>" + AC.escapeHTML(part.name) + "</h3>" +
                    "<p>" + AC.escapeHTML(part.description) + "</p>" +
                    '<p class="compat-line"><strong>Fits:</strong> ' + AC.escapeHTML(compatibleText(part)) + " · " + part.yearFrom + "–" + part.yearTo + "</p>" +
                    '<p class="' + (inStock ? "stock-ok" : "stock-out") + '">' + (inStock ? "In stock · " + part.stock + " available" : "Out of stock") + "</p>" +
                    '<div class="catalog-meta"><span class="price-tag">' + rupee(part.price) + '</span></div>' +
                    '<div class="product-actions">' +
                    '<button type="button" class="btn-primary" data-add="' + AC.escapeHTML(part.id) + '"' + (inStock ? "" : " disabled") + ">Add to Cart</button>" +
                    '<button type="button" class="btn-outline" data-view="' + AC.escapeHTML(part.id) + '">View Details</button>' +
                    "</div></div></article>";
            }).join("");
        }

        function showIfReady() {
            const bike = picker.get();
            if (!bike.brand || !bike.model || !bike.year) {
                AC.showMessage(messageEl, "Select the motorcycle brand, model, and manufacturing year.", "error");
                catalogWrap.classList.add("is-hidden");
                return;
            }
            AC.clearMessage(messageEl);
            AC.writeJSON(KEYS.BIKE, bike);
            render();
        }

        document.getElementById("show-parts-btn").addEventListener("click", showIfReady);
        ["part-brand", "part-model", "part-year"].forEach(function (id) {
            document.getElementById(id).addEventListener("change", function () {
                const bike = picker.get();
                if (bike.brand && bike.model && bike.year) showIfReady();
            });
        });
        filtersEl.addEventListener("click", function (event) {
            const button = event.target.closest("[data-category]");
            if (!button) return;
            category = button.getAttribute("data-category");
            filtersEl.querySelectorAll(".filter-tab").forEach(function (tab) { tab.classList.remove("active"); });
            button.classList.add("active");
            render();
        });
        searchEl.addEventListener("input", render);
        sortEl.addEventListener("change", render);

        function addToCart(id) {
            const part = findPart(id);
            if (!part) return;
            if (part.stock < 1) {
                AC.showMessage(messageEl, "This part is out of stock.", "error");
                return;
            }
            const items = cartItems();
            const existing = items.find(function (item) { return item.id === part.id; });
            if (existing) {
                if (existing.qty + 1 > part.stock) {
                    AC.showMessage(messageEl, "Only " + part.stock + " units are available.", "error");
                    return;
                }
                existing.qty += 1;
            } else {
                const bike = picker.get();
                items.push({
                    id: part.id,
                    name: part.name,
                    price: part.price,
                    qty: 1,
                    image: part.image,
                    bike: bike.brand + " " + bike.model,
                    year: bike.year
                });
            }
            saveCart(items);
            AC.showMessage(messageEl, part.name + " added to cart.", "success");
        }

        grid.addEventListener("click", function (event) {
            const add = event.target.closest("[data-add]");
            const view = event.target.closest("[data-view]");
            if (add) addToCart(add.getAttribute("data-add"));
            if (view) openModal(view.getAttribute("data-view"));
        });

        function openModal(id) {
            const part = findPart(id);
            if (!part) return;
            modalId = id;
            document.getElementById("modal-image").src = part.image;
            document.getElementById("modal-image").alt = part.name;
            document.getElementById("modal-title").textContent = part.name;
            document.getElementById("modal-price").textContent = rupee(part.price);
            document.getElementById("modal-stock").textContent = part.stock > 0 ? "In stock · " + part.stock + " available" : "Out of stock";
            document.getElementById("modal-stock").className = part.stock > 0 ? "stock-ok" : "stock-out";
            document.getElementById("modal-compat").textContent = "Compatible models: " + compatibleText(part) + ". Fits " + part.yearFrom + "–" + part.yearTo + ".";
            document.getElementById("modal-desc").textContent = part.description;
            document.getElementById("modal-add").disabled = part.stock < 1;
            modal.classList.add("open");
            modal.setAttribute("aria-hidden", "false");
        }

        function closeModal() {
            modal.classList.remove("open");
            modal.setAttribute("aria-hidden", "true");
        }

        document.getElementById("modal-close").addEventListener("click", closeModal);
        document.getElementById("modal-add").addEventListener("click", function () {
            addToCart(modalId);
            closeModal();
        });
        modal.addEventListener("click", function (event) {
            if (event.target === modal) closeModal();
        });
        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape") closeModal();
        });

        const saved = AC.readJSON(KEYS.BIKE, null);
        if (saved) {
            picker.set(saved);
            if (saved.brand && saved.model && saved.year) showIfReady();
        }
    }

    function initCartPage() {
        const listEl = document.getElementById("cart-list");
        if (!listEl) return;
        const totalEl = document.getElementById("cart-total");
        const messageEl = document.getElementById("cart-message");
        const confirmEl = document.getElementById("cart-confirmation");

        function render() {
            const items = cartItems();
            if (!items.length) {
                listEl.innerHTML = '<div class="empty-state">Your cart is empty. <a href="./parts.html">Browse spare parts</a></div>';
                totalEl.textContent = rupee(0);
                return;
            }
            listEl.innerHTML = items.map(function (item) {
                const part = findPart(item.id);
                const stockNote = part ? "Stock " + part.stock : "Saved item";
                return '<article class="cart-item">' +
                    '<img src="' + AC.escapeHTML(item.image || "spare.webp") + '" alt="' + AC.escapeHTML(item.name) + '">' +
                    "<div><h3>" + AC.escapeHTML(item.name) + "</h3>" +
                    '<p class="compat-line">' + AC.escapeHTML(item.bike || "") + (item.year ? " · " + AC.escapeHTML(item.year) : "") + " · " + stockNote + "</p>" +
                    '<p class="price-tag">' + rupee(item.price) + "</p></div>" +
                    '<div class="cart-side"><div class="qty-control">' +
                    '<button type="button" data-qty="-1" data-id="' + AC.escapeHTML(item.id) + '" aria-label="Decrease quantity">−</button>' +
                    "<span>" + item.qty + "</span>" +
                    '<button type="button" data-qty="1" data-id="' + AC.escapeHTML(item.id) + '" aria-label="Increase quantity">+</button>' +
                    "</div>" +
                    "<strong>" + rupee(item.price * item.qty) + "</strong>" +
                    '<button type="button" class="btn-sm danger" data-remove="' + AC.escapeHTML(item.id) + '">Remove</button></div></article>';
            }).join("");
            const total = items.reduce(function (sum, item) { return sum + item.price * item.qty; }, 0);
            totalEl.textContent = rupee(total);
        }

        listEl.addEventListener("click", function (event) {
            const qtyBtn = event.target.closest("[data-qty]");
            const removeBtn = event.target.closest("[data-remove]");
            let items = cartItems();
            if (qtyBtn) {
                const id = qtyBtn.getAttribute("data-id");
                const delta = Number(qtyBtn.getAttribute("data-qty"));
                const part = findPart(id);
                items = items.map(function (item) {
                    if (item.id !== id) return item;
                    const nextQty = item.qty + delta;
                    if (nextQty < 1) return item;
                    if (part && nextQty > part.stock) {
                        AC.showMessage(messageEl, "Only " + part.stock + " units are available.", "error");
                        return item;
                    }
                    item.qty = nextQty;
                    return item;
                });
                saveCart(items);
                render();
            }
            if (removeBtn) {
                const id = removeBtn.getAttribute("data-remove");
                saveCart(items.filter(function (item) { return item.id !== id; }));
                AC.showMessage(messageEl, "Item removed from cart.", "success");
                render();
            }
        });

        document.getElementById("place-order").addEventListener("click", function () {
            const user = session();
            const items = cartItems();
            if (!items.length) {
                AC.showMessage(messageEl, "Add at least one spare part before placing an order.", "error");
                return;
            }
            const total = items.reduce(function (sum, item) { return sum + item.price * item.qty; }, 0);
            const order = {
                id: makeId("AC-O"),
                email: user.email,
                name: user.name,
                phone: user.phone,
                bike: items[0].bike || "",
                year: items[0].year || "",
                items: items.map(function (item) { return { name: item.name, qty: item.qty, price: item.price }; }),
                total: total,
                statusIndex: 0,
                date: todayISO(),
                expected: AC.shiftDate(todayISO(), 3),
                cancelled: false
            };
            const orders = AC.readJSON(KEYS.ORDERS, []);
            orders.unshift(order);
            AC.writeJSON(KEYS.ORDERS, orders);
            saveCart([]);
            render();
            document.getElementById("confirmed-order-id").textContent = order.id;
            document.getElementById("confirmed-order-summary").textContent =
                items.length + " item(s) · " + rupee(total) + " · Status: Order Placed · Expected " + order.expected +
                ". Pay at the workshop. This demo does not take payment.";
            confirmEl.classList.add("visible");
            AC.showMessage(messageEl, "Order placed. Track it from Track Orders.", "success");
        });

        render();
    }

    function initInstallPage() {
        const form = document.getElementById("install-form");
        if (!form) return;
        const picker = bindBikeSelect("install-brand", "install-model", "install-year");
        const partsBox = document.getElementById("install-parts");
        const messageEl = document.getElementById("install-message");
        const user = session();
        const dateInput = document.getElementById("install-date");
        dateInput.min = todayISO();
        dateInput.value = AC.shiftDate(todayISO(), 1);
        document.getElementById("install-name").value = user.name || "";
        document.getElementById("install-phone").value = user.phone || "";
        document.getElementById("install-email").value = user.email || "";
        document.getElementById("install-email").readOnly = true;

        let selectedTime = "09:00 AM";

        function renderParts() {
            const bike = picker.get();
            if (!bike.brand || !bike.model || !bike.year) {
                partsBox.innerHTML = '<p class="compat-line">Select your motorcycle to see compatible spare parts.</p>';
                updateTotal();
                return;
            }
            const parts = partsForBike(bike.brand, bike.model, bike.year);
            const cartIds = cartItems().map(function (item) { return item.id; });
            partsBox.innerHTML = parts.map(function (part) {
                const checked = cartIds.indexOf(part.id) !== -1 ? " checked" : "";
                return '<label class="check-row"><span><input type="checkbox" data-part="' + AC.escapeHTML(part.id) + '"' + checked + (part.stock < 1 ? " disabled" : "") + "> " +
                    AC.escapeHTML(part.name) + (part.stock < 1 ? " (Out of stock)" : "") + "</span><strong>" + rupee(part.price) + "</strong></label>";
            }).join("");
            updateTotal();
        }

        function selectedParts() {
            return Array.prototype.slice.call(partsBox.querySelectorAll("input[data-part]:checked")).map(function (input) {
                return findPart(input.getAttribute("data-part"));
            }).filter(Boolean);
        }

        function updateTotal() {
            const parts = selectedParts();
            const partsTotal = parts.reduce(function (sum, part) { return sum + Number(part.price); }, 0);
            document.getElementById("install-labour").textContent = rupee(LABOUR_FEE);
            document.getElementById("install-parts-total").textContent = rupee(partsTotal);
            document.getElementById("install-total").textContent = rupee(partsTotal + LABOUR_FEE);
        }

        ["install-brand", "install-model", "install-year"].forEach(function (id) {
            document.getElementById(id).addEventListener("change", function () {
                const bike = picker.get();
                if (bike.brand && bike.model && bike.year) AC.writeJSON(KEYS.BIKE, bike);
                renderParts();
            });
        });
        partsBox.addEventListener("change", updateTotal);
        document.getElementById("use-cart-parts").addEventListener("click", renderParts);

        document.getElementById("install-slots").addEventListener("click", function (event) {
            const pill = event.target.closest("[data-slot]");
            if (!pill) return;
            selectedTime = pill.getAttribute("data-slot");
            document.querySelectorAll("#install-slots .slot-pill").forEach(function (el) { el.classList.remove("active"); });
            pill.classList.add("active");
        });

        const saved = AC.readJSON(KEYS.BIKE, null);
        if (saved) {
            picker.set(saved);
            renderParts();
        } else {
            renderParts();
        }

        form.addEventListener("submit", function (event) {
            event.preventDefault();
            const bike = picker.get();
            const name = document.getElementById("install-name").value.trim();
            const phone = document.getElementById("install-phone").value.trim();
            const email = user.email;
            const date = dateInput.value;
            const notes = document.getElementById("install-notes").value.trim();
            const parts = selectedParts();

            if (!bike.brand || !bike.model || !bike.year) {
                AC.showMessage(messageEl, "Select your motorcycle brand, model, and year.", "error");
                return;
            }
            if (!parts.length) {
                AC.showMessage(messageEl, "Select at least one compatible spare part.", "error");
                return;
            }
            if (!name || !AC.isValidPhone(phone) || !date) {
                AC.showMessage(messageEl, "Enter a valid contact number and installation date.", "error");
                return;
            }
            if (date < todayISO()) {
                AC.showMessage(messageEl, "Choose today or a future installation date.", "error");
                return;
            }

            const partsTotal = parts.reduce(function (sum, part) { return sum + Number(part.price); }, 0);
            const booking = {
                id: makeId("AC-I"),
                email: email,
                name: name,
                phone: phone,
                bike: bike.brand + " " + bike.model,
                year: bike.year,
                parts: parts.map(function (part) { return { name: part.name, price: part.price }; }),
                date: date,
                time: selectedTime,
                total: partsTotal + LABOUR_FEE,
                statusIndex: 0,
                mechanic: "",
                expected: AC.shiftDate(date, 1),
                notes: notes
            };
            const all = AC.readJSON(KEYS.INSTALLS, []);
            all.unshift(booking);
            AC.writeJSON(KEYS.INSTALLS, all);
            AC.writeJSON(KEYS.BIKE, bike);
            document.getElementById("install-confirmed-id").textContent = booking.id;
            document.getElementById("install-confirmed-summary").textContent =
                booking.bike + " (" + booking.year + ") · " + parts.length + " part(s) · " + date + " at " + selectedTime +
                " · " + rupee(booking.total) + " · Status: Order Placed. A mechanic can be assigned from the admin desk.";
            document.getElementById("install-confirmation").classList.add("visible");
            AC.clearMessage(messageEl);
            document.getElementById("install-confirmation").scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
    }

    function own(list) {
        const user = session();
        if (!user || !user.email) return [];
        if (user.role === "admin" && document.body.dataset.scope === "admin") return list;
        return list.filter(function (item) {
            return String(item.email || "").toLowerCase() === user.email.toLowerCase();
        });
    }

    function renderTrackList(element, records, emptyHtml) {
        if (!records.length) {
            element.innerHTML = emptyHtml;
            return;
        }
        element.innerHTML = records.map(function (record) {
            const status = statusMarkup(Number(record.statusIndex || 0), !!record.cancelled);
            return '<article class="booking-item">' +
                '<div class="booking-top"><span class="booking-id">' + AC.escapeHTML(record.id) + '</span>' +
                '<span class="status-badge ' + status.css + '">' + AC.escapeHTML(status.label) + "</span></div>" +
                "<h3>" + AC.escapeHTML(record.title) + "</h3>" +
                '<div class="booking-meta">' + record.detail + "</div>" +
                status.steps +
                "</article>";
        }).join("");
    }

    function orderRecords() {
        return own(AC.readJSON(KEYS.ORDERS, [])).map(function (order) {
            const items = (order.items || []).map(function (item) {
                return AC.escapeHTML(item.name) + " × " + item.qty;
            }).join(", ");
            return {
                id: order.id,
                title: items || "Spare parts order",
                statusIndex: order.statusIndex,
                cancelled: order.cancelled,
                detail: "<strong>Products:</strong> " + (items || "—") +
                    "<br><strong>Motorcycle:</strong> " + AC.escapeHTML(order.bike || "—") +
                    "<br><strong>Order date:</strong> " + AC.escapeHTML(order.date || "—") +
                    "<br><strong>Expected completion:</strong> " + AC.escapeHTML(order.expected || "—") +
                    "<br><strong>Total:</strong> " + rupee(order.total)
            };
        });
    }

    function serviceRecords() {
        const services = own(AC.readJSON(AC.STORAGE_KEYS.BOOKINGS, [])).map(function (booking) {
            return {
                id: booking.id,
                title: booking.serviceName || "Bike service",
                statusIndex: booking.stageIndex,
                cancelled: booking.cancelled,
                detail: "<strong>Service:</strong> " + AC.escapeHTML(booking.serviceName || "") +
                    "<br><strong>Motorcycle:</strong> " + AC.escapeHTML(booking.vehicleModel || "") +
                    "<br><strong>Booking date:</strong> " + AC.escapeHTML(booking.date || "") + " · " + AC.escapeHTML(booking.slot || "") +
                    "<br><strong>Expected completion:</strong> " + AC.escapeHTML(booking.expected || booking.date || "") +
                    "<br><strong>Mechanic:</strong> " + AC.escapeHTML(booking.mechanic || "Unassigned") +
                    "<br><strong>Total:</strong> " + rupee(booking.total)
            };
        });
        const installs = own(AC.readJSON(KEYS.INSTALLS, [])).map(function (booking) {
            const parts = (booking.parts || []).map(function (part) { return part.name; }).join(", ");
            return {
                id: booking.id,
                title: "Spare parts installation",
                statusIndex: booking.statusIndex,
                cancelled: false,
                detail: "<strong>Parts:</strong> " + AC.escapeHTML(parts || "—") +
                    "<br><strong>Motorcycle:</strong> " + AC.escapeHTML(booking.bike || "") + " · " + AC.escapeHTML(booking.year || "") +
                    "<br><strong>Booking date:</strong> " + AC.escapeHTML(booking.date || "") + " · " + AC.escapeHTML(booking.time || "") +
                    "<br><strong>Expected completion:</strong> " + AC.escapeHTML(booking.expected || "") +
                    "<br><strong>Mechanic:</strong> " + AC.escapeHTML(booking.mechanic || "Unassigned") +
                    "<br><strong>Total:</strong> " + rupee(booking.total)
            };
        });
        return services.concat(installs);
    }

    function initOrdersPage() {
        const el = document.getElementById("orders-list");
        if (!el) return;
        renderTrackList(el, orderRecords(), '<div class="empty-state">No spare-part orders yet. <a href="./parts.html">Browse the catalogue</a></div>');
    }

    function initServiceStatusPage() {
        const el = document.getElementById("service-status-list");
        if (!el) return;
        renderTrackList(el, serviceRecords(), '<div class="empty-state">No service or installation bookings yet. <a href="./booking.html">Book a service</a></div>');
    }

    function initMyBookings() {
        const el = document.getElementById("my-bookings-list");
        if (!el) return;
        const services = serviceRecords();
        const orders = orderRecords();
        if (!services.length && !orders.length) {
            el.innerHTML = '<div class="empty-state">You have no bookings yet. Book a service or an installation from the dashboard.</div>';
            return;
        }
        el.innerHTML = "";
        if (services.length) {
            const block = document.createElement("div");
            block.innerHTML = "<h2 class='panel-title'>Service and installation bookings</h2><div id='my-service-block'></div>";
            el.appendChild(block);
            renderTrackList(block.querySelector("#my-service-block"), services, "");
        }
        if (orders.length) {
            const block = document.createElement("div");
            block.innerHTML = "<h2 class='panel-title' style='margin-top:22px'>Spare-part orders</h2><div id='my-order-block'></div>";
            el.appendChild(block);
            renderTrackList(block.querySelector("#my-order-block"), orders, "");
        }
    }

    function initFeedback() {
        const form = document.getElementById("feedback-form");
        if (!form) return;
        const listEl = document.getElementById("feedback-list");
        const messageEl = document.getElementById("feedback-message");
        const user = session();
        let rating = 0;

        function paintStars() {
            document.querySelectorAll("#star-input .star-btn").forEach(function (star) {
                star.classList.toggle("on", Number(star.getAttribute("data-star")) <= rating);
            });
        }

        document.getElementById("star-input").addEventListener("click", function (event) {
            const star = event.target.closest("[data-star]");
            if (!star) return;
            rating = Number(star.getAttribute("data-star"));
            paintStars();
        });

        function renderMine() {
            const mine = AC.readJSON(KEYS.FEEDBACK, []).filter(function (item) {
                return user && user.email && item.email.toLowerCase() === user.email.toLowerCase();
            });
            if (!mine.length) {
                listEl.innerHTML = '<div class="empty-state">You have not submitted feedback yet.</div>';
                return;
            }
            listEl.innerHTML = mine.map(function (item) {
                return '<article class="booking-item"><div class="booking-top"><strong>' + "★".repeat(item.rating) + "☆".repeat(5 - item.rating) +
                    '</strong><span class="duration-tag">' + AC.escapeHTML(item.date) + "</span></div>" +
                    "<h3>" + AC.escapeHTML(item.topic || "Feedback") + "</h3>" +
                    "<p>" + AC.escapeHTML(item.comment) + "</p></article>";
            }).join("");
        }

        form.addEventListener("submit", function (event) {
            event.preventDefault();
            const comment = document.getElementById("feedback-comment").value.trim();
            const topic = document.getElementById("feedback-topic").value;
            if (!rating) {
                AC.showMessage(messageEl, "Select a star rating.", "error");
                return;
            }
            if (comment.length < 8) {
                AC.showMessage(messageEl, "Write at least a short note about your experience.", "error");
                return;
            }
            const all = AC.readJSON(KEYS.FEEDBACK, []);
            all.unshift({
                id: makeId("FB"),
                email: user.email,
                name: user.name,
                rating: rating,
                topic: topic,
                comment: comment,
                date: todayISO()
            });
            AC.writeJSON(KEYS.FEEDBACK, all);
            form.reset();
            rating = 0;
            paintStars();
            AC.showMessage(messageEl, "Thank you. Your feedback has been saved.", "success");
            renderMine();
        });

        renderMine();
    }

    function initDashboardExtras() {
        if (!document.getElementById("dash-brand")) return;
        const picker = bindBikeSelect("dash-brand", "dash-model", "dash-year");
        const saved = AC.readJSON(KEYS.BIKE, null);
        if (saved && picker) picker.set(saved);
        const saveBtn = document.getElementById("save-bike");
        if (!saveBtn || !picker) return;
        saveBtn.addEventListener("click", function () {
            const bike = picker.get();
            const messageEl = document.getElementById("dash-bike-message");
            if (!bike.brand || !bike.model || !bike.year) {
                AC.showMessage(messageEl, "Select a brand, model, and manufacturing year.", "error");
                return;
            }
            AC.writeJSON(KEYS.BIKE, bike);
            AC.showMessage(messageEl, "Motorcycle saved. Open Spare Parts to see compatible components.", "success");
        });
    }

    function enhanceServiceForm() {
        const modelInput = document.getElementById("book-vehicle-model");
        if (!modelInput || !document.getElementById("book-brand")) return;
        const picker = bindBikeSelect("book-brand", "book-model", "book-year");
        const user = session();
        const email = document.getElementById("book-email");
        if (user && email) {
            email.value = user.email;
            email.readOnly = true;
        }
        function sync() {
            const bike = picker.get();
            modelInput.value = bike.brand && bike.model && bike.year
                ? bike.brand + " " + bike.model + " (" + bike.year + ")"
                : "";
            modelInput.dispatchEvent(new Event("input", { bubbles: true }));
            if (bike.brand && bike.model && bike.year) AC.writeJSON(KEYS.BIKE, bike);
        }
        ["book-brand", "book-model", "book-year"].forEach(function (id) {
            const el = document.getElementById(id);
            if (el) el.addEventListener("change", sync);
        });
        const saved = AC.readJSON(KEYS.BIKE, null);
        if (saved && picker) picker.set(saved);
        sync();
    }

    function mechanicOptions(selected) {
        const names = ["Unassigned"].concat((window.AutoCareData && window.AutoCareData.mechanics) || []);
        return names.map(function (name) {
            const value = name === "Unassigned" ? "" : name;
            const isSelected = (selected || "") === value ? " selected" : "";
            return '<option value="' + AC.escapeHTML(value) + '"' + isSelected + ">" + AC.escapeHTML(name) + "</option>";
        }).join("");
    }

    function statusOptions(selected) {
        return AC.STATUSES.map(function (label, index) {
            return '<option value="' + index + '"' + (Number(selected) === index ? " selected" : "") + ">" + label + "</option>";
        }).join("");
    }

    function initAdmin() {
        if (!document.getElementById("admin-root")) return;
        const messageEl = document.getElementById("admin-message");
        const partPicker = bindBikeSelect("admin-brand", "admin-model", null);

        function paintBookings() {
            const rows = AC.readJSON(AC.STORAGE_KEYS.BOOKINGS, []);
            const body = document.getElementById("admin-services");
            if (!rows.length) {
                body.innerHTML = "<tr><td colspan='6'>No service bookings yet.</td></tr>";
                return;
            }
            body.innerHTML = rows.map(function (booking) {
                return "<tr><td>" + AC.escapeHTML(booking.id) + "<br>" + AC.escapeHTML(booking.email || "") + "</td>" +
                    "<td>" + AC.escapeHTML(booking.name || "") + "<br>" + AC.escapeHTML(booking.vehicleModel || "") + "</td>" +
                    "<td>" + AC.escapeHTML(booking.serviceName || "") + "<br>" + AC.escapeHTML(booking.date || "") + " · " + AC.escapeHTML(booking.slot || "") + "</td>" +
                    "<td><select data-service-status='" + AC.escapeHTML(booking.id) + "'>" + statusOptions(booking.stageIndex) + "</select></td>" +
                    "<td><select data-service-mechanic='" + AC.escapeHTML(booking.id) + "'>" + mechanicOptions(booking.mechanic) + "</select></td>" +
                    "<td><button type='button' class='btn-sm' data-save-service='" + AC.escapeHTML(booking.id) + "'>Save</button></td></tr>";
            }).join("");
        }

        function paintInstalls() {
            const rows = AC.readJSON(KEYS.INSTALLS, []);
            const body = document.getElementById("admin-installs");
            if (!rows.length) {
                body.innerHTML = "<tr><td colspan='6'>No installation bookings yet.</td></tr>";
                return;
            }
            body.innerHTML = rows.map(function (booking) {
                const parts = (booking.parts || []).map(function (part) { return part.name; }).join(", ");
                return "<tr><td>" + AC.escapeHTML(booking.id) + "<br>" + AC.escapeHTML(booking.email || "") + "</td>" +
                    "<td>" + AC.escapeHTML(booking.name || "") + "<br>" + AC.escapeHTML(booking.bike || "") + "</td>" +
                    "<td>" + AC.escapeHTML(parts) + "<br>" + AC.escapeHTML(booking.date || "") + " · " + AC.escapeHTML(booking.time || "") + "</td>" +
                    "<td><select data-install-status='" + AC.escapeHTML(booking.id) + "'>" + statusOptions(booking.statusIndex) + "</select></td>" +
                    "<td><select data-install-mechanic='" + AC.escapeHTML(booking.id) + "'>" + mechanicOptions(booking.mechanic) + "</select></td>" +
                    "<td><button type='button' class='btn-sm' data-save-install='" + AC.escapeHTML(booking.id) + "'>Save</button></td></tr>";
            }).join("");
        }

        function paintOrders() {
            const rows = AC.readJSON(KEYS.ORDERS, []);
            const body = document.getElementById("admin-orders");
            if (!rows.length) {
                body.innerHTML = "<tr><td colspan='5'>No orders yet.</td></tr>";
                return;
            }
            body.innerHTML = rows.map(function (order) {
                const items = (order.items || []).map(function (item) { return item.name + " × " + item.qty; }).join(", ");
                return "<tr><td>" + AC.escapeHTML(order.id) + "<br>" + AC.escapeHTML(order.email || "") + "</td>" +
                    "<td>" + AC.escapeHTML(order.name || "") + "<br>" + AC.escapeHTML(order.bike || "") + "</td>" +
                    "<td>" + AC.escapeHTML(items) + "<br>" + rupee(order.total) + "</td>" +
                    "<td><select data-order-status='" + AC.escapeHTML(order.id) + "'>" + statusOptions(order.statusIndex) + "</select></td>" +
                    "<td><button type='button' class='btn-sm' data-save-order='" + AC.escapeHTML(order.id) + "'>Save</button></td></tr>";
            }).join("");
        }

        function paintFeedback() {
            const rows = AC.readJSON(KEYS.FEEDBACK, []);
            const body = document.getElementById("admin-feedback");
            if (!rows.length) {
                body.innerHTML = "<tr><td colspan='4'>No feedback yet.</td></tr>";
                return;
            }
            body.innerHTML = rows.map(function (item) {
                return "<tr><td>" + AC.escapeHTML(item.name) + "<br>" + AC.escapeHTML(item.email) + "</td>" +
                    "<td>" + item.rating + " / 5</td><td>" + AC.escapeHTML(item.topic || "") + "</td><td>" + AC.escapeHTML(item.comment) + "</td></tr>";
            }).join("");
        }

        function paintParts() {
            const bike = partPicker.get();
            const body = document.getElementById("admin-parts");
            if (!bike.brand || !bike.model) {
                body.innerHTML = "<tr><td colspan='6'>Select a brand and model.</td></tr>";
                return;
            }
            const year = 2024;
            const parts = partsForBike(bike.brand, bike.model, year);
            if (!parts.length) {
                body.innerHTML = "<tr><td colspan='6'>No parts for this model.</td></tr>";
                return;
            }
            body.innerHTML = parts.map(function (part) {
                return "<tr data-part-row='" + AC.escapeHTML(part.id) + "'>" +
                    "<td>" + AC.escapeHTML(part.name) + "<br><span class='compat-line'>" + AC.escapeHTML(part.category) + "</span></td>" +
                    "<td><input data-edit-price='" + AC.escapeHTML(part.id) + "' type='number' min='1' value='" + Number(part.price) + "'></td>" +
                    "<td><input data-edit-stock='" + AC.escapeHTML(part.id) + "' type='number' min='0' value='" + Number(part.stock) + "'></td>" +
                    "<td>" + part.yearFrom + "–" + part.yearTo + "</td>" +
                    "<td><button type='button' class='btn-sm' data-save-part='" + AC.escapeHTML(part.id) + "'>Save</button></td>" +
                    "<td><button type='button' class='btn-sm danger' data-hide-part='" + AC.escapeHTML(part.id) + "'>Remove</button></td></tr>";
            }).join("");
        }

        function saveList(key, id, changes) {
            const list = AC.readJSON(key, []);
            AC.writeJSON(key, list.map(function (item) {
                return item.id === id ? Object.assign({}, item, changes) : item;
            }));
        }

        document.getElementById("admin-root").addEventListener("click", function (event) {
            const serviceBtn = event.target.closest("[data-save-service]");
            const installBtn = event.target.closest("[data-save-install]");
            const orderBtn = event.target.closest("[data-save-order]");
            const partBtn = event.target.closest("[data-save-part]");
            const hideBtn = event.target.closest("[data-hide-part]");

            if (serviceBtn) {
                const id = serviceBtn.getAttribute("data-save-service");
                saveList(AC.STORAGE_KEYS.BOOKINGS, id, {
                    stageIndex: Number(document.querySelector("[data-service-status='" + id + "']").value),
                    mechanic: document.querySelector("[data-service-mechanic='" + id + "']").value
                });
                AC.showMessage(messageEl, "Service booking updated.", "success");
            }
            if (installBtn) {
                const id = installBtn.getAttribute("data-save-install");
                saveList(KEYS.INSTALLS, id, {
                    statusIndex: Number(document.querySelector("[data-install-status='" + id + "']").value),
                    mechanic: document.querySelector("[data-install-mechanic='" + id + "']").value
                });
                AC.showMessage(messageEl, "Installation booking updated.", "success");
                paintInstalls();
            }
            if (orderBtn) {
                const id = orderBtn.getAttribute("data-save-order");
                saveList(KEYS.ORDERS, id, {
                    statusIndex: Number(document.querySelector("[data-order-status='" + id + "']").value)
                });
                AC.showMessage(messageEl, "Order status updated.", "success");
            }
            if (partBtn) {
                const id = partBtn.getAttribute("data-save-part");
                const price = Number(document.querySelector("[data-edit-price='" + id + "']").value);
                const stock = Number(document.querySelector("[data-edit-stock='" + id + "']").value);
                if (!price || price < 1 || stock < 0) {
                    AC.showMessage(messageEl, "Enter a valid price and stock quantity.", "error");
                    return;
                }
                const baseIds = window.AutoCareData.getProducts().some(function (part) { return part.id === id; });
                if (baseIds) {
                    const overrides = AC.readJSON(KEYS.OVERRIDES, {});
                    overrides[id] = Object.assign({}, overrides[id] || {}, { price: price, stock: stock });
                    AC.writeJSON(KEYS.OVERRIDES, overrides);
                } else {
                    const custom = AC.readJSON(KEYS.CUSTOM, []).map(function (part) {
                        return part.id === id ? Object.assign({}, part, { price: price, stock: stock }) : part;
                    });
                    AC.writeJSON(KEYS.CUSTOM, custom);
                }
                AC.showMessage(messageEl, "Spare part saved.", "success");
            }
            if (hideBtn) {
                const id = hideBtn.getAttribute("data-hide-part");
                const isBase = window.AutoCareData.getProducts().some(function (part) { return part.id === id; });
                if (isBase) {
                    const overrides = AC.readJSON(KEYS.OVERRIDES, {});
                    overrides[id] = Object.assign({}, overrides[id] || {}, { hidden: true });
                    AC.writeJSON(KEYS.OVERRIDES, overrides);
                } else {
                    AC.writeJSON(KEYS.CUSTOM, AC.readJSON(KEYS.CUSTOM, []).filter(function (part) { return part.id !== id; }));
                }
                AC.showMessage(messageEl, "Spare part removed from the catalogue.", "success");
                paintParts();
            }
        });

        document.getElementById("admin-show-parts").addEventListener("click", paintParts);
        document.getElementById("admin-part-form").addEventListener("submit", function (event) {
            event.preventDefault();
            const bike = partPicker.get();
            const name = document.getElementById("new-part-name").value.trim();
            const category = document.getElementById("new-part-category").value;
            const price = Number(document.getElementById("new-part-price").value);
            const stock = Number(document.getElementById("new-part-stock").value);
            const description = document.getElementById("new-part-desc").value.trim();
            if (!bike.brand || !bike.model || !name || !description || !price || stock < 0) {
                AC.showMessage(messageEl, "Select a motorcycle and complete the new part details.", "error");
                return;
            }
            const custom = AC.readJSON(KEYS.CUSTOM, []);
            custom.unshift({
                id: "custom-" + Date.now(),
                name: name,
                brand: bike.brand,
                models: [bike.model],
                category: category,
                price: price,
                stock: stock,
                description: description,
                image: "spare.webp",
                yearFrom: 2018,
                yearTo: 2026
            });
            AC.writeJSON(KEYS.CUSTOM, custom);
            event.target.reset();
            AC.showMessage(messageEl, "New spare part added for " + bike.brand + " " + bike.model + ".", "success");
            paintParts();
        });

        const categorySelect = document.getElementById("new-part-category");
        categorySelect.innerHTML = window.AutoCareData.categories.map(function (category) {
            return "<option>" + AC.escapeHTML(category) + "</option>";
        }).join("");

        paintBookings();
        paintInstalls();
        paintOrders();
        paintFeedback();
        paintParts();
    }

    if (!guardPage()) return;

    document.addEventListener("DOMContentLoaded", function () {
        seedCommerce();
        bindLogout();
        updateNav();
        updateCartBadge();
        initPartsPage();
        initCartPage();
        initInstallPage();
        initOrdersPage();
        initServiceStatusPage();
        initMyBookings();
        initFeedback();
        initDashboardExtras();
        enhanceServiceForm();
        initAdmin();
    });
})();


