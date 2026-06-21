CREATE DATABASE IF NOT EXISTS campus_market
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE campus_market;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS disputes;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS items;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  account VARCHAR(40) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(80) NOT NULL,
  role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
  phone VARCHAR(100) NULL,
  status ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_users_account (account),
  KEY idx_users_role_status (role, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  publisher_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(120) NOT NULL,
  category ENUM('书籍', '电子产品', '生活用品', '服饰', '运动', '其他') NOT NULL,
  price DECIMAL(10, 2) UNSIGNED NOT NULL,
  condition_label VARCHAR(40) NOT NULL,
  description TEXT NULL,
  pickup_location VARCHAR(180) NOT NULL,
  contact VARCHAR(100) NOT NULL,
  status ENUM('pending', 'published', 'trading', 'sold', 'withdrawn', 'rejected') NOT NULL DEFAULT 'pending',
  review_note VARCHAR(500) NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at TIMESTAMP NULL,
  views INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_items_status_created (status, created_at),
  KEY idx_items_category_status (category, status),
  KEY idx_items_publisher (publisher_id),
  CONSTRAINT fk_items_publisher FOREIGN KEY (publisher_id) REFERENCES users (id),
  CONSTRAINT fk_items_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_no VARCHAR(40) NOT NULL,
  item_id BIGINT UNSIGNED NOT NULL,
  buyer_id BIGINT UNSIGNED NOT NULL,
  seller_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(10, 2) UNSIGNED NOT NULL,
  buyer_contact VARCHAR(100) NOT NULL,
  seller_contact VARCHAR(100) NOT NULL,
  pickup_location VARCHAR(180) NOT NULL,
  note VARCHAR(500) NULL,
  -- picked 仅为兼容旧数据库保留，新业务不再写入该状态。
  status ENUM('pending_payment', 'waiting_place', 'placed', 'picked', 'completed', 'disputed', 'cancelled') NOT NULL DEFAULT 'pending_payment',
  paid_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_orders_order_no (order_no),
  KEY idx_orders_buyer_status (buyer_id, status),
  KEY idx_orders_seller_status (seller_id, status),
  KEY idx_orders_item_status (item_id, status),
  CONSTRAINT fk_orders_item FOREIGN KEY (item_id) REFERENCES items (id),
  CONSTRAINT fk_orders_buyer FOREIGN KEY (buyer_id) REFERENCES users (id),
  CONSTRAINT fk_orders_seller FOREIGN KEY (seller_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE disputes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  applicant_id BIGINT UNSIGNED NOT NULL,
  type VARCHAR(80) NOT NULL,
  description TEXT NOT NULL,
  status ENUM('pending', 'resolved') NOT NULL DEFAULT 'pending',
  -- picked 仅用于兼容旧争议记录。
  previous_order_status ENUM('waiting_place', 'placed', 'picked') NOT NULL,
  result VARCHAR(1000) NULL,
  resolved_by BIGINT UNSIGNED NULL,
  resolved_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_disputes_status_created (status, created_at),
  KEY idx_disputes_order (order_id),
  CONSTRAINT fk_disputes_order FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT fk_disputes_applicant FOREIGN KEY (applicant_id) REFERENCES users (id),
  CONSTRAINT fk_disputes_resolver FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
