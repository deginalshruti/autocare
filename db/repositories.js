const { getPool } = require("./pool");

function id(prefix, length = 6) {
    const random = Math.floor(100000 + Math.random() * 900000).toString();
    return `${prefix}-${random}`;
}

function parseJson(value, fallback) {
    if (!value) return fallback;
    if (typeof value === "object") return value;
    try { return JSON.parse(value); } catch { return fallback; }
}

function mapProduct(row) {
    let compatibleModels = [];
    if (typeof row.compatibleModels === "string") {
        compatibleModels = row.compatibleModels ? row.compatibleModels.split("||").filter(Boolean) : [];
    } else {
        compatibleModels = parseJson(row.compatibleModels, []);
    }
    return {
        id: row.id,
        sku: row.sku,
        name: row.name,
        brand: row.brand,
        compatibleModels,
        category: row.category,
        mrp: row.mrp == null ? undefined : Number(row.mrp),
        price: Number(row.price),
        stock: Number(row.stock || 0),
        availability: Number(row.stock || 0) > 0 ? "In Stock" : "Out of Stock",
        image: row.image_url || `/api/part-image/${row.id}`,
        description: row.description || "",
        specifications: parseJson(row.specifications, {}),
        isCombo: Boolean(row.is_combo),
        yearRange: row.year_range || "2018-2026"
    };
}

const ORDER_STAGES = ["Order Placed", "Confirmed", "Packed", "Shipped", "Out for Delivery", "Delivered", "Cancelled"];
const SERVICE_STAGES = ["Booking Received", "Confirmed", "Mechanic Assigned", "Bike Picked Up/Received", "Service In Progress", "Service Completed", "Ready for Delivery/Collection", "Delivered", "Cancelled"];

async function getMeta() {
    const db = getPool();
    const [brands] = await db.query("SELECT id,name,logo_url AS logoUrl FROM brands ORDER BY name");
    const [motorcycles] = await db.query(
        `SELECT m.id,m.model_name AS model,m.engine_cc AS cc,m.image_url AS image,b.name AS brand
         FROM motorcycles m JOIN brands b ON b.id=m.brand_id ORDER BY b.name,m.model_name`
    );
    const [categories] = await db.query("SELECT name FROM categories ORDER BY name");
    const [serviceTypes] = await db.query("SELECT name,base_price AS basePrice FROM service_types ORDER BY name");
    const [serviceSlots] = await db.query("SELECT slot_label AS slot FROM service_slots ORDER BY id");
    const [mechanics] = await db.query("SELECT id,name,phone,specialty,is_available AS isAvailable FROM mechanics ORDER BY name");
    return {
        brands,
        motorcycles,
        categories: categories.map(r => r.name),
        serviceTypes: serviceTypes.map(r => r.name),
        serviceSlots: serviceSlots.map(r => r.slot),
        mechanics,
        orderStages: ORDER_STAGES,
        serviceStages: SERVICE_STAGES
    };
}

async function getMotorcycles(brand, q) {
    const db = getPool();
    let sql = `SELECT m.id,m.model_name AS model,m.engine_cc AS cc,m.image_url AS image,b.name AS brand
               FROM motorcycles m JOIN brands b ON b.id=m.brand_id WHERE 1=1`;
    const params = [];
    if (brand) { sql += " AND b.name=?"; params.push(brand); }
    if (q) { sql += " AND (b.name LIKE ? OR m.model_name LIKE ?)"; params.push(`%${q}%`, `%${q}%`); }
    sql += " ORDER BY b.name,m.model_name";
    const [rows] = await db.execute(sql, params);
    return rows;
}

async function getUserByEmail(email) {
    const [rows] = await getPool().execute(
        `SELECT id,full_name AS fullName,email,phone,password_hash AS passwordHash,
                role,email_verified AS emailVerified,created_at AS createdAt
         FROM users WHERE email=? LIMIT 1`, [email]
    );
    return rows[0] || null;
}

