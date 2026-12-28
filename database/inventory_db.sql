CREATE DATABASE inventory_db;

USE inventory_db;

CREATE TABLE products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id VARCHAR(50) UNIQUE NOT NULL,
    product_name VARCHAR(100) NOT NULL,
    category VARCHAR(100) NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    quantity INT NOT NULL
);
INSERT INTO products
(product_id, product_name, category, unit_price, quantity)
VALUES
('P101', 'Laptop', 'Electronics', 45000, 10),
('P102', 'Mouse', 'Accessories', 500, 3),
('P103', 'Keyboard', 'Accessories', 1200, 8),
('P104', 'Monitor', 'Electronics', 12000, 4);
SELECT * FROM products;
USE inventory_db;
UPDATE products
SET category = 'Electronics'
WHERE product_id = 'P105';
SHOW DATABASES;
USE inventory_db;

SHOW TABLES;
USE inventory_db;

DESCRIBE products;
