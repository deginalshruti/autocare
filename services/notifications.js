const nodemailer = require("nodemailer");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { getPool } = require("../db/pool");

function id(prefix) {
    return `${prefix}-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random()*900)}`;
}

function wrapHtml(title, bodyHtml) {
    return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title></head>
<body style="margin:0;padding:24px;background:#060919;font-family:Segoe UI,Arial;color:#f1f5f9;">
<div style="max-width:600px;margin:0 auto;background:#0a102a;border:1px solid #26d9d0;border-radius:14px;overflow:hidden;">
<div style="background:linear-gradient(90deg,#26d9d0,#7c3aed,#d946ef);padding:18px 24px;color:#060919;"><strong>AUTOCARE</strong><div>Your Ride, Our Care</div></div>
<div style="padding:24px;line-height:1.6;">${bodyHtml}</div></div></body></html>`;
}

function getSmtpTransporter() {
    const host = process.env.SMTP_HOST || "smtp.gmail.com";
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASSWORD;
    if (!host || !user || !pass) {
        throw Object.assign(new Error("SMTP_USER and SMTP_PASSWORD must be configured for the Gmail SMTP sender."), {
            code: "SMTP_NOT_CONFIGURED",
            httpStatus: 503,
            publicMessage: "Email delivery is not configured. Set SMTP_USER and an SMTP app password in SMTP_PASSWORD, then restart AutoCare."
        });
    }
    if (host !== "smtp.gmail.com" || port !== 587) {
        throw Object.assign(new Error("Gmail SMTP must use smtp.gmail.com on port 587."), {
            code: "SMTP_CONFIGURATION_ERROR",
            httpStatus: 503,
            publicMessage: "Gmail SMTP must use SMTP_HOST=smtp.gmail.com and SMTP_PORT=587 for STARTTLS."
        });
    }
    return nodemailer.createTransport({
        host,
        port,
        secure: false,
        requireTLS: true,
        auth: { user, pass }
    });
}

function safeSmtpError(err, sensitiveValue) {
    let message = String(err && err.message || "SMTP request failed");
    for (const secret of [process.env.SMTP_PASSWORD, process.env.SMTP_USER, sensitiveValue]) {
        if (secret) message = message.split(String(secret)).join("[redacted]");
    }
    return {
        code: err && err.code || "SMTP_ERROR",
        responseCode: err && err.responseCode || null,
        command: err && err.command || null,
        message: message.slice(0, 500)
    };
}

function publicSmtpError(err) {
    if (err && err.publicMessage) return err.publicMessage;
    if (err && (err.code === "EAUTH" || err.responseCode === 535 || err.responseCode === 534)) {
        return "The SMTP server rejected authentication. Check SMTP_USER and SMTP_PASSWORD; Gmail accounts usually require an app password.";
    }
    if (err && ["ECONNECTION", "ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "ESOCKET"].includes(err.code)) {
        return "AutoCare could not connect to the SMTP server. Check SMTP_HOST, SMTP_PORT, and the server's secure-connection settings.";
    }
    if (err && err.code === "OTP_RESEND_RATE_LIMIT") {
        return "Please wait one minute before requesting another verification email.";
    }
    return "The verification email could not be sent. Check the SMTP settings and server log for the delivery error, then try again.";
}

function logSmtpFailure(context, err, sensitiveValue) {
    console.error(`[email] ${context} failed`, safeSmtpError(err, sensitiveValue));
}

let emailWorkerStarted=false;

async function deliverEmailJob(logId) {
    const db = getPool();
    const [[log]] = await db.execute("SELECT * FROM notification_logs WHERE id=?",[logId]);
    if (!log) return { ok:false, error:"Notification job not found" };

    const [claim]=await db.execute(
        "UPDATE notification_jobs SET attempts=attempts+1,status='processing' WHERE log_id=? AND status='pending' AND (next_retry_at IS NULL OR next_retry_at<=NOW())",
        [logId]
    );
    if(!claim.affectedRows)return {ok:false,skipped:true};
    const [[job]] = await db.execute("SELECT * FROM notification_jobs WHERE log_id=?",[logId]);
    if(!job)return {ok:false,error:"Notification job not found"};
    const payload = typeof job.payload === "string" ? JSON.parse(job.payload) : job.payload;
    try {
        const transporter = getSmtpTransporter();
        const info = await transporter.sendMail({
            from:`"${process.env.EMAIL_FROM_NAME||"AutoCare"}" <${process.env.EMAIL_FROM||process.env.SMTP_USER}>`,
            to:log.recipient_email,subject:payload.subject,text:payload.text,html:payload.html
        });
        if (!info.accepted || !info.accepted.length) {
            throw Object.assign(new Error("SMTP provider did not accept the recipient."), { code: "EENVELOPE" });
        }
        await db.execute("UPDATE notification_logs SET status='sent',error_message=NULL WHERE id=?",[logId]);
        await db.execute("UPDATE notification_jobs SET status='completed' WHERE id=?",[job.id]);
        return {ok:true,messageId:info.messageId};
    } catch (err) {
        const details = safeSmtpError(err);
        const retrying=Number(job.attempts)<Number(job.max_attempts);
        await db.execute(
            "UPDATE notification_logs SET status=?,error_message=? WHERE id=?",
            [retrying?"queued":"failed",details.message,logId]
        );
        if(retrying){
            const retrySeconds=Math.min(300,30*2**(Number(job.attempts)-1));
            await db.execute(
                "UPDATE notification_jobs SET status='pending',next_retry_at=DATE_ADD(NOW(),INTERVAL ? SECOND) WHERE id=?",
                [retrySeconds,job.id]
            );
        }else{
            await db.execute("UPDATE notification_jobs SET status='failed',next_retry_at=NULL WHERE id=?",[job.id]);
        }
        logSmtpFailure("Queued email delivery",err);
        return {ok:false,error:details.message,retrying};
    }
}

async function queueEmail({userId=null,to,type,title,subject,html,text,referenceId=null,dedupeKey=null}) {
    const db=getPool();
    const logId=id("NTF");
    const jobId=id("JOB");
    const connection=await db.getConnection();
    try {
        await connection.beginTransaction();
        if(dedupeKey){
            const [existing]=await connection.execute("SELECT id FROM notification_logs WHERE dedupe_key=? LIMIT 1",[dedupeKey]);
            if(existing.length){
                await connection.rollback();
                return {skipped:true,reason:"Duplicate notification prevented"};
            }
        }
        await connection.execute(
            `INSERT INTO notification_logs(id,user_id,recipient_email,channel,notification_type,title,reference_id,dedupe_key,status,is_read)
             VALUES (?,?,?,?,?,?,?,?,?,0)`,
            [logId,userId,to,"email",type,title,referenceId,dedupeKey,"queued"]
        );
        await connection.execute(
            "INSERT INTO notification_jobs(id,log_id,payload,max_attempts,status) VALUES (?,?,?,?,?)",
            [jobId,logId,JSON.stringify({subject,html:wrapHtml(title,html),text}),3,"pending"]
        );
        await connection.commit();
    } catch(err) {
        await connection.rollback();
        if(err.code==="ER_DUP_ENTRY"&&dedupeKey){
            const [existing]=await db.execute("SELECT id FROM notification_logs WHERE dedupe_key=? LIMIT 1",[dedupeKey]);
            if(existing.length)return {skipped:true,reason:"Duplicate notification prevented"};
        }
        throw err;
    } finally { connection.release(); }
    setImmediate(()=>deliverEmailJob(logId).catch(err=>logSmtpFailure("Queued email job",err)));
    return {logId,status:"queued"};
}

function startEmailWorker(intervalMs=15000) {
    if(emailWorkerStarted)return;
    emailWorkerStarted=true;
    const poll=async()=>{
        try{
            const [jobs]=await getPool().execute(
                "SELECT log_id FROM notification_jobs WHERE status='pending' AND (next_retry_at IS NULL OR next_retry_at<=NOW()) ORDER BY created_at LIMIT 10"
            );
            for(const job of jobs)await deliverEmailJob(job.log_id);
        }catch(err){
            logSmtpFailure("Email worker",err);
        }
        if(emailWorkerStarted){
            const timer=setTimeout(poll,intervalMs);
            if(typeof timer.unref==="function")timer.unref();
        }
    };
    setImmediate(poll);
}

async function createEmailVerification(userId,email) {
    const db=getPool();
    const [active]=await db.execute(
        "SELECT otp_hash FROM email_verifications WHERE email=? AND verified_at IS NULL",
        [email]
    );
    let otp;
    do {
        otp=crypto.randomInt(100000,1000000).toString();
    } while(active.some(record=>bcrypt.compareSync(otp,record.otp_hash)));
    const verificationId=id("EV");
    await db.execute(
        "INSERT INTO email_verifications(id,user_id,email,otp_hash,expires_at,attempts) VALUES (?,?,?,?,DATE_ADD(NOW(),INTERVAL 10 MINUTE),0)",
        [verificationId,userId,email,bcrypt.hashSync(otp,8)]
    );
    return { id: verificationId, otp };
}

async function sendVerificationEmail(userId,email,verification,displayName="Rider") {
    const db=getPool();
    let logId=null;
    let providerAccepted=false;
    try {
        const [recent]=await db.execute(
            `SELECT id FROM notification_logs
             WHERE recipient_email=? AND notification_type='email_verification'
               AND status='sent' AND created_at>DATE_SUB(NOW(),INTERVAL 60 SECOND)
             LIMIT 1`,[email]
        );
        if(recent.length) {
            throw Object.assign(new Error("Verification email resend requested too soon."), {
                code:"OTP_RESEND_RATE_LIMIT",
                httpStatus:429
            });
        }
        logId=id("NTF");
        await db.execute(
            `INSERT INTO notification_logs(id,user_id,recipient_email,channel,notification_type,title,reference_id,status,is_read)
             VALUES (?,?,?,'email','email_verification','Verify Your AutoCare Email',?,'queued',0)`,
            [logId,userId,email,userId]
        );
        const transporter=getSmtpTransporter();
        const from=process.env.SMTP_USER;
        const fromName=process.env.EMAIL_FROM_NAME||"AutoCare";
        const safeName=String(displayName).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
        const html=wrapHtml("Verify Your AutoCare Email",
            `<p>Hello <strong>${safeName}</strong>,</p><p>Your AutoCare email verification code is:</p>
             <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#26d9d0;margin:20px 0;">${verification.otp}</div>
             <p>This code expires in 10 minutes. Do not share it with anyone.</p>`);
        const text=`Your AutoCare email verification code is ${verification.otp}. It expires in 10 minutes. Do not share it with anyone.`;
        const info=await transporter.sendMail({
            from:`"${fromName}" <${from}>`,
            to:email,
            subject:"AutoCare Email Verification Code",
            text,
            html
        });
        const accepted=(info.accepted||[]).some(item=>
            String(typeof item==="string"?item:item.address||"").toLowerCase()===email.toLowerCase()
        );
        if(!accepted)throw Object.assign(new Error("SMTP provider did not accept the verification recipient."),{code:"EENVELOPE"});
        providerAccepted=true;
        await db.execute("UPDATE notification_logs SET status='sent',error_message=NULL WHERE id=?",[logId]);
        await db.execute(
            "UPDATE email_verifications SET verified_at=NOW() WHERE email=? AND id<>? AND verified_at IS NULL",
            [email,verification.id]
        );
        return { accepted:true };
    } catch(err) {
        if(logId) {
            const details=safeSmtpError(err,verification.otp);
            try {
                await db.execute(
                    "UPDATE notification_logs SET status='failed',error_message=? WHERE id=?",
                    [details.message,logId]
                );
            } catch(logError) {
                logSmtpFailure("Verification email status update",logError,verification.otp);
            }
        }
        if(!providerAccepted) {
            await db.execute("DELETE FROM email_verifications WHERE id=?",[verification.id]);
        }
        logSmtpFailure("Verification email delivery",err,verification.otp);
        if(!err.httpStatus)err.httpStatus=502;
        err.publicMessage=publicSmtpError(err);
        throw err;
    }
}

async function sendPasswordResetEmail(userId,email,resetToken,displayName="Rider") {
    const db=getPool();
    const logId=id("NTF");
    let providerAccepted=false;
    try {
        const [recent]=await db.execute(
            `SELECT id FROM notification_logs
             WHERE recipient_email=? AND notification_type='password_reset'
               AND created_at>DATE_SUB(NOW(),INTERVAL 60 SECOND)
             LIMIT 1`,[email]
        );
        if(recent.length) {
            throw Object.assign(new Error("Password reset email requested too soon."), {
                code:"OTP_RESEND_RATE_LIMIT",
                httpStatus:429
            });
        }
        await db.execute(
            `INSERT INTO notification_logs(id,user_id,recipient_email,channel,notification_type,title,reference_id,status,is_read)
             VALUES (?,?,?,'email','password_reset','Reset Your AutoCare Password',?,'queued',0)`,
            [logId,userId,email,userId]
        );
        const transporter=getSmtpTransporter();
        const from=process.env.SMTP_USER;
        const fromName=process.env.EMAIL_FROM_NAME||"AutoCare";
        const safeName=String(displayName).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
        const resetUrl=new URL("/reset-password.html",process.env.APP_BASE_URL||`http://localhost:${process.env.PORT||3000}`);
        resetUrl.searchParams.set("email",email);
        resetUrl.searchParams.set("token",resetToken);
        const link=resetUrl.toString();
        const html=wrapHtml("Reset Your AutoCare Password",
            `<p>Hello <strong>${safeName}</strong>,</p><p>Use the secure link below to reset your AutoCare password. This link expires in 30 minutes and can only be used once.</p>
             <p><a href="${link.replace(/&/g,"&amp;")}" style="display:inline-block;padding:12px 18px;background:#26d9d0;color:#060919;text-decoration:none;border-radius:8px;font-weight:700;">Reset Password</a></p>
             <p>If you did not request this change, you can ignore this email.</p>`);
        const text=`Reset your AutoCare password using this link (expires in 30 minutes): ${link}\nIf you did not request this change, ignore this email.`;
        const info=await transporter.sendMail({
            from:`"${fromName}" <${from}>`,
            to:email,
            subject:"Reset Your AutoCare Password",
            text,
            html
        });
        const accepted=(info.accepted||[]).some(item=>
            String(typeof item==="string"?item:item.address||"").toLowerCase()===email.toLowerCase()
        );
        if(!accepted)throw Object.assign(new Error("SMTP provider did not accept the password reset recipient."),{code:"EENVELOPE"});
        providerAccepted=true;
        await db.execute("UPDATE notification_logs SET status='sent',error_message=NULL WHERE id=?",[logId]);
        return {accepted:true};
    } catch(err) {
        const details=safeSmtpError(err,resetToken);
        try {
            await db.execute("UPDATE notification_logs SET status='failed',error_message=? WHERE id=?",[details.message,logId]);
        } catch(logError) {
            logSmtpFailure("Password reset email status update",logError,resetToken);
        }
        if(!providerAccepted) {
            logSmtpFailure("Password reset email delivery",err,resetToken);
            if(!err.httpStatus)err.httpStatus=502;
            if(err.code==="OTP_RESEND_RATE_LIMIT") {
                err.publicMessage="Please wait one minute before requesting another password reset email.";
            } else {
                err.publicMessage=publicSmtpError(err).replace("verification email","email");
            }
        }
        throw err;
    }
}

