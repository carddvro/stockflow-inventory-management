-- =====================================================================
--  StockFlow demo data
--
--  Demo accounts (password for both: Password123!)
--    admin@stockflow.local  -> role admin
--    staff@stockflow.local  -> role staff
--  The hash below is bcrypt(cost 12) of "Password123!".
-- =====================================================================

INSERT INTO users (name, email, password_hash, role) VALUES
  ('Alice Admin', 'admin@stockflow.local', '$2a$12$QwYSoOXiEbjep.G.8XogMOwhHn34YCvfOS5Y2iksjelfygg4oHtZW', 'admin'),
  ('Sam Staff',   'staff@stockflow.local', '$2a$12$QwYSoOXiEbjep.G.8XogMOwhHn34YCvfOS5Y2iksjelfygg4oHtZW', 'staff');

INSERT INTO categories (name, description) VALUES
  ('Electronics',  'Phones, accessories and small electronic devices'),
  ('Stationery',   'Office and school supplies'),
  ('Beverages',    'Drinks and bottled water'),
  ('Cleaning',     'Household and office cleaning products'),
  ('Snacks',       'Packaged food and confectionery');

INSERT INTO suppliers (name, contact_person, phone, email, address) VALUES
  ('TechSource Ltd',      'Karim Yusupov',   '+998 90 123 45 67', 'orders@techsource.example',   'Tashkent, Amir Temur 12'),
  ('PaperWorks Supply',   'Dilnoza Rahimova','+998 91 234 56 78', 'sales@paperworks.example',    'Tashkent, Navoi 5'),
  ('FreshDrinks Co',      'Bobur Karimov',   '+998 93 345 67 89', 'hello@freshdrinks.example',   'Samarkand, Registan 3'),
  ('CleanPro Distributors','Nilufar Azimova','+998 94 456 78 90', 'info@cleanpro.example',       'Tashkent, Chilonzor 21');

INSERT INTO products (sku, name, description, image_url, category_id, supplier_id, cost_price, sale_price, quantity, reorder_level) VALUES
  ('EL-001', 'USB-C Charging Cable 1m',  'Braided nylon cable, 60W',                  'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=400', 1, 1, 2.50, 6.99, 120, 20),
  ('EL-002', 'Wireless Mouse',           '2.4 GHz optical mouse, 3 buttons',          'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=400', 1, 1, 7.00, 15.99, 35, 10),
  ('EL-003', 'Power Bank 10000mAh',      'Dual USB output, LED indicator',            'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=400', 1, 1, 11.00, 24.99, 8, 10),
  ('EL-004', 'Bluetooth Earbuds',        'In-ear, 20h battery with case',             'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=400', 1, 1, 14.00, 34.99, 22, 8),
  ('ST-001', 'A4 Copy Paper 500 sheets', '80 g/m2 white office paper',                'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?w=400', 2, 2, 3.20, 5.49, 200, 50),
  ('ST-002', 'Ballpoint Pen Blue (x10)', 'Pack of ten pens',                           'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?w=400', 2, 2, 1.10, 2.99, 4, 15),
  ('ST-003', 'Spiral Notebook A5',       '120 pages, ruled',                           'https://images.unsplash.com/photo-1531346878377-a5be20888e57?w=400', 2, 2, 0.90, 2.49, 60, 20),
  ('ST-004', 'Stapler Standard',         'Metal stapler, 20 sheets',                   'https://images.unsplash.com/photo-1588702547923-7093a6c3ba33?w=400', 2, 2, 2.40, 5.99, 15, 5),
  ('BV-001', 'Mineral Water 0.5L (x12)', 'Still water, 12 bottles',                    'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?w=400', 3, 3, 2.00, 4.49, 90, 30),
  ('BV-002', 'Green Tea 100 bags',       'Premium green tea',                          'https://images.unsplash.com/photo-1556881286-fc6915169721?w=400', 3, 3, 3.00, 6.99, 25, 10),
  ('BV-003', 'Orange Juice 1L',          'Not from concentrate',                       'https://images.unsplash.com/photo-1600271886742-f049cd451bba?w=400', 3, 3, 1.40, 2.99, 3, 12),
  ('CL-001', 'Multi-Surface Spray 750ml','Antibacterial cleaner',                      'https://images.unsplash.com/photo-1585421514738-01798e348b17?w=400', 4, 4, 1.80, 3.99, 40, 10),
  ('CL-002', 'Paper Towels (x6)',        'Two-ply kitchen rolls',                      'https://images.unsplash.com/photo-1584820927498-cfe5211fd8bf?w=400', 4, 4, 2.60, 5.49, 18, 10),
  ('SN-001', 'Chocolate Bar 100g',       'Milk chocolate',                             'https://images.unsplash.com/photo-1511381939415-e44015466834?w=400', 5, 3, 0.70, 1.49, 150, 40),
  ('SN-002', 'Salted Peanuts 200g',      'Roasted and salted',                         'https://images.unsplash.com/photo-1567892737950-30c4db37cd89?w=400', 5, 3, 0.95, 1.99, 0, 20);