async function getUserById(userId) {
    const [rows] = await getPool().execute(
        `SELECT id,full_name AS fullName,email,phone,password_hash AS passwordHash,
                role,email_verified AS emailVerified,created_at AS createdAt
         FROM users WHERE id=? LIMIT 1`, [userId]
    );
    return rows[0] || null;
}

async function createUser({ fullName, email, phone, passwordHash, role = "customer" }) {
    const userId = id("USR");
    await getPool().execute(
        `INSERT INTO users (id,full_name,email,phone,password_hash,role,email_verified)
         VALUES (?,?,?,?,?,?,0)`,
        [userId, fullName, email, phone, passwordHash, role]
    );
    return getUserById(userId);
}

async function updateUserProfile(userId, fullName, phone) {
    await getPool().execute("UPDATE users SET full_name=?,phone=? WHERE id=?", [fullName, phone, userId]);
    return getUserById(userId);
}

async function setUserPassword(userId, passwordHash) {
    await getPool().execute("UPDATE users SET password_hash=? WHERE id=?", [passwordHash, userId]);
}

async function setResetToken(email, resetTokenHash) {
    await getPool().execute(
        "UPDATE users SET reset_token=?,reset_token_expires_at=DATE_ADD(NOW(),INTERVAL 30 MINUTE) WHERE email=?",
        [resetTokenHash, email]
    );
}

async function clearResetToken(email) {
    await getPool().execute("UPDATE users SET reset_token=NULL,reset_token_expires_at=NULL WHERE email=?", [email]);
}

async function resetPassword(email, resetTokenHash, passwordHash) {
    const [result] = await getPool().execute(
        `UPDATE users SET password_hash=?,reset_token=NULL,reset_token_expires_at=NULL
         WHERE email=? AND reset_token=? AND reset_token_expires_at>NOW()`,
        [passwordHash, email, resetTokenHash]
    );
    return result.affectedRows === 1;
}

async function setEmailVerified(userId) {
    await getPool().execute("UPDATE users SET email_verified=1 WHERE id=?", [userId]);
}

async function getProducts(filters = {}) {
    let sql = `SELECT p.id,p.sku,p.name,p.price_inr AS price,p.description,p.specifications,p.image_url,
                      b.name AS brand,c.name AS category,COALESCE(i.stock_qty,0) AS stock,
                      p.mrp,p.is_combo,p.year_range,
                      GROUP_CONCAT(DISTINCT m.model_name SEPARATOR '||') AS compatibleModels
               FROM products p
               JOIN brands b ON b.id=p.brand_id
               JOIN categories c ON c.id=p.category_id
               LEFT JOIN inventory i ON i.product_id=p.id
               LEFT JOIN product_compatibility pc ON pc.product_id=p.id
               LEFT JOIN motorcycles m ON m.id=pc.motorcycle_id
               WHERE 1=1`;
    const params = [];
    if (filters.brand) { sql += " AND b.name=?"; params.push(filters.brand); }
    if (filters.category) { sql += " AND c.name=?"; params.push(filters.category); }
    if (filters.model) { sql += " AND m.model_name=?"; params.push(filters.model); }
    if (filters.maxPrice) { sql += " AND p.price_inr<=?"; params.push(Number(filters.maxPrice)); }
    if (filters.combo === true || filters.combo === "true") sql += " AND p.is_combo=1";
    if (filters.q) {
        sql += " AND (p.name LIKE ? OR p.sku LIKE ? OR p.description LIKE ?)";
        params.push(`%${filters.q}%`,`%${filters.q}%`,`%${filters.q}%`);
    }
    sql += " GROUP BY p.id,p.sku,p.name,p.price_inr,p.description,p.specifications,p.image_url,p.mrp,p.is_combo,p.year_range,b.name,c.name,i.stock_qty,p.created_at";
    const sortOrders = {
        price_asc: "p.price_inr ASC,p.name ASC",
        price_desc: "p.price_inr DESC,p.name ASC",
        name_asc: "p.name ASC",
        newest: "p.created_at DESC"
    };
    sql += ` ORDER BY ${sortOrders[filters.sort] || sortOrders.newest}`;
    const [rows] = await getPool().execute(sql, params);
    return rows.map(mapProduct);
}

