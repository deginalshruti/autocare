require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const db = require("./db/index");
const { initDatabase } = require("./db/migrate");
const notification = require("./services/notifications");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET;
const motorcycleImageAssets = new Map([
    ["bajaj|dominar 400", "bajaj-dominar-400.jpg"],
    ["bajaj|pulsar ns200", "bajaj-pulsar-ns200.jpg"],
    ["hero|splendor plus", "hero-splendor-plus.jpg"],
    ["hero|xtreme 160r", "hero-xtreme-160r.jpg"],
    ["honda|activa", "honda-activa.jpg"],
    ["honda|shine 125", "honda-unicorn.jpg"],
    ["ktm|duke 200", "ktm-duke-200.jpg"],
    ["ktm|duke 390", "ktm-duke-390.jpg"],
    ["ktm|rc 200", "ktm-rc-200.jpg"],
    ["mahindra|centuro", "mahindra-centuro.jpg"],
    ["mahindra|mojo 300", "mahindra-mojo-300.jpg"],
    ["royal enfield|bullet 350", "royal-enfield-bullet-350.jpg"],
    ["royal enfield|classic 350", "royal-enfield-classic-350.jpg"],
    ["royal enfield|hunter 350", "royal-enfield-hunter-350.png"],
    ["suzuki|access 125", "suzuki-access-125.jpg"],
    ["suzuki|gixxer sf", "suzuki-gixxer-sf.jpg"],
    ["tvs|apache rtr 160", "tvs-apache-rtr-160.jpg"],
    ["tvs|raider 125", "tvs-raider-125.jpg"],
    ["yamaha|mt 15", "yamaha-mt-15.jpg"],
    ["yamaha|r15", "yamaha-r15.jpg"]
]);

function normalizeBikePart(value) {
    return String(value || "").trim().toLowerCase().replace(/[\s_-]+/g, " ");
}

function motorcycleImageAsset(brand, model) {
    const normalizedBrand = normalizeBikePart(brand);
    const normalizedModel = normalizeBikePart(model);
    const exact = motorcycleImageAssets.get(`${normalizedBrand}|${normalizedModel}`);
    if (exact) return exact;

    for (const [key, fileName] of motorcycleImageAssets) {
        if (key.startsWith(`${normalizedBrand}|`)) return fileName;
    }

    if (/activa|access|scooter|scooty/.test(normalizedModel)) return "honda-activa.jpg";
    if (/duke|gixxer|mt 15|r15|rc|sport/.test(normalizedModel)) return "yamaha-r15.jpg";
    return "hero-splendor-plus.jpg";
}

function productImageAsset(product) {
    const name = String(product?.name || "").toLowerCase();
    const category = String(product?.category || "").toLowerCase();
    const description = String(product?.description || "").toLowerCase();
    const details = `${name} ${category} ${description}`;

    if (/service combo|combo pack|overhaul combo/.test(details)) return "motorcycle-parts-assortment.jpg";
    if (/inner[\s-]?tube/.test(details)) return "bicycle-inner-tube.jpg";
    if (/spark[\s-]?plug[\s-]?cap|plug[\s-]?cap|cap.*spark[\s-]?plug/.test(details)) return "motorcycle-spark-plug-cap.jpg";
    if (/spark[\s-]?plug|ignition/.test(details)) return "motorcycle-spark-plug.jpg";
    if (/brake[\s-]*(caliper|bleeder)|caliper.*bleeder|nipple/.test(details)) return "motorcycle-fasteners.jpg";
    if (/brake/.test(details)) return "motorcycle-brake-pads.jpg";
    if (/chain|sprocket/.test(details)) return "motorcycle-chain.jpg";
    if (/gear[\s-]?(shift|change|lever)|shift lever/.test(details)) return "motorcycle-gear-lever.jpg";
    if (/nuts?[\s/&-]*bolts?|fasteners?|hardware|bolt|screw|washer/.test(details)) return "motorcycle-fasteners.jpg";
    if (/clutch[\s-]?cable|control cable/.test(details)) return "motorcycle-gear-lever.jpg";
    if (/clutch|transmission/.test(details)) return "clutch-disc.jpg";
    if (/tyre|tire/.test(details)) return "motorcycle-tyres.jpg";
    if (/battery|batteries/.test(details)) return "motorcycle-battery.jpg";
    if (/mirror/.test(details)) return "motorcycle-mirror.png";
    if (/filter/.test(details)) return "motorcycle-air-filter.jpg";
    if (/headlight|headlamp|light|indicator|lamp/.test(details)) return "motorcycle-headlight.jpg";
    if (/lubricant|engine oil|oil/.test(details)) return "motor-oil-bottle.jpg";
    if (/electrical|fuse/.test(details)) return "motorcycle-spark-plug.jpg";
    if (/engine/.test(details)) {
        return product?.id === "PRD-0013" ? "motorcycle-engine-component.jpg" : "motorcycle-engine-cutaway.jpg";
    }
    if (/accessor/.test(details)) return "motorcycle-parts-assortment.jpg";
    return "motorcycle-parts-assortment.jpg";
}

