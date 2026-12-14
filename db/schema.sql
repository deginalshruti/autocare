-- AutoCare – Automobile Management System
-- Normalized MySQL Database Schema

CREATE DATABASE IF NOT EXISTS autocare_db;
USE autocare_db;

CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(32) PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    phone VARCHAR(20) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('customer', 'admin') DEFAULT 'customer',
    reset_token VARCHAR(128) NULL,
    reset_token_expires_at DATETIME NULL,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS admin_users (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL UNIQUE,
    permissions JSON NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS brands (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(80) NOT NULL UNIQUE,
    logo_url VARCHAR(255) NULL
);

CREATE TABLE IF NOT EXISTS motorcycles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    brand_id INT NOT NULL,
    model_name VARCHAR(100) NOT NULL,
    engine_cc INT NULL,
    image_url VARCHAR(500) NOT NULL,
    UNIQUE KEY uq_brand_model (brand_id, model_name),
    FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS products (
    id VARCHAR(32) PRIMARY KEY,
    sku VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(180) NOT NULL,
    brand_id INT NOT NULL,
    category_id INT NOT NULL,
    price_inr DECIMAL(10, 2) NOT NULL,
    description TEXT,
    specifications JSON NULL,
    image_url VARCHAR(500) NOT NULL,
    mrp DECIMAL(10, 2) NULL,
    is_combo BOOLEAN NOT NULL DEFAULT FALSE,
    year_range VARCHAR(20) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (brand_id) REFERENCES brands(id),
    FOREIGN KEY (category_id) REFERENCES categories(id)
);

CREATE TABLE IF NOT EXISTS product_compatibility (
    product_id VARCHAR(32) NOT NULL,
    motorcycle_id INT NOT NULL,
    PRIMARY KEY (product_id, motorcycle_id),
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    FOREIGN KEY (motorcycle_id) REFERENCES motorcycles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS inventory (
    product_id VARCHAR(32) PRIMARY KEY,
    stock_qty INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS addresses (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL,
    full_address TEXT NOT NULL,
    city VARCHAR(80) NOT NULL,
    pincode VARCHAR(12) NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NULL,
    customer_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    delivery_address TEXT NOT NULL,
    delivery_option ENUM('Standard', 'Express') DEFAULT 'Standard',
    payment_method ENUM('COD', 'Razorpay', 'UPI', 'Card') DEFAULT 'COD',
    payment_status ENUM('Pending', 'Paid', 'Failed') DEFAULT 'Pending',
    subtotal DECIMAL(10, 2) NOT NULL,
    delivery_charge DECIMAL(10, 2) NOT NULL,
    gst_amount DECIMAL(10, 2) NOT NULL,
    total_amount DECIMAL(10, 2) NOT NULL,
    status VARCHAR(40) DEFAULT 'Order Placed',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id VARCHAR(32) NOT NULL,
    product_id VARCHAR(32) NOT NULL,
    product_name VARCHAR(180) NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(10, 2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS order_status_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id VARCHAR(32) NOT NULL,
    status VARCHAR(40) NOT NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS mechanics (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    phone VARCHAR(20) NULL,
    specialty VARCHAR(120) NOT NULL,
    is_available BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS service_types (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    base_price DECIMAL(10, 2) DEFAULT 499.00
);

CREATE TABLE IF NOT EXISTS service_slots (
    id INT AUTO_INCREMENT PRIMARY KEY,
    slot_label VARCHAR(40) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS service_bookings (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NULL,
    customer_name VARCHAR(120) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(160) NULL,
    brand VARCHAR(80) NOT NULL,
    model VARCHAR(100) NOT NULL,
    registration_number VARCHAR(32) NOT NULL,
    service_type VARCHAR(100) NOT NULL,
    service_description TEXT,
    preferred_date DATE NOT NULL,
    time_slot VARCHAR(40) NOT NULL,
    address TEXT NOT NULL,
    pickup_drop BOOLEAN DEFAULT FALSE,
    mechanic_id VARCHAR(32) NULL,
    mechanic_name VARCHAR(120) DEFAULT 'Unassigned',
    estimated_completion DATE NULL,
    status VARCHAR(40) DEFAULT 'Booking Received',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_date_slot (preferred_date, time_slot),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (mechanic_id) REFERENCES mechanics(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS booking_status_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id VARCHAR(32) NOT NULL,
    status VARCHAR(40) NOT NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES service_bookings(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS feedback (
    id VARCHAR(32) PRIMARY KEY,
    user_id VARCHAR(32) NULL,
    reference_id VARCHAR(32) NOT NULL,
    reference_type ENUM('service', 'product') DEFAULT 'service',
    customer_name VARCHAR(120) NOT NULL,
    rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_ref (user_id, reference_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