async function verifyEmailOtp(email,otp) {
    const db=getPool();
    const connection=await db.getConnection();
    let committed=false;
    try {
        await connection.beginTransaction();
        const [[record]]=await connection.execute(
            `SELECT ev.* FROM email_verifications ev
             JOIN notification_logs nl ON nl.reference_id=ev.user_id
             WHERE ev.email=? AND nl.recipient_email=ev.email
               AND ev.verified_at IS NULL AND nl.notification_type='email_verification'
               AND nl.status='sent'
             ORDER BY ev.created_at DESC LIMIT 1 FOR UPDATE`,[email]
        );
        if(!record)throw Object.assign(new Error("No pending email verification found."),{statusCode:400});
        if(new Date(record.expires_at).getTime()<Date.now())throw Object.assign(new Error("Verification OTP has expired."),{statusCode:400});
        if(record.attempts>=5)throw Object.assign(new Error("Too many failed verification attempts."),{statusCode:429});
        if(!bcrypt.compareSync(String(otp).trim(),record.otp_hash)) {
            await connection.execute("UPDATE email_verifications SET attempts=attempts+1 WHERE id=?",[record.id]);
            await connection.commit();
            committed=true;
            throw Object.assign(new Error("Invalid verification OTP."),{statusCode:400});
        }
        await connection.execute("UPDATE email_verifications SET verified_at=NOW() WHERE user_id=? AND verified_at IS NULL",[record.user_id]);
        await connection.execute("UPDATE users SET email_verified=1 WHERE id=?",[record.user_id]);
        await connection.commit();
        committed=true;
        return true;
    } catch(err) {
        if(!committed)await connection.rollback();
        throw err;
    } finally {
        connection.release();
    }
}