const allowedOrigins = new Set([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5500",
    "http://127.0.0.1:5500"
]);
for (const deploymentHost of [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) {
    if (deploymentHost) allowedOrigins.add(`https://${deploymentHost.replace(/^https?:\/\//, "")}`);
}
if (process.env.APP_BASE_URL) allowedOrigins.add(new URL(process.env.APP_BASE_URL).origin);

app.use(cors({
    origin: (origin, cb) => {
        if (!origin || allowedOrigins.has(origin)) return cb(null, true);
        cb(new Error("CORS origin not allowed"));
    },
    credentials:true,
    methods:["GET","POST","PUT","PATCH","DELETE","OPTIONS"],
    allowedHeaders:["Content-Type","Authorization"]
}));
app.use(express.json({limit:"1mb"}));
app.use((req,res,next)=>{
    let requestPath;
    try { requestPath=decodeURIComponent(req.path).replace(/\\/g,"/").toLowerCase(); }
    catch { return res.sendStatus(400); }
    const privatePrefixes=["/db/","/services/","/node_modules/","/.git/"];
    const privateFiles=new Set(["/db.json","/server.js","/package.json","/package-lock.json"]);
    if(privateFiles.has(requestPath)||privatePrefixes.some(prefix=>requestPath.startsWith(prefix))||requestPath.endsWith(".sql")) {
        return res.sendStatus(404);
    }
    next();
});
app.get("/favicon.ico",(req,res)=>res.sendFile(path.join(__dirname,"logo.webp")));
app.use(express.static(path.join(__dirname)));

function asyncRoute(fn) { return (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next); }

function parseCookies(req) {
    const cookies={};
    String(req.headers.cookie||"").split(";").forEach(part=>{
        const i=part.indexOf("=");
        if(i>=0)cookies[part.slice(0,i).trim()]=decodeURIComponent(part.slice(i+1).trim());
    });
    return cookies;
}

function setAuthCookie(res,token) {
    res.cookie("ac_token",token,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",maxAge:7*24*60*60*1000});
}

async function authenticateToken(req,res,next) {
    const auth=req.headers.authorization||"";
    const bearer=auth.startsWith("Bearer ") ? auth.slice(7) : null;
    const token=bearer||parseCookies(req).ac_token;
    if(!token)return res.status(401).json({error:"Authentication required. Please log in."});
    let payload;
    try{payload=jwt.verify(token,JWT_SECRET);}
    catch{return res.status(401).json({error:"Session expired or invalid."});}
    try {
        const user=await db.getUserById(payload.id);
        if(!user)return res.status(401).json({error:"Session expired or invalid."});
        if(!user.emailVerified)return res.status(403).json({error:"Please verify your email before using this account."});
        req.user={...payload,id:user.id,email:user.email,role:user.role,fullName:user.fullName};
        next();
    } catch(err) {
        next(err);
    }
}

function requireAdmin(req,res,next) {
    if(req.user?.role!=="admin")return res.status(403).json({error:"Administrator access required."});
    next();
}

function signUser(user) {
    return jwt.sign({id:user.id,email:user.email,role:user.role,fullName:user.full_name||user.fullName},JWT_SECRET,{expiresIn:"7d"});
}

function publicUser(user) {
    return {id:user.id,fullName:user.fullName||user.full_name,email:user.email,phone:user.phone,role:user.role,emailVerified:Boolean(user.emailVerified),createdAt:user.createdAt||user.created_at};
}

function validateJwtSecret() {
    if (!JWT_SECRET) {
        throw new Error("JWT_SECRET is required. Set it in the environment or local .env file.");
    }
    if (process.env.NODE_ENV === "production" && JWT_SECRET.length < 32) {
        throw new Error("Production requires a unique JWT_SECRET of at least 32 characters.");
    }
}

validateJwtSecret();

function isStrongPassword(password) {
    return typeof password==="string"&&password.length>=8&&/[A-Z]/.test(password)&&/[a-z]/.test(password)&&/\d/.test(password)&&/[^A-Za-z0-9]/.test(password);
}

app.get("/api/health",asyncRoute(async(req,res)=>{
    await db.testConnection();
    res.json({status:"ok",database:"connected",api:"available",port:PORT});
}));

app.get("/api/bike-image/:brand/:model",(req,res)=>{
    const brand=req.params.brand||"AutoCare";
    const model=req.params.model||"Motorcycle";
    const imageName=motorcycleImageAsset(brand,model);
    const imagePath=path.join(__dirname,"images","motorcycles",imageName);
    if(fs.existsSync(imagePath))return res.sendFile(imagePath);
    return res.sendFile(path.join(__dirname,"images","motorcycles","hero-splendor-plus.jpg"));
});

app.get("/api/part-image/:id",asyncRoute(async(req,res)=>{
    const p=await db.getProductById(req.params.id);
    const fileName=productImageAsset(p);
    const imagePath=path.join(__dirname,"images","parts",fileName);
    if(fs.existsSync(imagePath))return res.sendFile(imagePath);
    return res.sendFile(path.join(__dirname,"images","parts","motorcycle-parts-assortment.jpg"));
}));

app.get("/api/meta",asyncRoute(async(req,res)=>res.json(await db.getMeta())));
app.get("/api/motorcycles",asyncRoute(async(req,res)=>res.json({motorcycles:await db.getMotorcycles(req.query.brand,req.query.q)})));

app.post("/api/auth/register",asyncRoute(async(req,res)=>{
    const {fullName,email,phone,password,confirmPassword}=req.body||{};
    if(!fullName||!email||!phone||!password)return res.status(400).json({error:"Full name, email, phone number, and password are required."});
    if(confirmPassword!==undefined&&password!==confirmPassword)return res.status(400).json({error:"Passwords do not match."});
    if(!isStrongPassword(password))return res.status(400).json({error:"Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and a symbol."});
    if(!/^\d{10}$/.test(String(phone).trim()))return res.status(400).json({error:"Please enter a valid 10-digit phone number."});
    const normalizedEmail=String(email).trim().toLowerCase();
    if(await db.getUserByEmail(normalizedEmail))return res.status(409).json({error:"An account with this email already exists."});
    const user=await db.createUser({fullName:String(fullName).trim(),email:normalizedEmail,phone:String(phone).trim(),passwordHash:bcrypt.hashSync(password,10)});
    const verification=await notification.createEmailVerification(user.id,normalizedEmail);
    try {
        await notification.sendVerificationEmail(user.id,normalizedEmail,verification,user.fullName);
    } catch(err) {
        return res.status(err.httpStatus||502).json({error:err.publicMessage||"The verification email could not be sent. Please try again."});
    }
    res.status(201).json({requiresVerification:true,message:"Your verification email was accepted by the mail provider. Check your inbox and spam folder.",user:publicUser({...user,fullName:user.fullName,emailVerified:false})});
}));

app.post("/api/auth/resend-verification",asyncRoute(async(req,res)=>{
    const email=String(req.body?.email||"").trim().toLowerCase();
    if(!email)return res.status(400).json({error:"Email is required."});
    const user=await db.getUserByEmail(email);
    if(!user||user.emailVerified)return res.status(404).json({error:"No pending email verification was found for that address."});
    const verification=await notification.createEmailVerification(user.id,email);
    try {
        await notification.sendVerificationEmail(user.id,email,verification,user.fullName);
    } catch(err) {
        return res.status(err.httpStatus||502).json({error:err.publicMessage||"The verification email could not be sent. Please try again."});
    }
    res.json({message:"Your verification email was accepted by the mail provider. Check your inbox and spam folder."});
}));

app.post("/api/auth/verify-email",asyncRoute(async(req,res)=>{
    const {email,otp}=req.body||{};
    if(!email||!otp)return res.status(400).json({error:"Email and OTP are required."});
    await notification.verifyEmailOtp(String(email).trim().toLowerCase(),otp);
    const user=await db.getUserByEmail(String(email).trim().toLowerCase());
    await notification.queueEmail({userId:user.id,to:user.email,type:"welcome",title:"Welcome to AutoCare!",subject:"Welcome to AutoCare",html:"<p>Your account is now verified.</p>",text:"Your AutoCare account is verified.",referenceId:user.id,dedupeKey:`welcome_${user.id}`});
    const token=signUser(user);
    setAuthCookie(res,token);
    res.json({message:"Email verified successfully!",token,user:publicUser({...user,fullName:user.fullName,emailVerified:true})});
}));

app.post("/api/auth/login",asyncRoute(async(req,res)=>{
    const {email,password}=req.body||{};
    if(!email||!password)return res.status(400).json({error:"Email and password are required."});
    const user=await db.getUserByEmail(String(email).trim().toLowerCase());
    if(!user||!bcrypt.compareSync(password,user.passwordHash))return res.status(401).json({error:"Invalid email or password."});
    if(!user.emailVerified)return res.status(403).json({error:"Please verify your email before logging in. Use the resend option on the sign-up page if you need a new code."});
    const token=signUser(user);
    setAuthCookie(res,token);
    const safeName=String(user.fullName).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
    await notification.queueEmail({userId:user.id,to:user.email,type:"login_alert",title:"New AutoCare Login Detected",subject:"AutoCare Account Login Notification",html:`<p>Hi ${safeName}, your account was logged into.</p>`,text:`Hi ${user.fullName}, your account was logged into.`,referenceId:user.id,dedupeKey:`login_${user.id}_${Math.floor(Date.now()/300000)}`});
    res.json({token,user:publicUser({...user,fullName:user.fullName,emailVerified:Boolean(user.emailVerified)})});
}));

app.post("/api/auth/forgot-password",asyncRoute(async(req,res)=>{
    const email=String(req.body?.email||"").trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:"Enter a valid email address."});
    const user=await db.getUserByEmail(email);
    if(!user)return res.json({message:"If an account exists for that address, password reset instructions will be sent."});
    const resetToken=crypto.randomBytes(32).toString("hex");
    const resetTokenHash=crypto.createHash("sha256").update(resetToken).digest("hex");
    await db.setResetToken(email,resetTokenHash);
    try {
        await notification.sendPasswordResetEmail(user.id,email,resetToken,user.fullName);
    } catch(err) {
        await db.clearResetToken(email);
        return res.status(err.httpStatus||502).json({error:err.publicMessage||"Password reset email could not be sent. Please try again later."});
    }
    res.json({message:"Password reset instructions were accepted by the mail provider. Check your inbox and spam folder."});
}));

