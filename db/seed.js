require("dotenv").config();
const bcrypt=require("bcryptjs");
const crypto=require("crypto");
const {getPool,closePool}=require("./pool");
const {initDatabase}=require("./migrate");

const brands=["Royal Enfield","Bajaj","Hero","Honda","TVS","Yamaha","KTM","Suzuki","Mahindra"];
const motorcycles=[
 ["Royal Enfield","Classic 350",349],["Royal Enfield","Hunter 350",349],["Royal Enfield","Bullet 350",349],
 ["Bajaj","Pulsar NS200",199],["Bajaj","Dominar 400",373],
 ["Hero","Splendor Plus",97],["Hero","Xtreme 160R",163],
 ["Honda","Activa",109],["Honda","Shine 125",124],
 ["TVS","Apache RTR 160",159],["TVS","Raider 125",124],
 ["Yamaha","R15",155],["Yamaha","MT-15",155],
 ["KTM","Duke 200",199],["KTM","RC 200",199],
 ["Suzuki","Access 125",124],["Suzuki","Gixxer SF",155],
 ["Mahindra","Centuro",106],["Mahindra","Mojo 300",295],
 ["KTM","Duke 390",399]
];
const categories=["Engine Parts","Brake Parts","Clutch Parts","Chain and Sprocket","Electrical Parts","Batteries","Tyres and Tubes","Mirrors","Lights and Indicators","Filters","Accessories","Lubricants"];
const serviceTypes=[["General Service",499],["Engine Service",1499],["Oil Change",499],["Brake Service",699],["Chain Maintenance",399],["Battery Service",299],["Tyre Replacement",799],["Full Inspection",599],["Repair and Maintenance",899]];
const slots=["09:00 AM - 11:00 AM","11:00 AM - 01:00 PM","02:00 PM - 04:00 PM","04:00 PM - 06:00 PM"];