async function getProductById(productId) {
    const products = await getProducts({});
    return products.find(p => p.id === productId) || null;
}

async function createProduct({ name, brand, model, category, price, stock, description }) {
    const db = getPool();
    const productId = id("PRD");
    const sku = `AC-${brand.slice(0,2).toUpperCase()}-${Math.floor(1000 + Math.random()*9000)}`;
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const [[brandRow]] = await connection.execute("SELECT id FROM brands WHERE name=?", [brand]);
        let brandId;
        if (brandRow) brandId = brandRow.id;
        else {
            const [result] = await connection.execute("INSERT INTO brands(name) VALUES (?)",[brand]);
            brandId = result.insertId;
        }
        const [[categoryRow]] = await connection.execute("SELECT id FROM categories WHERE name=?", [category]);
        let categoryId;
        if (categoryRow) categoryId = categoryRow.id;
        else {
            const [result] = await connection.execute("INSERT INTO categories(name) VALUES (?)",[category]);
            categoryId = result.insertId;
        }
        await connection.execute(
            `INSERT INTO products(id,sku,name,brand_id,category_id,price_inr,description,specifications,image_url)
             VALUES (?,?,?,?,?,?,?,?,?)`,
            [productId,sku,name,brandId,categoryId,Number(price),description || "",JSON.stringify({Brand:brand,Model:model}),"/api/part-image/"+productId]
        );
        await connection.execute("INSERT INTO inventory(product_id,stock_qty) VALUES (?,?)",[productId,Number(stock||10)]);
        const [[motorcycle]] = await connection.execute(
            "SELECT id FROM motorcycles WHERE brand_id=? AND model_name=? LIMIT 1",[brandId,model]
        );
        if (motorcycle) await connection.execute("INSERT IGNORE INTO product_compatibility(product_id,motorcycle_id) VALUES (?,?)",[productId,motorcycle.id]);
        await connection.commit();
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally {
        connection.release();
    }
    return getProductById(productId);
}

async function getCart(userId) {
    const [rows] = await getPool().execute(
        `SELECT ci.product_id AS productId,p.name,p.price_inr AS price,
                ci.quantity AS qty,COALESCE(i.stock_qty,0) AS stock,p.image_url AS image
         FROM cart_items ci
         JOIN products p ON p.id=ci.product_id
         LEFT JOIN inventory i ON i.product_id=p.id
         WHERE ci.user_id=? ORDER BY ci.created_at DESC`, [userId]
    );
    return rows.map(r => ({...r,price:Number(r.price),qty:Number(r.qty),stock:Number(r.stock),image:r.image||"/api/part-image/"+r.productId}));
}