app.post("/api/auth/reset-password",asyncRoute(async(req,res)=>{
    const {email,resetToken,newPassword}=req.body||{};
    if(!email||!resetToken||!isStrongPassword(newPassword))return res.status(400).json({error:"Email, reset token, and a strong new password are required."});
    const tokenHash=crypto.createHash("sha256").update(String(resetToken).trim()).digest("hex");
    const ok=await db.resetPassword(String(email).trim().toLowerCase(),tokenHash,bcrypt.hashSync(newPassword,10));
    if(!ok)return res.status(400).json({error:"Invalid email or reset code."});
    res.json({message:"Password has been reset successfully. You can now log in."});
}));

app.get("/api/auth/me",authenticateToken,asyncRoute(async(req,res)=>{
    const user=await db.getUserById(req.user.id);
    if(!user)return res.status(404).json({error:"User not found."});
    const bookings=await db.getBookings(req.user.id,false);
    const motorcycles=[...new Set(bookings.map(b=>`${b.brand} ${b.model} (${b.registration_number||b.registrationNumber})`))];
    res.json({user:publicUser({...user,fullName:user.fullName,motorcycles})});
}));

app.post("/api/auth/logout",(req,res)=>{res.clearCookie("ac_token");res.json({message:"Logged out successfully."});});