-- Opening stock movements so that the audit log is not empty
INSERT INTO stock_movements (product_id, user_id, type, quantity, note, created_at)
SELECT p.id, 1, 'IN', p.quantity + 10, 'Opening stock', NOW() - INTERVAL '40 days'
FROM products p;

-- A few historical sales spread over the last month, with matching OUT movements
WITH s1 AS (
  INSERT INTO sales (user_id, customer_name, total_amount, created_at)
  VALUES (2, 'Walk-in customer', 0, NOW() - INTERVAL '25 days') RETURNING id
), i1 AS (
  INSERT INTO sale_items (sale_id, product_id, quantity, unit_price)
  SELECT id, 1, 3, 6.99 FROM s1
  UNION ALL SELECT id, 14, 5, 1.49 FROM s1
  RETURNING sale_id, product_id, quantity
)
INSERT INTO stock_movements (product_id, user_id, type, quantity, note, created_at)
SELECT product_id, 2, 'OUT', quantity, 'Sale #' || sale_id, NOW() - INTERVAL '25 days' FROM i1;

WITH s2 AS (
  INSERT INTO sales (user_id, customer_name, total_amount, created_at)
  VALUES (2, 'Office Plus LLC', 0, NOW() - INTERVAL '18 days') RETURNING id
), i2 AS (
  INSERT INTO sale_items (sale_id, product_id, quantity, unit_price)
  SELECT id, 5, 10, 5.49 FROM s2
  UNION ALL SELECT id, 6, 4, 2.99 FROM s2
  UNION ALL SELECT id, 8, 2, 5.99 FROM s2
  RETURNING sale_id, product_id, quantity
)
INSERT INTO stock_movements (product_id, user_id, type, quantity, note, created_at)
SELECT product_id, 2, 'OUT', quantity, 'Sale #' || sale_id, NOW() - INTERVAL '18 days' FROM i2;

WITH s3 AS (
  INSERT INTO sales (user_id, customer_name, total_amount, created_at)
  VALUES (1, 'Walk-in customer', 0, NOW() - INTERVAL '9 days') RETURNING id
), i3 AS (
  INSERT INTO sale_items (sale_id, product_id, quantity, unit_price)
  SELECT id, 2, 1, 15.99 FROM s3
  UNION ALL SELECT id, 4, 1, 34.99 FROM s3
  RETURNING sale_id, product_id, quantity
)
INSERT INTO stock_movements (product_id, user_id, type, quantity, note, created_at)
SELECT product_id, 1, 'OUT', quantity, 'Sale #' || sale_id, NOW() - INTERVAL '9 days' FROM i3;

WITH s4 AS (
  INSERT INTO sales (user_id, customer_name, total_amount, created_at)
  VALUES (2, 'Cafe Aroma', 0, NOW() - INTERVAL '2 days') RETURNING id
), i4 AS (
  INSERT INTO sale_items (sale_id, product_id, quantity, unit_price)
  SELECT id, 9, 6, 4.49 FROM s4
  UNION ALL SELECT id, 11, 7, 2.99 FROM s4
  UNION ALL SELECT id, 15, 20, 1.99 FROM s4
  RETURNING sale_id, product_id, quantity
)
INSERT INTO stock_movements (product_id, user_id, type, quantity, note, created_at)
SELECT product_id, 2, 'OUT', quantity, 'Sale #' || sale_id, NOW() - INTERVAL '2 days' FROM i4;

-- Recalculate sale totals from their lines
UPDATE sales s
SET total_amount = sub.total
FROM (SELECT sale_id, SUM(quantity * unit_price) AS total FROM sale_items GROUP BY sale_id) sub
WHERE s.id = sub.sale_id;