async function replaceCart(userId, items) {
    if (!Array.isArray(items)) {
        throw Object.assign(new Error("Cart items must be provided as a list."), { statusCode: 400 });
    }
    const db = getPool();
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        const quantities = new Map();
        for (const item of items) {
            const productId = String(item?.productId || "").trim();
            const qty = Number(item?.qty || item?.quantity);
            if (!productId || !Number.isInteger(qty) || qty < 1 || qty > 99) {
                throw Object.assign(new Error("Each cart item needs a product ID and a whole-number quantity from 1 to 99."), { statusCode: 400 });
            }
            const combinedQuantity=(quantities.get(productId)||0)+qty;
            if(combinedQuantity>99)throw Object.assign(new Error("The combined quantity for a product cannot exceed 99."),{statusCode:400});
            quantities.set(productId,combinedQuantity);
        }
        for (const [productId, qty] of quantities) {
            const [[product]] = await connection.execute(
                `SELECT p.id,COALESCE(i.stock_qty,0) AS stock
                 FROM products p LEFT JOIN inventory i ON i.product_id=p.id
                 WHERE p.id=? FOR UPDATE`,
                [productId]
            );
            if (!product) throw Object.assign(new Error("A cart item is no longer available."), { statusCode: 404 });
            if (qty > Number(product.stock)) {
                throw Object.assign(new Error(`Only ${product.stock} unit(s) are currently available.`), { statusCode: 400 });
            }
        }
        await connection.execute("DELETE FROM cart_items WHERE user_id=?", [userId]);
        for (const [productId, qty] of quantities) {
            await connection.execute(
                `INSERT INTO cart_items(id,user_id,product_id,quantity) VALUES (?,?,?,?)`,
                [id("CRT"),userId,productId,qty]
            );
        }
        await connection.commit();
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally {
        connection.release();
    }
    return getCart(userId);
}

async function getOrders(userId, isAdmin) {
    const db = getPool();
    let sql = `SELECT * FROM orders`;
    const params = [];
    if (!isAdmin) { sql += " WHERE user_id=?"; params.push(userId); }
    sql += " ORDER BY created_at DESC";
    const [orders] = await db.execute(sql, params);
    for (const order of orders) {
        const [items] = await db.execute(
            "SELECT product_id AS productId,product_name AS name,quantity AS qty,unit_price AS price FROM order_items WHERE order_id=?",
            [order.id]
        );
        const [history] = await db.execute(
            "SELECT id,status,changed_at AS changedAt FROM order_status_history WHERE order_id=? ORDER BY id",
            [order.id]
        );
        Object.assign(order, {
            customerName: order.customer_name,
            deliveryAddress: order.delivery_address,
            deliveryOption: order.delivery_option,
            paymentMethod: order.payment_method,
            paymentStatus: order.payment_status,
            total: Number(order.total_amount),
            subtotal: Number(order.subtotal),
            deliveryCharge: Number(order.delivery_charge),
            gstAmount: Number(order.gst_amount),
            address: order.delivery_address,
            createdAt: order.created_at,
            items: items.map(i => ({...i,qty:Number(i.qty),price:Number(i.price)})),
            history: history
        });
    }
    return orders;
}

async function getOrderById(orderId) {
    const [rows] = await getPool().execute("SELECT * FROM orders WHERE id=?",[orderId]);
    if (!rows[0]) return null;
    const all = await getOrders(null, true);
    return all.find(o => o.id === orderId) || null;
}