app.patch("/api/auth/profile",authenticateToken,asyncRoute(async(req,res)=>{
    const {fullName,phone}=req.body||{};
    const current=await db.getUserById(req.user.id);
    if(!current)return res.status(404).json({error:"User not found."});
    if(phone&&!/^\d{10}$/.test(String(phone).trim()))return res.status(400).json({error:"Please enter a valid 10-digit phone number."});
    const user=await db.updateUserProfile(req.user.id,String(fullName||current.fullName).trim(),String(phone||current.phone).trim());
    res.json({user:publicUser({...user,fullName:user.fullName,emailVerified:Boolean(user.emailVerified)})});
}));

app.post("/api/auth/change-password",authenticateToken,asyncRoute(async(req,res)=>{
    const {currentPassword,newPassword}=req.body||{};
    if(!currentPassword||!isStrongPassword(newPassword))return res.status(400).json({error:"Current password and a strong new password are required."});
    const user=await db.getUserById(req.user.id);
    if(!user||!bcrypt.compareSync(currentPassword,user.passwordHash))return res.status(400).json({error:"Current password is incorrect."});
    await db.setUserPassword(req.user.id,bcrypt.hashSync(newPassword,10));
    res.json({message:"Password updated successfully."});
}));

app.get("/api/products",asyncRoute(async(req,res)=>res.json({products:await db.getProducts(req.query)})));
app.get("/api/products/:id",asyncRoute(async(req,res)=>{
    const product=await db.getProductById(req.params.id);
    if(!product)return res.status(404).json({error:"Product not found."});
    res.json({product});
}));

