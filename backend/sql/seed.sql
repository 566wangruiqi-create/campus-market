USE campus_market;

-- 所有演示账号密码均为 123456。
-- password_hash 使用 Node.js crypto.scryptSync 生成，格式为 salt:hash。
INSERT INTO users (id, account, password_hash, name, role, phone, status) VALUES
(1, '2024001', 'bf6b8937aa248cb6a44dffe51b27769a:2942633521ab195cf0682f6ef5cfe1b63623d97190dd62046ab9456997957ca71287c7edb9241d4d40e33fe78ea0ed7bb6579b828581c439e297d07c8b999ae4', '王瑞琪', 'student', '13800138001', 'active'),
(2, '2024002', 'fb105de8f0652c2c4d406f98c6c320ec:6542dd6688f49ade35d057efe1f21b181d3d905422a36bfc9b46e647d4cc2f130b8d76f7e910b99cfe417b475e053883e0ed53411794d62bf18789e71c0c6542', '姚伊宸', 'student', '13800138002', 'active'),
(3, '2024003', 'dc2be773fda8c3fbe39477b4a561f9b7:3655633312c544a2e6d98053b7ca45831a61795fcae409cc4a3ffcd15ac301408bd364a06880080b4faf81784b693d2af135b27de3bf823a628991fdff7d20d4', '黄燕萍', 'student', '13800138003', 'active'),
(4, '2024004', '9bcef888a74b91a67abb1d4c54828769:b03e1e337b62225de25582c638f2d80bdbd8076a22a771b39d2b911bf270ff9a1ad7ac426405cc0d4bfc7465636ddb186b52e309f2e387349f938888bdfdca97', '姚雨彤', 'student', '13800138004', 'active'),
(5, '2024005', 'a0031f1e03c120dc4b432b92a649035e:9c5102161a05b40ae99e1581e5398c08da10475554cb4036f7862a4f843c5e7045dc51ad1a0490ea4f63d35bb31242dbde7561f7ab67c4a8d5023838f008ba1e', '崔婉婉', 'student', '13800138005', 'active'),
(6, 'admin', '7417755b30fc21b14a064710adc2d5b8:0c9b336de0cee35f90440a730f1adaa8c9ca356c35a8fab3cf21b817797a1813cac25b0351c9298ddf7d2f95daeecc81d5f1748f6f27580281c7fd4436140a28', '陈佳瑶', 'admin', 'admin', 'active');

INSERT INTO items
(id, publisher_id, title, category, price, condition_label, description, pickup_location, contact, status, review_note, reviewed_by, reviewed_at, views, created_at)
VALUES
(1, 1, '全新《数据结构》教材', '书籍', 25.00, '九成新', '正版教材，只有前几页有少量笔记。', '图书馆一楼自提点', '13800138001', 'sold', '审核通过', 6, '2026-06-17 09:00:00', 32, '2026-06-16 10:30:00'),
(2, 2, '小米手环 7 Pro', '电子产品', 180.00, '八成新', '使用半年，功能正常，附原装充电线。', '东区 3 号宿舍楼下', '微信：xiaoyao2024', 'published', '审核通过', 6, '2026-06-19 09:00:00', 56, '2026-06-18 14:20:00'),
(3, 3, '宿舍折叠桌', '生活用品', 35.00, '八成新', '桌面干净，折叠结构完好，毕业搬宿舍出。', '西区快递站旁', 'QQ：2300456789', 'published', '审核通过', 6, '2026-06-20 09:30:00', 18, '2026-06-19 16:40:00'),
(4, 4, '羽毛球拍一对', '运动', 60.00, '七成新', '两支球拍，送三个羽毛球，适合日常锻炼。', '体育馆南门', '13800138004', 'trading', '审核通过', 6, '2026-06-20 11:00:00', 44, '2026-06-19 19:15:00'),
(5, 5, '简约连帽卫衣', '服饰', 45.00, '九成新', 'M 码，只穿过两次，清洗后保存。', '南区食堂门口', '微信：wanwan05', 'pending', NULL, NULL, NULL, 3, '2026-06-21 08:20:00'),
(6, 1, '桌面收纳盒', '生活用品', 12.00, '八成新', '三个分格，适合放文具和小物件。', '图书馆东门', '13800138001', 'published', '审核通过', 6, '2026-06-21 09:00:00', 9, '2026-06-21 08:40:00');

INSERT INTO orders
(id, order_no, item_id, buyer_id, seller_id, amount, buyer_contact, seller_contact, pickup_location, note, status, paid_at, created_at)
VALUES
(1, 'CM202606180001', 1, 2, 1, 25.00, '13800138002', '13800138001', '图书馆一楼自提点', '晚上七点取', 'completed', '2026-06-18 11:00:00', '2026-06-18 10:55:00'),
(2, 'CM202606210002', 4, 1, 4, 60.00, '13800138001', '13800138004', '体育馆南门', '下午训练后取', 'disputed', '2026-06-21 09:30:00', '2026-06-21 09:25:00');

INSERT INTO disputes
(id, order_id, applicant_id, type, description, status, previous_order_status, created_at)
VALUES
(1, 2, 1, '联系不上对方', '已支付，但暂时联系不上卖家确认放置时间。', 'pending', 'waiting_place', '2026-06-21 10:00:00');

ALTER TABLE users AUTO_INCREMENT = 7;
ALTER TABLE items AUTO_INCREMENT = 7;
ALTER TABLE orders AUTO_INCREMENT = 3;
ALTER TABLE disputes AUTO_INCREMENT = 2;