async function createOrder(user, body) {
    const db = getPool();
    const connection = await db.getConnection();
    const orderId = `ORD-2026-${String(Math.floor(1000+Math.random()*9000))}`;
    try {
        await connection.beginTransaction();
        const paymentMethod = normalizePayment(body.paymentMethod);
        const deliveryOption = body.deliveryOption || "Standard";
        const customerName=typeof body.customerName==="string"?body.customerName.trim():"";
        const phone=String(body.phone||"").trim();
        const deliveryAddress=typeof (body.deliveryAddress||body.address)==="string"?String(body.deliveryAddress||body.address).trim():"";
        if (!["Standard", "Express"].includes(deliveryOption)) {
            throw Object.assign(new Error("Choose a supported delivery option."), { statusCode: 400 });
        }
        if (customerName.length<2||customerName.length>120||! /^\d{10}$/.test(phone)||!deliveryAddress||
            !Array.isArray(body.items)||body.items.length===0||body.items.length>50) {
            throw Object.assign(new Error("Customer details, delivery address, and cart items are required."), { statusCode: 400 });
        }
        let subtotal = 0;
        const verifiedItems = [];
        for (const item of body.items) {
            if(!item||typeof item!=="object"||Array.isArray(item)) {
                throw Object.assign(new Error("Each order item must be a valid product and quantity."),{statusCode:400});
            }
            const [[product]] = await connection.execute(
                `SELECT p.id,p.name,p.price_inr AS price,COALESCE(i.stock_qty,0) AS stock
                 FROM products p LEFT JOIN inventory i ON i.product_id=p.id
                 WHERE p.id=? FOR UPDATE`, [item.productId]
            );
            if (!product) throw Object.assign(new Error(`Product ${item.productId} not found.`),{statusCode:404});
            const qty = Number(item.qty || item.quantity);
            if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
                throw Object.assign(new Error("Each order quantity must be a whole number from 1 to 99."), { statusCode: 400 });
            }
            if (qty > product.stock) throw Object.assign(new Error(`Insufficient stock for "${product.name}". Available: ${product.stock}.`),{statusCode:400});
            await connection.execute("UPDATE inventory SET stock_qty=stock_qty-? WHERE product_id=?",[qty,product.id]);
            subtotal += Number(product.price)*qty;
            verifiedItems.push({productId:product.id,name:product.name,quantity:qty,unitPrice:Number(product.price)});
        }
        const deliveryCharge = deliveryOption==="Express"?149:(subtotal>=999?0:79);
        const gstAmount = Math.round(subtotal*0.18);
        const totalAmount = subtotal+deliveryCharge+gstAmount;
        await connection.execute(
            `INSERT INTO orders(id,user_id,customer_name,email,phone,delivery_address,delivery_option,payment_method,payment_status,subtotal,delivery_charge,gst_amount,total_amount,status)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [orderId,user.id,customerName,user.email,phone,deliveryAddress,deliveryOption,paymentMethod,"Pending",subtotal,deliveryCharge,gstAmount,totalAmount,"Order Placed"]
        );
        for (const item of verifiedItems) await connection.execute(
            "INSERT INTO order_items(order_id,product_id,product_name,quantity,unit_price) VALUES (?,?,?,?,?)",
            [orderId,item.productId,item.name,item.quantity,item.unitPrice]
        );
        await connection.execute("INSERT INTO order_status_history(order_id,status) VALUES (?,?)",[orderId,"Order Placed"]);
        await connection.commit();
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally {
        connection.release();
    }
    return getOrderById(orderId);
}

function normalizePayment(method) {
    const normalized=String(method||"COD").trim().toLowerCase();
    if (normalized==="cod"||normalized==="cash on delivery") return "COD";
    throw Object.assign(new Error("Online payment is not available yet. Choose Cash on Delivery."),{statusCode:400});
}

async function cancelOrder(orderId,userId,isAdmin) {
    const connection = await getPool().getConnection();
    let transition = { statusChanged: false, previousStatus: null, historyId: null };
    try {
        await connection.beginTransaction();
        const [rows] = await connection.execute(
            "SELECT * FROM orders WHERE id=? AND (?=1 OR user_id=?) FOR UPDATE",
            [orderId,isAdmin?1:0,userId]
        );
        if (!rows[0]) {
            await connection.rollback();
            return null;
        }
        if (rows[0].status !== "Cancelled") {
            if (["Shipped","Out for Delivery","Delivered"].includes(rows[0].status)) {
                throw Object.assign(new Error(`Order cannot be cancelled once it is "${rows[0].status}".`),{statusCode:400});
            }
            await connection.execute("UPDATE orders SET status='Cancelled' WHERE id=?",[orderId]);
            const [history] = await connection.execute("INSERT INTO order_status_history(order_id,status) VALUES (?,?)",[orderId,"Cancelled"]);
            const [items] = await connection.execute("SELECT product_id,quantity FROM order_items WHERE order_id=?",[orderId]);
            for (const item of items) await connection.execute("UPDATE inventory SET stock_qty=stock_qty+? WHERE product_id=?",[item.quantity,item.product_id]);
            transition = { statusChanged: true, previousStatus: rows[0].status, historyId: history.insertId };
        }
        await connection.commit();
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally { connection.release(); }
    return { ...transition, order: await getOrderById(orderId) };
}

async function updateOrderStatus(orderId,status) {
    if (!ORDER_STAGES.includes(status)) {
        throw Object.assign(new Error("Unsupported order status."),{statusCode:400});
    }
    const connection = await getPool().getConnection();
    let transition = { statusChanged: false, previousStatus: null, historyId: null };
    try {
        await connection.beginTransaction();
        const [rows] = await connection.execute("SELECT status FROM orders WHERE id=? FOR UPDATE",[orderId]);
        if (!rows[0]) {
            await connection.rollback();
            return null;
        }
        if (rows[0].status !== status) {
            await connection.execute("UPDATE orders SET status=? WHERE id=?",[status,orderId]);
            const [history] = await connection.execute("INSERT INTO order_status_history(order_id,status) VALUES (?,?)",[orderId,status]);
            transition = { statusChanged: true, previousStatus: rows[0].status, historyId: history.insertId };
        }
        await connection.commit();
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally { connection.release(); }
    return { ...transition, order: await getOrderById(orderId) };
}

async function getBookings(userId,isAdmin) {
    const db=getPool();
    let sql="SELECT * FROM service_bookings";
    const params=[];
    if(!isAdmin){sql+=" WHERE user_id=?";params.push(userId);}
    sql+=" ORDER BY created_at DESC";
    const [rows]=await db.execute(sql,params);
    for(const booking of rows){
        const [history]=await db.execute("SELECT id,status,changed_at AS changedAt FROM booking_status_history WHERE booking_id=? ORDER BY id",[booking.id]);
        Object.assign(booking,{customerName:booking.customer_name,registrationNumber:booking.registration_number,serviceType:booking.service_type,serviceDescription:booking.service_description,preferredDate:booking.preferred_date,timeSlot:booking.time_slot,pickupDrop:Boolean(booking.pickup_drop),mechanicId:booking.mechanic_id,mechanicName:booking.mechanic_name,mechanic:booking.mechanic_name,estimatedCompletion:booking.estimated_completion,createdAt:booking.created_at,history});
    }
    return rows;
}

async function getBookingById(bookingId) {
    const [rows]=await getPool().execute("SELECT * FROM service_bookings WHERE id=?",[bookingId]);
    if(!rows[0])return null;
    const all=await getBookings(null,true);
    return all.find(b=>b.id===rows[0].id)||null;
}

async function createBooking(user,body) {
    const db=getPool();
    const bookingId=id("BK");
    const connection=await db.getConnection();
    try {
        await connection.beginTransaction();
        const [conflicts]=await connection.execute("SELECT id FROM service_bookings WHERE preferred_date=? AND time_slot=? AND status<>? LIMIT 1",[body.preferredDate,body.timeSlot,"Cancelled"]);
        if(conflicts.length)throw Object.assign(new Error(`The time slot "${body.timeSlot}" on ${body.preferredDate} is already booked. Please choose another slot.`),{statusCode:409});
        await connection.execute(
            `INSERT INTO service_bookings(id,user_id,customer_name,phone,email,brand,model,registration_number,service_type,service_description,preferred_date,time_slot,address,pickup_drop,mechanic_id,mechanic_name,estimated_completion,status)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [bookingId,user.id,body.customerName.trim(),body.phone.trim(),user.email,body.brand,body.model,body.registrationNumber.trim().toUpperCase(),body.serviceType,body.serviceDescription||"",body.preferredDate,body.timeSlot,body.address.trim(),Boolean(body.pickupDrop)?1:0,null,"Unassigned",body.estimatedCompletion||body.preferredDate,"Booking Received"]
        );
        await connection.execute("INSERT INTO booking_status_history(booking_id,status) VALUES (?,?)",[bookingId,"Booking Received"]);
        await connection.commit();
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally { connection.release(); }
    return getBookingById(bookingId);
}