app.get("/api/cart",authenticateToken,asyncRoute(async(req,res)=>res.json({cart:await db.getCart(req.user.id)})));
app.put("/api/cart",authenticateToken,asyncRoute(async(req,res)=>{
    if(!Array.isArray(req.body?.items))return res.status(400).json({error:"Cart items must be provided as a list."});
    res.json({cart:await db.replaceCart(req.user.id,req.body.items)});
}));

app.get("/api/orders",authenticateToken,asyncRoute(async(req,res)=>res.json({orders:await db.getOrders(req.user.id,req.user.role==="admin")})));
app.get("/api/orders/:id",authenticateToken,asyncRoute(async(req,res)=>{
    const order=await db.getOrderById(req.params.id);
    if(!order||(req.user.role!=="admin"&&String(order.user_id)!==String(req.user.id)))return res.status(404).json({error:"Order not found."});
    const meta=await db.getMeta();
    res.json({order,stages:meta.orderStages});
}));
app.post("/api/orders",authenticateToken,asyncRoute(async(req,res)=>{
    const user=await db.getUserById(req.user.id);
    const order=await db.createOrder(user,req.body||{});
    const historyId=order.history[order.history.length-1]?.id;
    await notification.queueEmail({userId:user.id,to:user.email,type:"order_status",title:`Order ${order.id}: ${order.status}`,subject:`AutoCare Order Update - ${order.id}`,html:`<p>Your order has been placed. Current status: <strong>${order.status}</strong>. Total: ₹${order.total}.</p>`,text:`Order ${order.id} has been placed. Current status: ${order.status}. Total: ₹${order.total}.`,referenceId:order.id,dedupeKey:`order-status-${historyId}`});
    res.status(201).json({order});
}));
app.post("/api/orders/:id/cancel",authenticateToken,asyncRoute(async(req,res)=>{
    const result=await db.cancelOrder(req.params.id,req.user.id,req.user.role==="admin");
    if(!result)return res.status(404).json({error:"Order not found."});
    const order=result.order;
    const user=order.user_id?await db.getUserById(order.user_id):null;
    const historyId=order.history[order.history.length-1]?.id;
    await notification.queueEmail({userId:order.user_id||null,to:user?.email||order.email,type:"order_status",title:`Order ${order.id}: ${order.status}`,subject:`AutoCare Order Update - ${order.id}`,html:`<p>Your order status is now <strong>${order.status}</strong>.</p>`,text:`Order ${order.id} is now ${order.status}.`,referenceId:order.id,dedupeKey:`order-status-${historyId}`});
    res.json({order:result.order});
}));