async function sendPhoneOtp(phone) {
    const clean=String(phone||"").trim();
    if(!/^\d{10}$/.test(clean))throw new Error("Please enter a valid 10-digit mobile number.");
    const db=getPool();
    const [recent]=await db.execute("SELECT id FROM otp_verifications WHERE phone=? AND created_at>DATE_SUB(NOW(),INTERVAL 60 SECOND) LIMIT 1",[clean]);
    if(recent.length)throw new Error("Please wait 60 seconds before requesting another OTP.");
    const otp=Math.floor(100000+Math.random()*900000).toString();
    const otpHash=bcrypt.hashSync(otp,8);
    const recordId=id("OTP");
    let deliveryStatus="failed",providerMessage="MSG91 SMS credentials not configured.";
    if(process.env.MSG91_AUTH_KEY&&process.env.MSG91_TEMPLATE_ID){
        try{
            const resp=await fetch("https://control.msg91.com/api/v5/otp",{method:"POST",headers:{ "Content-Type":"application/json",authkey:process.env.MSG91_AUTH_KEY},body:JSON.stringify({template_id:process.env.MSG91_TEMPLATE_ID,mobile:`91${clean}`,otp})});
            deliveryStatus=resp.ok?"sent":"failed";
            providerMessage=resp.ok?"Dispatched via MSG91":`MSG91 HTTP ${resp.status}`;
        }catch(err){providerMessage=err.message;}
    }
    await db.execute(
        "INSERT INTO otp_verifications(id,phone,otp_hash,expires_at,attempts,delivery_status,provider_message) VALUES (?,?,?,?,0,?,?)",
        [recordId,clean,otpHash,new Date(Date.now()+5*60*1000),deliveryStatus,providerMessage]
    );
    return {id:recordId,deliveryStatus,providerMessage};
}