async function updateBooking(bookingId,body) {
    body=body||{};
    const statusProvided=Object.prototype.hasOwnProperty.call(body,"status");
    if(statusProvided&&!SERVICE_STAGES.includes(body.status)){
        throw Object.assign(new Error("Unsupported service booking status."),{statusCode:400});
    }
    const mechanicProvided=Object.prototype.hasOwnProperty.call(body,"mechanicId")||Object.prototype.hasOwnProperty.call(body,"mechanic");
    const connection=await getPool().getConnection();
    let transition={statusChanged:false,previousStatus:null,historyId:null,mechanicChanged:false};
    try {
        await connection.beginTransaction();
        const [rows]=await connection.execute("SELECT * FROM service_bookings WHERE id=? FOR UPDATE",[bookingId]);
        if(!rows[0]){
            await connection.rollback();
            return null;
        }
        const booking=rows[0];
        let mechanicId=booking.mechanic_id;
        let mechanicName=booking.mechanic_name;
        if(mechanicProvided){
            const selection=body.mechanicId!==undefined?body.mechanicId:body.mechanic;
            if(selection===null||selection===""||selection==="Unassigned"){
                mechanicId=null;
                mechanicName="Unassigned";
            }else{
                const [mechanics]=await connection.execute("SELECT id,name FROM mechanics WHERE id=? OR name=? LIMIT 1",[selection,selection]);
                if(!mechanics[0])throw Object.assign(new Error("Select a valid mechanic."),{statusCode:400});
                mechanicId=mechanics[0].id;
                mechanicName=mechanics[0].name;
            }
            transition.mechanicChanged=String(mechanicId||"")!==String(booking.mechanic_id||"")||mechanicName!==booking.mechanic_name;
            if(transition.mechanicChanged){
                await connection.execute("UPDATE service_bookings SET mechanic_id=?,mechanic_name=? WHERE id=?",[mechanicId,mechanicName,bookingId]);
            }
        }

        let nextStatus=statusProvided?body.status:booking.status;
        if(!statusProvided&&mechanicProvided&&mechanicId&&SERVICE_STAGES.indexOf(booking.status)<SERVICE_STAGES.indexOf("Mechanic Assigned")){
            nextStatus="Mechanic Assigned";
        }
        if(nextStatus!==booking.status){
            await connection.execute("UPDATE service_bookings SET status=? WHERE id=?",[nextStatus,bookingId]);
            const [history]=await connection.execute("INSERT INTO booking_status_history(booking_id,status) VALUES (?,?)",[bookingId,nextStatus]);
            transition={...transition,statusChanged:true,previousStatus:booking.status,historyId:history.insertId};
        }
        await connection.commit();
    } catch(err) {
        await connection.rollback();
        throw err;
    } finally { connection.release(); }
    return { ...transition, booking: await getBookingById(bookingId) };
}