app.get("/api/bookings",authenticateToken,asyncRoute(async(req,res)=>res.json({bookings:await db.getBookings(req.user.id,req.user.role==="admin")})));
app.get("/api/bookings/:id",authenticateToken,asyncRoute(async(req,res)=>{
    const booking=await db.getBookingById(req.params.id);
    if(!booking||(req.user.role!=="admin"&&String(booking.user_id)!==String(req.user.id)))return res.status(404).json({error:"Service booking not found."});
    const meta=await db.getMeta();
    res.json({booking,stages:meta.serviceStages});
}));
app.post("/api/bookings",authenticateToken,asyncRoute(async(req,res)=>{
    const user=await db.getUserById(req.user.id);
    const required=["brand","model","registrationNumber","customerName","phone","serviceType","preferredDate","timeSlot","address"];
    if(required.some(k=>!req.body?.[k]))return res.status(400).json({error:"Please complete all required service booking fields."});
    const booking=await db.createBooking(user,req.body);
    const historyId=booking.history[booking.history.length-1]?.id;
    await notification.queueEmail({userId:user.id,to:user.email,type:"service_status",title:`Service ${booking.id}: ${booking.status}`,subject:`AutoCare Service Update - ${booking.id}`,html:`<p>Your service booking <strong>${booking.id}</strong> has been received. Current status: <strong>${booking.status}</strong>.</p>`,text:`Service booking ${booking.id} has been received. Current status: ${booking.status}.`,referenceId:booking.id,dedupeKey:`service-status-${historyId}`});
    res.status(201).json({booking});
}));

app.get("/api/feedback",asyncRoute(async(req,res)=>res.json({feedback:await db.getFeedback()})));
app.post("/api/feedback",authenticateToken,asyncRoute(async(req,res)=>{
    const {referenceId,rating,comment}=req.body||{};
    const stars=Number(rating);
    if(!referenceId||stars<1||stars>5||!comment)return res.status(400).json({error:"Reference ID, rating (1-5), and comment are required."});
    const user=await db.getUserById(req.user.id);
    const feedback=await db.createFeedback({...user,fullName:user.fullName},String(referenceId).trim().toUpperCase(),stars,String(comment).trim());
    res.status(201).json({feedback});
}));

