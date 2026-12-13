const nodemailer = require("nodemailer");
const bcrypt = require("bcryptjs");
const { readDb, writeDb } = require("../db/index");

function ensureNotificationTables(db) {
    if (!db.emailVerifications) db.emailVerifications = [];
    if (!db.otpVerifications) db.otpVerifications = [];
    if (!db.notificationLogs) db.notificationLogs = [];
    if (!db.notificationJobs) db.notificationJobs = [];
    return db;
}

function getSmtpTransporter() {
    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASSWORD;
    if (!host || !user || !pass) {
        return null;
    }
    return nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass }
    });
}

function wrapHtml(title, bodyHtml) {
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${title}</title></head>
<body style="margin:0;padding:24px;background:#060919;font-family:Segoe UI,Arial,sans-serif;color:#f1f5f9;">
  <div style="max-width:600px;margin:0 auto;background:#0a102a;border:1px solid #26d9d0;border-radius:14px;overflow:hidden;">
    <div style="background:linear-gradient(90deg,#26d9d0,#7c3aed,#d946ef);padding:18px 24px;color:#060919;">
      <strong style="font-size:20px;letter-spacing:0.04em;">AUTOCARE</strong>
      <div style="font-size:12px;font-weight:600;">Your Ride, Our Care</div>
    </div>
    <div style="padding:24px;line-height:1.6;color:#e2e8f0;">
      ${bodyHtml}
    </div>
    <div style="padding:14px 24px;background:#050816;font-size:12px;color:#94a3b8;text-align:center;">
      AutoCare Support • support@autocare.in • This is an automated transactional notification.
    </div>
  </div>
</body>
</html>`;
}

async function deliverEmailJob(logId) {
    const db = ensureNotificationTables(readDb());
    const log = db.notificationLogs.find(l => l.id === logId);
    const job = db.notificationJobs.find(j => j.logId === logId);
    if (!log || !job) return { ok: false, error: "Notification job not found" };

    job.attempts += 1;
    job.status = "processing";
    writeDb(db);

    const transporter = getSmtpTransporter();
    if (!transporter) {
        log.status = "failed";
        log.errorMessage = "SMTP credentials not configured (SMTP_HOST, SMTP_USER, SMTP_PASSWORD).";
        job.status = "failed";
        writeDb(db);
        return { ok: false, error: log.errorMessage };
    }

    try {
        const fromName = process.env.EMAIL_FROM_NAME || "AutoCare";
        const fromEmail = process.env.EMAIL_FROM || process.env.SMTP_USER;
        const info = await transporter.sendMail({
            from: `"${fromName}" <${fromEmail}>`,
            to: log.recipientEmail,
            subject: job.payload.subject,
            text: job.payload.text,
            html: job.payload.html
        });
        log.status = info.accepted && info.accepted.length > 0 ? "sent" : "queued";
        log.errorMessage = null;
        job.status = "completed";
        writeDb(db);
        return { ok: true, messageId: info.messageId };
    } catch (err) {
        log.status = "failed";
        log.errorMessage = err.message;
        job.status = job.attempts >= job.maxAttempts ? "failed" : "pending";
        writeDb(db);
        return { ok: false, error: err.message };
    }
}

function queueEmail({ userId = null, to, type, title, subject, html, text, referenceId = null, dedupeKey = null }) {
    const db = ensureNotificationTables(readDb());
    if (dedupeKey && db.notificationLogs.some(l => l.dedupeKey === dedupeKey)) {
        return { skipped: true, reason: "Duplicate notification prevented" };
    }

    const logId = `NTF-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    const logEntry = {
        id: logId,
        userId,
        recipientEmail: to,
        recipientPhone: null,
        channel: "email",
        notificationType: type,
        title,
        referenceId,
        dedupeKey,
        status: "queued",
        errorMessage: null,
        isRead: false,
        createdAt: new Date().toISOString()
    };

    const jobEntry = {
        id: `JOB-${Date.now().toString().slice(-6)}`,
        logId,
        payload: { subject, html: wrapHtml(title, html), text },
        attempts: 0,
        maxAttempts: 3,
        status: "pending",
        createdAt: new Date().toISOString()
    };

    db.notificationLogs.unshift(logEntry);
    db.notificationJobs.unshift(jobEntry);
    writeDb(db);

    // Process asynchronously in background so order/booking creation is never rolled back
    setImmediate(() => {
        deliverEmailJob(logId).catch(() => {});
    });

    return { logId, status: "queued" };
}