async function getFeedback() {
    const [rows]=await getPool().execute(
        `SELECT f.id,f.reference_id AS referenceId,f.reference_type AS referenceType,f.customer_name AS customerName,
                f.rating,f.comment,f.created_at AS createdAt
         FROM feedback f ORDER BY f.created_at DESC`
    );
    return rows;
}

async function createFeedback(user,referenceId,rating,comment) {
    const [existing]=await getPool().execute("SELECT id FROM feedback WHERE user_id=? AND reference_id=? LIMIT 1",[user.id,referenceId]);
    if(existing.length)throw Object.assign(new Error("You have already submitted feedback for this reference ID."),{statusCode:409});
    const booking=await getBookingById(referenceId);
    const order=await getOrderById(referenceId);
    if(booking){
        if(!["Service Completed","Ready for Delivery/Collection","Delivered","Ready for Delivery","Completed"].includes(booking.status))throw Object.assign(new Error(`Feedback can only be submitted after service completion. Current status: "${booking.status}".`),{statusCode:400});
    }else if(order){
        if(order.status!=="Delivered")throw Object.assign(new Error(`Feedback can only be submitted after order delivery. Current status: "${order.status}".`),{statusCode:400});
    }else throw Object.assign(new Error(`No booking or order found with ID "${referenceId}".`),{statusCode:404});
    const feedbackId=id("FB");
    await getPool().execute(
        `INSERT INTO feedback(id,user_id,reference_id,reference_type,customer_name,rating,comment)
         VALUES (?,?,?,?,?,?,?)`,
        [feedbackId,user.id,referenceId,booking?"service":"product",user.fullName,rating,comment]
    );
    const [rows]=await getPool().execute("SELECT * FROM feedback WHERE id=?",[feedbackId]);
    return rows[0];
}