app.get("/api/admin/overview",authenticateToken,requireAdmin,asyncRoute(async(req,res)=>{
    const [meta,customers,orders,bookings,products,feedback] = await Promise.all([
        db.getMeta(), db.getCustomers(), db.getOrders(null,true), db.getBookings(null,true), db.getProducts({}), db.getFeedback()
    ]);
    res.json({stats:{customers:customers.length,orders:orders.length,bookings:bookings.length,totalSales:orders.filter(o=>o.status!=="Cancelled").reduce((n,o)=>n+Number(o.total||0),0)},customers,orders,bookings,products,feedback,mechanics:meta.mechanics});
}));
app.patch("/api/admin/orders/:id",authenticateToken,requireAdmin,asyncRoute(async(req,res)=>{
    const result=await db.updateOrderStatus(req.params.id,req.body.status);
    if(!result)return res.status(404).json({error:"Order not found."});
    const order=result.order;
    const user=order.user_id?await db.getUserById(order.user_id):null;
    const historyId=order.history[order.history.length-1]?.id;
    await notification.queueEmail({userId:order.user_id||null,to:user?.email||order.email,type:"order_status",title:`Order ${order.id}: ${order.status}`,subject:`AutoCare Order Update - ${order.id}`,html:`<p>Your order status is now <strong>${order.status}</strong>.</p>`,text:`Order ${order.id} is now ${order.status}.`,referenceId:order.id,dedupeKey:`order-status-${historyId}`});
    res.json({order});
}));
app.patch("/api/admin/bookings/:id",authenticateToken,requireAdmin,asyncRoute(async(req,res)=>{
    const result=await db.updateBooking(req.params.id,req.body||{});
    if(!result)return res.status(404).json({error:"Booking not found."});
    const booking=result.booking;
    const user=booking.user_id?await db.getUserById(booking.user_id):null;
    const historyId=booking.history[booking.history.length-1]?.id;
    await notification.queueEmail({userId:booking.user_id||null,to:user?.email||booking.email,type:"service_status",title:`Service ${booking.id}: ${booking.status}`,subject:`AutoCare Service Update - ${booking.id}`,html:`<p>Your service booking status is now <strong>${booking.status}</strong>${booking.mechanicName&&booking.mechanicName!=="Unassigned"?` with ${booking.mechanicName} assigned as your mechanic`:""}.</p>`,text:`Service booking ${booking.id} is now ${booking.status}${booking.mechanicName&&booking.mechanicName!=="Unassigned"?`. Assigned mechanic: ${booking.mechanicName}`:""}.`,referenceId:booking.id,dedupeKey:`service-status-${historyId}`});
    res.json({booking:result.booking});
}));
app.post("/api/admin/products",authenticateToken,requireAdmin,asyncRoute(async(req,res)=>{
    const {name,brand,model,category,price,stock,description}=req.body||{};
    if(!name||!brand||!model||!category||!price)return res.status(400).json({error:"Name, brand, model, category, and price are required."});
    const product=await db.createProduct({name,brand,model,category,price,stock,description});
    res.status(201).json({product});
}));

app.post("/api/otp/send",asyncRoute(async(req,res)=>{
    try{
        const result=await notification.sendPhoneOtp(req.body?.phone);
        res.json({message:"If this number is valid, an OTP request has been processed.",deliveryStatus:result.deliveryStatus,providerMessage:result.providerMessage});
    }catch(err){res.status(400).json({error:err.message});}
}));
app.post("/api/otp/verify",asyncRoute(async(req,res)=>{
    try{
        await notification.verifyPhoneOtp(req.body?.phone,req.body?.otp);
        const trackingToken=jwt.sign({phone:String(req.body.phone).trim(),scope:"phone_tracking"},JWT_SECRET,{expiresIn:"30m"});
        res.json({verified:true,trackingToken});
    }catch(err){res.status(400).json({error:err.message});}
}));
function authenticateTokenForScope(req,res,next) {
    const token=(req.headers.authorization||"").startsWith("Bearer ") ? req.headers.authorization.slice(7) : null;
    if(!token)return res.status(401).json({error:"OTP verification required to view tracking details."});
    try{
        const payload=jwt.verify(token,JWT_SECRET);
        if(payload.scope!=="phone_tracking")throw new Error("Invalid tracking session.");
        req.trackPhone=payload.phone;next();
    }catch{return res.status(401).json({error:"Tracking session expired. Please verify OTP again."});}
}
app.get("/api/track/phone",authenticateTokenForScope,asyncRoute(async(req,res)=>{
    const dbOrders=await db.getOrders(null,true);
    const dbBookings=await db.getBookings(null,true);
    const meta=await db.getMeta();
    res.json({phone:req.trackPhone,orders:dbOrders.filter(o=>o.phone===req.trackPhone),bookings:dbBookings.filter(b=>b.phone===req.trackPhone),serviceStages:meta.serviceStages,orderStages:meta.orderStages});
}));