async function verifyPhoneOtp(phone,otp) {
    const db=getPool();
    const [[record]]=await db.execute("SELECT * FROM otp_verifications WHERE phone=? AND verified_at IS NULL ORDER BY created_at DESC LIMIT 1",[String(phone).trim()]);
    if(!record)throw new Error("Invalid or expired OTP. Please request a new one.");
    if(new Date(record.expires_at).getTime()<Date.now())throw new Error("OTP has expired.");
    if(record.attempts>=3)throw new Error("Maximum OTP verification attempts exceeded.");
    await db.execute("UPDATE otp_verifications SET attempts=attempts+1 WHERE id=?",[record.id]);
    if(!bcrypt.compareSync(String(otp||"").trim(),record.otp_hash))throw new Error("Incorrect OTP. Please try again.");
    await db.execute("UPDATE otp_verifications SET verified_at=NOW() WHERE id=?",[record.id]);
    return true;
}

async function sendAdminSms(eventTitle,message,referenceId=null) {
    const db=getPool();
    const logId=id("NTF-ADM");
    let status="failed",error=null;
    if(!process.env.ADMIN_MOBILE_NUMBER||!process.env.MSG91_AUTH_KEY){
        error="ADMIN_MOBILE_NUMBER or MSG91_AUTH_KEY not configured.";
    }else{
        try{
            const resp=await fetch("https://control.msg91.com/api/v5/flow/",{method:"POST",headers:{ "Content-Type":"application/json",authkey:process.env.MSG91_AUTH_KEY},body:JSON.stringify({sender:process.env.MSG91_SENDER_ID||"AUTOCR",mobiles:`91${process.env.ADMIN_MOBILE_NUMBER}`,message})});
            status=resp.ok?"sent":"failed";
            if(!resp.ok)error=`MSG91 HTTP ${resp.status}`;
        }catch(err){error=err.message;}
    }
    await db.execute(
        "INSERT INTO notification_logs(id,user_id,recipient_phone,channel,notification_type,title,reference_id,status,error_message,is_read) VALUES (?,?,?,?,?,?,?,?,?,0)",
        [logId,"USR-ADMIN",process.env.ADMIN_MOBILE_NUMBER||null,"sms","admin_mobile_alert",eventTitle,referenceId,status,error]
    );
    return {ok:status==="sent",error};
}

async function getNotifications(userId,email) {
    const [rows]=await getPool().execute(
        "SELECT * FROM notification_logs WHERE user_id=? OR recipient_email=? ORDER BY created_at DESC",[userId,email]
    );
    return rows.map(r=>({...r,isRead:Boolean(r.is_read),notificationType:r.notification_type,recipientEmail:r.recipient_email,referenceId:r.reference_id,createdAt:r.created_at}));
}

async function markNotificationRead(userId,email,notificationId) {
    const [rows]=await getPool().execute("SELECT * FROM notification_logs WHERE id=? AND (user_id=? OR recipient_email=?)",[notificationId,userId,email]);
    if(!rows.length)return null;
    await getPool().execute("UPDATE notification_logs SET is_read=1 WHERE id=?",[notificationId]);
    return {...rows[0],isRead:true};
}

module.exports={queueEmail,deliverEmailJob,startEmailWorker,createEmailVerification,sendVerificationEmail,sendPasswordResetEmail,verifyEmailOtp,sendPhoneOtp,verifyPhoneOtp,sendAdminSms,getNotifications,markNotificationRead};