async function getWishlist(userId) {
    const [rows]=await getPool().execute(
        `SELECT w.id,w.product_id AS productId,p.name,p.price_inr AS price,p.image_url AS image,w.created_at AS createdAt
         FROM wishlists w JOIN products p ON p.id=w.product_id WHERE w.user_id=? ORDER BY w.created_at DESC`,[userId]
    );
    return rows.map(r=>({...r,price:Number(r.price)}));
}

async function addWishlist(userId,productId) {
    await getPool().execute("INSERT IGNORE INTO wishlists(id,user_id,product_id) VALUES (?,?,?)",[id("WL"),userId,productId]);
    return getWishlist(userId);
}

async function removeWishlist(userId,productId) {
    await getPool().execute("DELETE FROM wishlists WHERE user_id=? AND product_id=?",[userId,productId]);
    return getWishlist(userId);
}

async function getVehicles(userId) {
    const [rows]=await getPool().execute("SELECT id,type,brand,model,registration_number AS registrationNumber,year,created_at AS createdAt FROM vehicles WHERE user_id=? ORDER BY created_at DESC",[userId]);
    return rows;
}

async function addVehicle(userId,vehicle) {
    const vehicleId=id("VEH");
    await getPool().execute(
        "INSERT INTO vehicles(id,user_id,type,brand,model,registration_number,year) VALUES (?,?,?,?,?,?,?)",
        [vehicleId,userId,vehicle.type||"Motorcycle",vehicle.brand||null,vehicle.model,vehicle.registrationNumber,vehicle.year||null]
    );
    return getVehicles(userId);
}

async function deleteVehicle(userId,vehicleId) {
    await getPool().execute("DELETE FROM vehicles WHERE id=? AND user_id=?",[vehicleId,userId]);
    return getVehicles(userId);
}

async function getAddresses(userId) {
    const [rows]=await getPool().execute("SELECT id,full_address AS fullAddress,city,pincode FROM addresses WHERE user_id=?",[userId]);
    return rows;
}

async function getCustomers() {
    const [rows] = await getPool().execute(
        `SELECT id,full_name AS fullName,email,phone,role,email_verified AS emailVerified,created_at AS createdAt
         FROM users WHERE role='customer' ORDER BY created_at DESC`
    );
    return rows.map(r=>({...r,emailVerified:Boolean(r.emailVerified)}));
}

async function addAddress(userId,address) {
    const [result]=await getPool().execute(
        "INSERT INTO addresses(user_id,full_address,city,pincode) VALUES (?,?,?,?)",
        [userId,address.fullAddress,address.city,address.pincode]
    );
    return {id:result.insertId,...address};
}

module.exports = {
    getMeta,getMotorcycles,getUserByEmail,getUserById,createUser,updateUserProfile,setUserPassword,setResetToken,clearResetToken,resetPassword,setEmailVerified,
    getProducts,getProductById,createProduct,getCart,replaceCart,getOrders,getOrderById,createOrder,cancelOrder,updateOrderStatus,
    getBookings,getBookingById,createBooking,updateBooking,getFeedback,createFeedback,getWishlist,addWishlist,removeWishlist,
    getVehicles,addVehicle,deleteVehicle,getAddresses,addAddress,getCustomers,normalizePayment
};