async function sendPhoneOtp(phone) {
    const cleanPhone = String(phone || "").trim();
    if (!/^\d{10}$/.test(cleanPhone)) {
        throw new Error("Please enter a valid 10-digit mobile number.");
    }

    const db = ensureNotificationTables(readDb());
    const recent = db.otpVerifications.find(o => o.phone === cleanPhone && (Date.now() - new Date(o.createdAt).getTime()) < 60000);
    if (recent) {
        throw new Error("Please wait 60 seconds before requesting another OTP.");
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpHash = bcrypt.hashSync(otp, 8);
    const record = {
        id: `OTP-${Date.now().toString().slice(-6)}`,
        phone: cleanPhone,
        otpHash,
        expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        attempts: 0,
        deliveryStatus: "queued",
        providerMessage: null,
        verifiedAt: null,
        createdAt: new Date().toISOString()
    };

    const msg91Key = process.env.MSG91_AUTH_KEY;
    const msg91Template = process.env.MSG91_TEMPLATE_ID;
    if (!msg91Key || !msg91Template) {
        record.deliveryStatus = "failed";
        record.providerMessage = "MSG91 SMS credentials not configured (MSG91_AUTH_KEY, MSG91_TEMPLATE_ID).";
    } else {
        try {
            const resp = await fetch("https://control.msg91.com/api/v5/otp", {
                method: "POST",
                headers: { "Content-Type": "application/json", authkey: msg91Key },
                body: JSON.stringify({ template_id: msg91Template, mobile: `91${cleanPhone}`, otp })
            });
            record.deliveryStatus = resp.ok ? "sent" : "failed";
            record.providerMessage = resp.ok ? "Dispatched via MSG91" : `MSG91 HTTP ${resp.status}`;
        } catch (err) {
            record.deliveryStatus = "failed";
            record.providerMessage = err.message;
        }
    }

    db.otpVerifications.unshift(record);
    writeDb(db);
    return {
        id: record.id,
        deliveryStatus: record.deliveryStatus,
        providerMessage: record.providerMessage
    };
}

function verifyPhoneOtp(phone, otp) {
    const cleanPhone = String(phone || "").trim();
    const db = ensureNotificationTables(readDb());
    const record = db.otpVerifications.find(o => o.phone === cleanPhone && !o.verifiedAt);
    if (!record) {
        throw new Error("Invalid or expired OTP. Please request a new one.");
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
        throw new Error("OTP has expired. Please request a new one.");
    }
    if (record.attempts >= 3) {
        throw new Error("Maximum OTP verification attempts exceeded. Please request a new OTP.");
    }
    record.attempts += 1;
    if (!bcrypt.compareSync(String(otp || "").trim(), record.otpHash)) {
        writeDb(db);
        throw new Error("Incorrect OTP. Please try again.");
    }
    record.verifiedAt = new Date().toISOString();
    writeDb(db);
    return true;
}

async function sendAdminSms(eventTitle, message, referenceId = null) {
    const adminPhone = process.env.ADMIN_MOBILE_NUMBER;
    const msg91Key = process.env.MSG91_AUTH_KEY;
    const db = ensureNotificationTables(readDb());

    const logEntry = {
        id: `NTF-ADM-${Date.now().toString().slice(-6)}`,
        userId: "USR-ADMIN",
        recipientEmail: null,
        recipientPhone: adminPhone || "Not Configured",
        channel: "sms",
        notificationType: "admin_mobile_alert",
        title: eventTitle,
        referenceId,
        status: "queued",
        errorMessage: null,
        isRead: false,
        createdAt: new Date().toISOString()
    };

    if (!adminPhone || !msg91Key) {
        logEntry.status = "failed";
        logEntry.errorMessage = "ADMIN_MOBILE_NUMBER or MSG91_AUTH_KEY not configured.";
        db.notificationLogs.unshift(logEntry);
        writeDb(db);
        return { ok: false, error: logEntry.errorMessage };
    }

    try {
        const resp = await fetch("https://control.msg91.com/api/v5/flow/", {
            method: "POST",
            headers: { "Content-Type": "application/json", authkey: msg91Key },
            body: JSON.stringify({
                sender: process.env.MSG91_SENDER_ID || "AUTOCR",
                mobiles: `91${adminPhone}`,
                message
            })
        });
        logEntry.status = resp.ok ? "sent" : "failed";
        logEntry.errorMessage = resp.ok ? null : `MSG91 HTTP ${resp.status}`;
    } catch (err) {
        logEntry.status = "failed";
        logEntry.errorMessage = err.message;
    }

    db.notificationLogs.unshift(logEntry);
    writeDb(db);
    return { ok: logEntry.status === "sent", status: logEntry.status };
}

module.exports = {
    queueEmail,
    deliverEmailJob,
    sendPhoneOtp,
    verifyPhoneOtp,
    sendAdminSms,
    ensureNotificationTables
};
