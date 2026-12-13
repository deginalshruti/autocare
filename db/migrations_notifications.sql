-- Additional Notification & Verification Tables for AutoCare
USE autocare_db;

CREATE TABLE IF NOT EXISTS email_verifications (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL,
    email VARCHAR(160) NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    attempts INT DEFAULT 0,
    verified_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_email_verif (email),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS otp_verifications (
    id VARCHAR(32) PRIMARY KEY,
    phone VARCHAR(20) NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    attempts INT DEFAULT 0,
    delivery_status ENUM('queued', 'sent', 'failed') DEFAULT 'queued',
    provider_message TEXT NULL,
    verified_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_phone_otp (phone)
);

CREATE TABLE IF NOT EXISTS email_templates (
    id VARCHAR(32) PRIMARY KEY,
    template_key VARCHAR(64) NOT NULL UNIQUE,
    subject VARCHAR(200) NOT NULL,
    html_body TEXT NOT NULL,
    text_body TEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS notification_preferences (
    user_id VARCHAR(32) PRIMARY KEY,
    email_enabled BOOLEAN DEFAULT TRUE,
    sms_enabled BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notification_logs (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NULL,
    recipient_email VARCHAR(160) NULL,
    recipient_phone VARCHAR(20) NULL,
    channel ENUM('email', 'sms') NOT NULL,
    notification_type VARCHAR(64) NOT NULL,
    title VARCHAR(200) NOT NULL,
    reference_id VARCHAR(32) NULL,
    dedupe_key VARCHAR(128) NULL UNIQUE,
    status ENUM('queued', 'sent', 'delivered', 'failed') DEFAULT 'queued',
    error_message TEXT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notif_user (user_id),
    INDEX idx_notif_ref (reference_id)
);

CREATE TABLE IF NOT EXISTS notification_jobs (
    id VARCHAR(32) PRIMARY KEY,
    log_id VARCHAR(32) NOT NULL,
    payload JSON NOT NULL,
    attempts INT DEFAULT 0,
    max_attempts INT DEFAULT 3,
    next_retry_at DATETIME NULL,
    status ENUM('pending', 'processing', 'completed', 'failed') DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (log_id) REFERENCES notification_logs(id) ON DELETE CASCADE
);