async function seed() {
    await initDatabase();
    const db=getPool();
    const adminEmail=String(process.env.ADMIN_EMAIL||"").trim().toLowerCase();
    const adminPassword=process.env.ADMIN_PASSWORD||"";
    if(adminEmail&&adminPassword) {
        const adminPhone=String(process.env.ADMIN_PHONE||"").trim();
        if(adminPassword.length<12||!/^\d{10}$/.test(adminPhone))throw new Error("ADMIN_PASSWORD must contain at least 12 characters and ADMIN_PHONE must contain 10 digits.");
        const [[existingAdmin]]=await db.execute("SELECT id,role FROM users WHERE email=? LIMIT 1",[adminEmail]);
        if(existingAdmin&&existingAdmin.role!=="admin")throw new Error("ADMIN_EMAIL is already assigned to a non-admin account.");
        if(!existingAdmin) {
            await db.execute(
                "INSERT INTO users(id,full_name,email,phone,password_hash,role,email_verified) VALUES (?,?,?,?,?,'admin',1)",
                [`USR-ADM-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,"AutoCare Administrator",adminEmail,adminPhone,bcrypt.hashSync(adminPassword,10)]
            );
        }
    } else {
        console.warn("Admin account seed skipped. Configure ADMIN_EMAIL and ADMIN_PASSWORD to create one.");
    }

    const seedDemoData=process.env.SEED_DEMO_DATA==="true"&&process.env.NODE_ENV!=="production";
    if(seedDemoData) {
        const demoEmail=String(process.env.DEMO_CUSTOMER_EMAIL||"").trim().toLowerCase();
        const demoPassword=process.env.DEMO_CUSTOMER_PASSWORD||"";
        const demoPhone=String(process.env.DEMO_CUSTOMER_PHONE||"").trim();
        if(!demoEmail||!demoPassword||demoPassword.length<12||!/^\d{10}$/.test(demoPhone)) {
            throw new Error("Demo seeding requires DEMO_CUSTOMER_EMAIL, a DEMO_CUSTOMER_PASSWORD of at least 12 characters, and a 10-digit DEMO_CUSTOMER_PHONE.");
        }
        await db.execute(
            "INSERT IGNORE INTO users(id,full_name,email,phone,password_hash,role,email_verified) VALUES (?,?,?,?,?,'customer',1)",
            ["USR-1001","AutoCare Demo Customer",demoEmail,demoPhone,bcrypt.hashSync(demoPassword,10)]
        );
    }
    for(const name of brands)await db.execute("INSERT IGNORE INTO brands(name) VALUES (?)",[name]);
    for(const category of categories)await db.execute("INSERT IGNORE INTO categories(name) VALUES (?)",[category]);
    for(const [brand,model,cc] of motorcycles){
        const [[brandRow]]=await db.execute("SELECT id FROM brands WHERE name=?",[brand]);
        await db.execute("INSERT IGNORE INTO motorcycles(brand_id,model_name,engine_cc,image_url) VALUES (?,?,?,?)",[brandRow.id,model,cc,`/api/bike-image/${encodeURIComponent(brand)}/${encodeURIComponent(model)}`]);
    }
    for(const [name,price] of serviceTypes)await db.execute("INSERT IGNORE INTO service_types(name,base_price) VALUES (?,?)",[name,price]);
    for(const slot of slots)await db.execute("INSERT IGNORE INTO service_slots(slot_label) VALUES (?)",[slot]);
    await db.execute("INSERT IGNORE INTO mechanics(id,name,phone,specialty,is_available) VALUES (?,?,?,?,1)",["MEC-1","Ravi Kumar","9811100001","Engine & Transmission"]);
    await db.execute("INSERT IGNORE INTO mechanics(id,name,phone,specialty,is_available) VALUES (?,?,?,?,1)",["MEC-2","Sneha Patil","9811100002","Brakes & Suspension"]);
    await db.execute("INSERT IGNORE INTO mechanics(id,name,phone,specialty,is_available) VALUES (?,?,?,?,1)",["MEC-3","Arjun Mehta","9811100003","Electrical & Diagnostics"]);
    await db.execute("INSERT IGNORE INTO mechanics(id,name,phone,specialty,is_available) VALUES (?,?,?,?,1)",["MEC-4","Priya Nair","9811100004","General Service & Tyres"]);

    let productIndex=1;
    for(const [brand,model,cc] of motorcycles){
        const [[brandRow]]=await db.execute("SELECT id FROM brands WHERE name=?",[brand]);
        const [[modelRow]]=await db.execute("SELECT id FROM motorcycles WHERE brand_id=? AND model_name=?",[brandRow.id,model]);
        const category=categories[(productIndex-1)%categories.length];
        const [[categoryRow]]=await db.execute("SELECT id FROM categories WHERE name=?",[category]);
        const price=35+(productIndex*137)%2200;
        const productId=`PRD-${String(productIndex).padStart(4,"0")}`;
        const sku=`AC-${brand.slice(0,2).toUpperCase()}-${String(productIndex).padStart(4,"0")}`;
        await db.execute(
            `INSERT IGNORE INTO products(id,sku,name,brand_id,category_id,price_inr,description,specifications,image_url,mrp,is_combo,year_range)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
            [productId,sku,`${brand} ${model} Genuine ${category} Spare Part`,brandRow.id,categoryRow.id,price,`Genuine replacement compatible with ${brand} ${model}.`,JSON.stringify({Brand:brand,Model:model}),`/api/part-image/${productId}`,Math.round(price*1.15),0,"2018-2026"]
        );
        await db.execute("INSERT IGNORE INTO inventory(product_id,stock_qty) VALUES (?,?)",[productId,10+(productIndex%18)]);
        await db.execute("INSERT IGNORE INTO product_compatibility(product_id,motorcycle_id) VALUES (?,?)",[productId,modelRow.id]);
        productIndex++;
    }

    if(seedDemoData) {
        const demoEmail=String(process.env.DEMO_CUSTOMER_EMAIL).trim().toLowerCase();
        const [[customer]]=await db.execute("SELECT id,email FROM users WHERE email=?",[demoEmail]);
        const [[product]]=await db.execute("SELECT id,name,price_inr FROM products WHERE id='PRD-0001'");
        await db.execute(
            `INSERT IGNORE INTO orders(id,user_id,customer_name,email,phone,delivery_address,delivery_option,payment_method,payment_status,subtotal,delivery_charge,gst_amount,total_amount,status)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            ["ORD-2026-1001",customer.id,"AutoCare Demo Customer",customer.email,String(process.env.DEMO_CUSTOMER_PHONE),"Demo Address","Standard","COD","Pending",product.price_inr,0,Math.round(product.price_inr*.18),Math.round(product.price_inr*1.18),"Confirmed"]
        );
        await db.execute("INSERT IGNORE INTO order_items(order_id,product_id,product_name,quantity,unit_price) VALUES (?,?,?,?,?)",[ "ORD-2026-1001",product.id,product.name,1,product.price_inr]);
        await db.execute(
            "INSERT INTO order_status_history(order_id,status) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM order_status_history WHERE order_id=? AND status=?)",
            ["ORD-2026-1001","Confirmed","ORD-2026-1001","Confirmed"]
        );
        await db.execute(
            `INSERT IGNORE INTO service_bookings(id,user_id,customer_name,phone,email,brand,model,registration_number,service_type,preferred_date,time_slot,address,pickup_drop,mechanic_id,mechanic_name,estimated_completion,status)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            ["BK-2026-1001",customer.id,"AutoCare Demo Customer",String(process.env.DEMO_CUSTOMER_PHONE),customer.email,"Royal Enfield","Classic 350","DEMO-0001","General Service","2026-12-15","09:00 AM - 11:00 AM","Demo Address",1,"MEC-1","Ravi Kumar","2026-12-15","Service In Progress"]
        );
        for(const status of ["Booking Received","Confirmed","Mechanic Assigned","Bike Picked Up/Received","Service In Progress"]){
            await db.execute(
                "INSERT INTO booking_status_history(booking_id,status) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM booking_status_history WHERE booking_id=? AND status=?)",
                ["BK-2026-1001",status,"BK-2026-1001",status]
            );
        }
    }
    console.log(`Seeded ${brands.length} brands, ${motorcycles.length} motorcycles, and ${motorcycles.length} products.`);
}

if(require.main===module){
    seed().then(()=>closePool()).then(()=>process.exit(0)).catch(err=>{console.error("Seed failed:",err.message);process.exit(1);});
}

module.exports={seed};