app.get("/api/notifications",authenticateToken,asyncRoute(async(req,res)=>{
    res.json({notifications:await notification.getNotifications(req.user.id,req.user.email)});
}));
app.patch("/api/notifications/:id/read",authenticateToken,asyncRoute(async(req,res)=>{
    const notificationRow=await notification.markNotificationRead(req.user.id,req.user.email,req.params.id);
    if(!notificationRow)return res.status(404).json({error:"Notification not found."});
    res.json({notification:notificationRow});
}));

app.get("/api/wishlist",authenticateToken,asyncRoute(async(req,res)=>res.json({wishlist:await db.getWishlist(req.user.id)})));
app.post("/api/wishlist",authenticateToken,asyncRoute(async(req,res)=>{
    if(!req.body?.productId)return res.status(400).json({error:"Product ID is required."});
    const product=await db.getProductById(req.body.productId);
    if(!product)return res.status(404).json({error:"Product not found."});
    res.json({message:"Added to wishlist.",wishlist:await db.addWishlist(req.user.id,req.body.productId)});
}));
app.delete("/api/wishlist/:productId",authenticateToken,asyncRoute(async(req,res)=>res.json({wishlist:await db.removeWishlist(req.user.id,req.params.productId)})));

app.get("/api/vehicles",authenticateToken,asyncRoute(async(req,res)=>res.json({vehicles:await db.getVehicles(req.user.id)})));
app.post("/api/vehicles",authenticateToken,asyncRoute(async(req,res)=>{
    if(!req.body?.model||!req.body?.registrationNumber)return res.status(400).json({error:"Vehicle model and registration number are required."});
    res.status(201).json({vehicles:await db.addVehicle(req.user.id,req.body)});
}));
app.delete("/api/vehicles/:id",authenticateToken,asyncRoute(async(req,res)=>res.json({vehicles:await db.deleteVehicle(req.user.id,req.params.id)})));

app.get("/api/addresses",authenticateToken,asyncRoute(async(req,res)=>res.json({addresses:await db.getAddresses(req.user.id)})));
app.post("/api/addresses",authenticateToken,asyncRoute(async(req,res)=>{
    const {fullAddress,city,pincode}=req.body||{};
    if(!fullAddress||!city||!pincode)return res.status(400).json({error:"Full address, city, and pincode are required."});
    res.status(201).json({address:await db.addAddress(req.user.id,{fullAddress,city,pincode})});
}));

app.use((err,req,res,next)=>{
    if(err?.statusCode)return res.status(err.statusCode).json({error:err.message});
    console.error("[api] request failed",{method:req.method,path:req.path,code:err?.code||"INTERNAL_ERROR"});
    res.status(500).json({error:"Internal server error"});
});

async function start() {
    await initDatabase();
    notification.startEmailWorker();
    app.listen(PORT,()=>console.log(`AutoCare server running at http://localhost:${PORT}`));
}

if(require.main===module)start().catch(err=>{console.error("Failed to start AutoCare:",err.message);process.exit(1);});

module.exports=app;
