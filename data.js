/* AutoCare spare-parts catalogue (generated in the browser, demo data only). */
(function () {
    const brands = {
        "Royal Enfield": ["Classic 350", "Hunter 350", "Bullet 350", "Himalayan"],
        "KTM": ["Duke 200", "Duke 250", "Duke 390", "RC 390"],
        "Yamaha": ["R15", "MT-15", "FZ", "FZ-S"],
        "Honda": ["Activa", "Shine", "SP125", "Unicorn"],
        "Bajaj": ["Pulsar NS200", "Pulsar 150", "Dominar 400"],
        "TVS": ["Apache RTR 160", "Apache RTR 200", "Raider", "Jupiter"],
        "Hero": ["Splendor Plus", "Xtreme 160R", "Glamour"],
        "Suzuki": ["Access 125", "Gixxer", "Burgman Street"]
    };

    const years = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];

    const categories = [
        "Engine Parts",
        "Brake Parts",
        "Clutch and Transmission",
        "Chain and Sprocket",
        "Electrical Parts",
        "Lights",
        "Air Filters and Spark Plugs",
        "Suspension and Wheels",
        "Body Parts",
        "Mirrors and Accessories",
        "Oils and Lubricants"
    ];

    const categoryImages = {
        "Engine Parts": "mechanic.webp",
        "Brake Parts": "servicing.webp",
        "Clutch and Transmission": "proffessianl.webp",
        "Chain and Sprocket": "spare.webp",
        "Electrical Parts": "mechanic.webp",
        "Lights": "bikes.png",
        "Air Filters and Spark Plugs": "spare.webp",
        "Suspension and Wheels": "servicing.webp",
        "Body Parts": "bikes.png",
        "Mirrors and Accessories": "proffessianl.webp",
        "Oils and Lubricants": "spare.webp"
    };

    const specific = {
        "Engine Parts": [
            ["Cylinder Piston Kit", 3490, "Piston and ring set matched to the factory bore for stable compression."],
            ["Engine Gasket Set", 780, "Complete top-end gasket set to keep the crankcase and head sealed."]
        ],
        "Brake Parts": [
            ["Front Disc Brake Pads", 690, "Sintered front pads with even bite and low dust for city and highway use."],
            ["Rear Brake Shoe Set", 540, "Rear shoe set sized for the drum brake on this model."]
        ],
        "Clutch and Transmission": [
            ["Clutch Plate Kit", 1680, "Friction and steel plate kit for a clean clutch engagement."],
            ["Clutch Cable", 320, "Low-friction clutch cable with factory-style end fittings."]
        ],
        "Chain and Sprocket": [
            ["Chain Sprocket Kit", 2190, "Front and rear sprockets with a matching drive chain."],
            ["Chain Lock Link", 140, "Spare master link for roadside chain repairs."]
        ],
        "Electrical Parts": [
            ["Regulator Rectifier", 1890, "Charging regulator to keep the battery voltage stable."],
            ["Starter Relay", 420, "Starter relay for reliable cold starts."]
        ],
        "Lights": [
            ["LED Headlight Assembly", 2460, "Bright LED headlamp assembly with a direct model fit."],
            ["Indicator Lamp Set", 680, "Front and rear indicator set with amber lenses."]
        ],
        "Air Filters and Spark Plugs": [
            ["High Flow Air Filter", 540, "Washable air filter that keeps dust out of the intake."],
            ["Spark Plug Set", 280, "Resistor spark plugs gapped for this engine."]
        ],
        "Suspension and Wheels": [
            ["Front Fork Oil Seal Kit", 760, "Fork seals and dust boots for a leak-free front end."],
            ["Rear Wheel Bearing", 460, "Sealed rear wheel bearing for smooth rolling."]
        ],
        "Body Parts": [
            ["Side Panel Set", 1640, "Left and right side panels in a factory-style finish."],
            ["Seat Cover", 890, "Stitched seat cover with a non-slip top surface."]
        ]
    };

    const shared = {
        "Mirrors and Accessories": [
            ["Bar End Mirror Pair", 980, "Bar-end mirrors with a wide rear view for this brand."],
            ["Engine Crash Guard", 2480, "Tubular crash guard that mounts on the brand frame points."]
        ],
        "Oils and Lubricants": [
            ["Engine Oil 10W-40 (1L)", 560, "Semi-synthetic engine oil blended for this brand's engines."],
            ["DOT 4 Brake Fluid", 240, "DOT 4 brake fluid for the hydraulic brake circuit."]
        ]
    };

    const mechanics = ["Ravi Kumar", "Sneha Patil", "Arjun Mehta", "Priya Nair"];

    function slug(value) {
        return String(value).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    }

    function hash(value) {
        let h = 2166136261;
        const text = String(value);
        for (let i = 0; i < text.length; i++) {
            h ^= text.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    let cache = null;

    function buildProducts() {
        const products = [];

        function pushProduct(brand, models, name, category, item, scope) {
            const id = slug(scope + "-" + name);
            const h = hash(id);
            products.push({
                id: id,
                name: name,
                brand: brand,
                models: models.slice(),
                category: category,
                price: item[1] + (h % 8) * 20,
                stock: (h % 17 === 0) ? 0 : 4 + (h % 14),
                description: item[2],
                image: categoryImages[category],
                yearFrom: (h % 6 === 0) ? 2021 : 2018,
                yearTo: 2026
            });
        }

        Object.keys(brands).forEach(function (brand) {
            const models = brands[brand];
            models.forEach(function (model) {
                Object.keys(specific).forEach(function (category) {
                    specific[category].forEach(function (item) {
                        pushProduct(brand, [model], model + " " + item[0], category, item, brand + "-" + model);
                    });
                });
            });
            Object.keys(shared).forEach(function (category) {
                shared[category].forEach(function (item) {
                    pushProduct(brand, models, brand + " " + item[0], category, item, brand);
                });
            });
        });

        return products;
    }

    window.AutoCareData = {
        brands: brands,
        years: years,
        categories: categories,
        mechanics: mechanics,
        getProducts: function () {
            if (!cache) cache = buildProducts();
            return cache;
        }
    };
})();
