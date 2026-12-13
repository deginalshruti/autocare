const bcrypt = require("bcryptjs");

const BRANDS = [
    { id: 1, name: "Royal Enfield" },
    { id: 2, name: "Bajaj" },
    { id: 3, name: "Hero" },
    { id: 4, name: "Honda" },
    { id: 5, name: "TVS" },
    { id: 6, name: "Yamaha" },
    { id: 7, name: "KTM" },
    { id: 8, name: "Suzuki" },
    { id: 9, name: "Mahindra" }
];

// Each motorcycle model has its own distinct image URL (Wikimedia Commons) + model-specific fallback
const MOTORCYCLES = [
    { id: 1, brand: "Royal Enfield", model: "Classic 350", cc: 349, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3e/Royal_Enfield_Classic_350_Signals.jpg/640px-Royal_Enfield_Classic_350_Signals.jpg" },
    { id: 2, brand: "Royal Enfield", model: "Hunter 350", cc: 349, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Royal_Enfield_Hunter_350.jpg/640px-Royal_Enfield_Hunter_350.jpg" },
    { id: 3, brand: "Royal Enfield", model: "Bullet 350", cc: 349, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/75/Royal_Enfield_Bullet_350.jpg/640px-Royal_Enfield_Bullet_350.jpg" },
    { id: 4, brand: "Royal Enfield", model: "Meteor 350", cc: 349, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/26/Royal_Enfield_Meteor_350.jpg/640px-Royal_Enfield_Meteor_350.jpg" },

    { id: 5, brand: "Bajaj", model: "Pulsar NS200", cc: 199, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/88/Bajaj_Pulsar_200_NS.jpg/640px-Bajaj_Pulsar_200_NS.jpg" },
    { id: 6, brand: "Bajaj", model: "Pulsar N160", cc: 164, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/Bajaj_Pulsar_150.jpg/640px-Bajaj_Pulsar_150.jpg" },
    { id: 7, brand: "Bajaj", model: "Dominar 400", cc: 373, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9e/Bajaj_Dominar_400.jpg/640px-Bajaj_Dominar_400.jpg" },

    { id: 8, brand: "Hero", model: "Splendor Plus", cc: 97, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/45/Hero_Splendor_Plus.jpg/640px-Hero_Splendor_Plus.jpg" },
    { id: 9, brand: "Hero", model: "HF Deluxe", cc: 97, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/29/Hero_HF_Deluxe.jpg/640px-Hero_HF_Deluxe.jpg" },
    { id: 10, brand: "Hero", model: "Xtreme 160R", cc: 163, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/7c/Hero_Xtreme_160R.jpg/640px-Hero_Xtreme_160R.jpg" },

    { id: 11, brand: "Honda", model: "Activa", cc: 109, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/f/fd/Honda_Activa_6G.jpg/640px-Honda_Activa_6G.jpg" },
    { id: 12, brand: "Honda", model: "Shine 125", cc: 124, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e1/Honda_CB_Shine.jpg/640px-Honda_CB_Shine.jpg" },
    { id: 13, brand: "Honda", model: "SP 125", cc: 124, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/Honda_SP_125.jpg/640px-Honda_SP_125.jpg" },
    { id: 14, brand: "Honda", model: "Hornet 2.0", cc: 184, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/Honda_Hornet_2.0.jpg/640px-Honda_Hornet_2.0.jpg" },

    { id: 15, brand: "TVS", model: "Apache RTR 160", cc: 159, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/5/5d/TVS_Apache_RTR_160_4V.jpg/640px-TVS_Apache_RTR_160_4V.jpg" },
    { id: 16, brand: "TVS", model: "Apache RTR 200", cc: 197, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/TVS_Apache_RTR_200_4V.jpg/640px-TVS_Apache_RTR_200_4V.jpg" },
    { id: 17, brand: "TVS", model: "Raider 125", cc: 124, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/TVS_Raider_125.jpg/640px-TVS_Raider_125.jpg" },
    { id: 18, brand: "TVS", model: "XL100", cc: 99, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8b/TVS_XL100.jpg/640px-TVS_XL100.jpg" },

    { id: 19, brand: "Yamaha", model: "R15", cc: 155, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/Yamaha_YZF_R15_V3.jpg/640px-Yamaha_YZF_R15_V3.jpg" },
    { id: 20, brand: "Yamaha", model: "MT-15", cc: 155, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c8/Yamaha_MT-15.jpg/640px-Yamaha_MT-15.jpg" },
    { id: 21, brand: "Yamaha", model: "FZ-S", cc: 149, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/Yamaha_FZ-S_FI.jpg/640px-Yamaha_FZ-S_FI.jpg" },

    { id: 22, brand: "KTM", model: "Duke 200", cc: 199, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/7d/KTM_200_Duke.jpg/640px-KTM_200_Duke.jpg" },
    { id: 23, brand: "KTM", model: "Duke 250", cc: 248, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/KTM_250_Duke.jpg/640px-KTM_250_Duke.jpg" },
    { id: 24, brand: "KTM", model: "RC 200", cc: 199, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/KTM_RC_200.jpg/640px-KTM_RC_200.jpg" },

    { id: 25, brand: "Suzuki", model: "Access 125", cc: 124, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4b/Suzuki_Access_125.jpg/640px-Suzuki_Access_125.jpg" },
    { id: 26, brand: "Suzuki", model: "Gixxer SF", cc: 155, image: "https://upload.wikimedia.org/wikipedia/commons/thumb/8/8e/Suzuki_Gixxer_SF.jpg/640px-Suzuki_Gixxer_SF.jpg" },

    { id: 27, brand: "Mahindra", model: "Centuro", cc: 106, image: "/api/bike-image/Mahindra/Centuro" },
    { id: 28, brand: "Mahindra", model: "Mojo 300", cc: 295, image: "/api/bike-image/Mahindra/Mojo%20300" }
];

const CATEGORIES = [
    "Engine Parts",
    "Brake Parts",
    "Clutch Parts",
    "Chain and Sprocket",
    "Electrical Parts",
    "Batteries",
    "Tyres and Tubes",
    "Mirrors",
    "Lights and Indicators",
    "Filters",
    "Accessories",
    "Lubricants"
];

const SERVICE_TYPES = [
    "General Service",
    "Engine Service",
    "Oil Change",
    "Brake Service",
    "Chain Maintenance",
    "Battery Service",
    "Tyre Replacement",
    "Full Inspection",
    "Repair and Maintenance"
];

const SERVICE_SLOTS = [
    "09:00 AM - 11:00 AM",
    "11:00 AM - 01:00 PM",
    "02:00 PM - 04:00 PM",
    "04:00 PM - 06:00 PM"
];

const ORDER_STAGES = [
    "Order Placed",
    "Order Confirmed",
    "Processing",
    "Shipped",
    "Out for Delivery",
    "Delivered"
];

const SERVICE_STAGES = [
    "Booking Confirmed",
    "Pickup Scheduled",
    "Bike Received",
    "Inspection",
    "Service in Progress",
    "Quality Check",
    "Ready for Delivery",
    "Completed"
];

function buildProducts() {
    const nutToTyreItems = [
        // ── Tier 1: Small Hardware & Fasteners (₹10 – ₹150) ──
        { cat: "Engine Parts", name: "M8 Flange Hex Bolt (Pack of 4)", price: 35, image: "spare.webp", desc: "High-tensile zinc-plated M8 flange bolts for engine covers and brackets.", specs: { Size: "M8 x 25mm", Grade: "8.8" } },
        { cat: "Brake Parts", name: "Rear Brake Caliper Bleeder Nipple & Cap", price: 45, image: "servicing.webp", desc: "Brass bleeder screw with rubber dust cap for hydraulic disc brakes.", specs: { Thread: "M8 x 1.25", Material: "Brass" } },
        { cat: "Chain and Sprocket", name: "Drive Chain Master Lock Link (428H)", price: 65, image: "spare.webp", desc: "Heavy-duty clip-type master link for quick roadside chain repair.", specs: { Pitch: "428H", Type: "Clip Lock" } },
        { cat: "Electrical Parts", name: "10A / 15A Blade Fuse Assortment (5 Pcs)", price: 40, image: "mechanic.webp", desc: "Color-coded automotive blade fuses for headlamp, horn, and ECU circuits.", specs: { Rating: "10A / 15A", Pack: "5 Pcs" } },
        { cat: "Tyres and Tubes", name: "Tubeless Tyre Brass Valve Stem", price: 85, image: "servicing.webp", desc: "Leak-proof snap-in tubeless valve stem with dust cap.", specs: { Type: "TR412", Material: "Brass/Rubber" } },
        { cat: "Accessories", name: "Fairing & Number Plate Screw Kit (6 Pcs)", price: 55, image: "proffessianl.webp", desc: "Stainless steel Allen screws with nylon washers.", specs: { Material: "SS304", Pack: "6 Pcs" } },
        { cat: "Clutch Parts", name: "Clutch Cable Brass End-Cap & Barrel", price: 25, image: "spare.webp", desc: "Replacement cable nipple and adjuster barrel for clutch/throttle cables.", specs: { Material: "Brass", Fit: "Universal" } },
        { cat: "Engine Parts", name: "Drain Plug Copper Crush Washer (Set of 5)", price: 20, image: "mechanic.webp", desc: "Annealed copper washers for leak-free engine oil drain plugs.", specs: { ID: "12mm", Pack: "5 Pcs" } },

        // ── Tier 2: Everyday Wear & Service Items (₹150 – ₹900) ──
        { cat: "Filters", name: "OEM Oil Filter Cartridge", price: 185, image: "spare.webp", desc: "Micro-glass oil filter that traps fine metallic wear particles.", specs: { Media: "Micro-Glass", Interval: "5,000 km" } },
        { cat: "Engine Parts", name: "Iridium-Tipped Spark Plug", price: 295, image: "mechanic.webp", desc: "Resistor spark plug for crisp cold starts and clean combustion.", specs: { Thread: "10mm / 12mm", Gap: "0.8mm" } },
        { cat: "Clutch Parts", name: "Low-Friction PTFE Clutch Cable", price: 320, image: "proffessianl.webp", desc: "Pre-lubricated inner wire with factory-style end fittings.", specs: { Lining: "PTFE", Length: "OEM Spec" } },
        { cat: "Brake Parts", name: "Rear Drum Brake Shoe Set", price: 440, image: "servicing.webp", desc: "Asbestos-free bonded brake shoes for progressive rear braking.", specs: { Diameter: "130mm", Position: "Rear" } },
        { cat: "Filters", name: "High-Flow Pleated Air Filter", price: 480, image: "spare.webp", desc: "High-efficiency pleated air filter element for cleaner intake airflow.", specs: { Media: "Pleated Paper", Interval: "10,000 km" } },
        { cat: "Brake Parts", name: "Sintered Front Disc Brake Pads", price: 690, image: "servicing.webp", desc: "High-friction sintered front brake pads with low dust and fade resistance.", specs: { Compound: "Sintered", Position: "Front" } },
        { cat: "Lubricants", name: "10W-40 Full Synthetic Engine Oil (1L)", price: 640, image: "spare.webp", desc: "JASO MA2 certified synthetic oil for high-RPM engine & wet-clutch protection.", specs: { Grade: "10W-40", Standard: "API SN / JASO MA2" } },
        { cat: "Lights and Indicators", name: "Sequential LED Indicator Pair", price: 580, image: "proffessianl.webp", desc: "Waterproof amber LED turn signals with flexible rubber stems.", specs: { Voltage: "12V DC", Rating: "IP67" } },
        { cat: "Mirrors", name: "Anti-Glare Rear View Mirror Pair", price: 760, image: "proffessianl.webp", desc: "Wide-angle convex mirrors with vibration-damped stems.", specs: { Glass: "Anti-Glare", Set: "Left + Right" } },

        // ── Tier 3: Major Assemblies, Tyres & Combo Deals (₹900+) ──
        { cat: "Batteries", name: "12V 5Ah AGM Maintenance-Free Battery", price: 1490, image: "mechanic.webp", desc: "Sealed AGM battery with high cold-cranking amps.", specs: { Capacity: "12V 5Ah", Warranty: "24 Months" } },
        { cat: "Clutch Parts", name: "Complete Clutch Plate Assembly", price: 1680, image: "proffessianl.webp", desc: "Friction and steel clutch plate kit for smooth gear shifts.", specs: { Plates: "5+4 Kit", Type: "Wet Multi-Plate" } },
        { cat: "Chain and Sprocket", name: "O-Ring Drive Chain & Sprocket Kit", price: 2190, image: "spare.webp", desc: "Hardened steel sprockets paired with a sealed O-ring drive chain.", specs: { Pitch: "428H / 520", Type: "Sealed O-Ring" } },
        { cat: "Tyres and Tubes", name: "All-Weather Tubeless Front Tyre (90/90-17)", price: 2450, image: "servicing.webp", desc: "High-grip tubeless front tyre engineered for wet and dry Indian roads.", specs: { Size: "90/90-17", Type: "Tubeless" } },
        { cat: "Tyres and Tubes", name: "Sport Touring Rear Tyre (130/70-17)", price: 3290, image: "servicing.webp", desc: "Dual-compound rear tyre offering long tread life and cornering stability.", specs: { Size: "130/70-17", Type: "Tubeless" } },
        { cat: "Accessories", name: "Complete Periodic Service Combo Pack (Oil + Air + Oil Filter + Spark Plug)", price: 1190, isCombo: true, image: "mechanic.webp", desc: "All-in-one periodic service combo pack with 10W-40 oil, air filter, oil filter, and spark plug.", specs: { Type: "Combo Deal", Savings: "15% Off" } },
        { cat: "Brake Parts", name: "Front & Rear Brake Overhaul Combo (Pads + Shoes + DOT4 Fluid)", price: 1290, isCombo: true, image: "servicing.webp", desc: "Complete front disc pad, rear shoe, and DOT 4 brake fluid combo.", specs: { Type: "Combo Deal", Savings: "12% Off" } }
    ];

    const products = [];
    let idx = 1;
    for (const moto of MOTORCYCLES) {
        const tpl = nutToTyreItems[(idx - 1) % nutToTyreItems.length];
        const id = `PRD-${String(idx).padStart(4, "0")}`;
        products.push({
            id,
            sku: `AC-${moto.brand.slice(0, 2).toUpperCase()}-${String(idx).padStart(4, "0")}`,
            name: `${moto.brand} ${moto.model} ${tpl.name}`,
            brand: moto.brand,
            compatibleModels: [moto.model],
            yearRange: "2018–2026",
            category: tpl.cat,
            isCombo: Boolean(tpl.isCombo),
            mrp: Math.round(tpl.price * 1.15),
            price: tpl.price,
            stock: 10 + (idx % 18),
            availability: "In Stock",
            image: `/api/part-image/${id}`,
            description: `${tpl.desc} Compatible with ${moto.brand} ${moto.model}.`,
            specifications: tpl.specs
        });
        idx++;
    }
    return products;
}

function createSeedData() {
    return {
        users: [
            {
                id: "USR-ADMIN",
                fullName: "AutoCare Admin",
                email: "admin@autocare.in",
                phone: "9876543210",
                passwordHash: bcrypt.hashSync("admin123", 10),
                role: "admin",
                createdAt: new Date().toISOString()
            },
            {
                id: "USR-1001",
                fullName: "Aarav Sharma",
                email: "rider@autocare.in",
                phone: "9820012345",
                passwordHash: bcrypt.hashSync("rider123", 10),
                role: "customer",
                createdAt: new Date().toISOString()
            }
        ],
        brands: BRANDS,
        motorcycles: MOTORCYCLES,
        categories: CATEGORIES,
        serviceTypes: SERVICE_TYPES,
        serviceSlots: SERVICE_SLOTS,
        orderStages: ORDER_STAGES,
        serviceStages: SERVICE_STAGES,
        mechanics: [
            { id: "MEC-1", name: "Ravi Kumar", phone: "9811100001", specialty: "Engine & Transmission", isAvailable: true },
            { id: "MEC-2", name: "Sneha Patil", phone: "9811100002", specialty: "Brakes & Suspension", isAvailable: true },
            { id: "MEC-3", name: "Arjun Mehta", phone: "9811100003", specialty: "Electrical & Diagnostics", isAvailable: true },
            { id: "MEC-4", name: "Priya Nair", phone: "9811100004", specialty: "General Service & Tyres", isAvailable: true }
        ],
        products: buildProducts(),
        orders: [
            {
                id: "ORD-2026-1001",
                userId: "USR-1001",
                customerName: "Aarav Sharma",
                email: "rider@autocare.in",
                phone: "9820012345",
                deliveryAddress: "14 MG Road, Indiranagar, Bengaluru - 560038",
                deliveryOption: "Standard",
                paymentMethod: "COD",
                paymentStatus: "Pending",
                items: [
                    { productId: "PRD-0001", name: "Royal Enfield Classic 350 Cylinder Piston & Ring Kit", quantity: 1, unitPrice: 3540 }
                ],
                subtotal: 3540,
                deliveryCharge: 0,
                gstAmount: 637,
                totalAmount: 4177,
                status: "Order Confirmed",
                history: [{ status: "Order Placed", changedAt: new Date(Date.now() - 86400000).toISOString() }, { status: "Order Confirmed", changedAt: new Date().toISOString() }],
                createdAt: new Date(Date.now() - 86400000).toISOString()
            }
        ],
        bookings: [
            {
                id: "BK-2026-1001",
                userId: "USR-1001",
                customerName: "Aarav Sharma",
                phone: "9820012345",
                email: "rider@autocare.in",
                brand: "Royal Enfield",
                model: "Classic 350",
                registrationNumber: "KA-01-AB-1234",
                serviceType: "General Service",
                serviceDescription: "Periodic 5000km service with chain tensioning.",
                preferredDate: "2026-12-15",
                timeSlot: "09:00 AM - 11:00 AM",
                address: "14 MG Road, Indiranagar, Bengaluru",
                pickupDrop: true,
                mechanicId: "MEC-1",
                mechanicName: "Ravi Kumar",
                estimatedCompletion: "2026-12-15",
                status: "Service in Progress",
                history: [{ status: "Booking Confirmed", changedAt: new Date(Date.now() - 86400000).toISOString() }],
                createdAt: new Date(Date.now() - 86400000).toISOString()
            }
        ],
        feedback: [
            {
                id: "FB-1001",
                userId: "USR-1001",
                referenceId: "ORD-2026-1001",
                referenceType: "product",
                customerName: "Aarav Sharma",
                rating: 5,
                comment: "Genuine Royal Enfield piston kit, fast delivery and great packaging.",
                createdAt: new Date(Date.now() - 43200000).toISOString()
            }
        ]
    };
}

module.exports = { createSeedData, BRANDS, MOTORCYCLES, CATEGORIES, SERVICE_TYPES, SERVICE_SLOTS, ORDER_STAGES, SERVICE_STAGES };
