const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'ombor.sqlite');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'manager',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    sku TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL DEFAULT 'other',
    unit TEXT NOT NULL DEFAULT 'dona',
    purchase_price REAL NOT NULL DEFAULT 0,
    selling_price REAL NOT NULL DEFAULT 0,
    discount_percent REAL NOT NULL DEFAULT 0,
    quantity REAL NOT NULL DEFAULT 0,
    min_stock REAL NOT NULL DEFAULT 5,
    expiry_date TEXT,
    supplier TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK(type IN ('in', 'out')),
    reason TEXT NOT NULL DEFAULT 'sale',
    quantity REAL NOT NULL,
    unit_price REAL NOT NULL,
    total_amount REAL NOT NULL,
    stock_after REAL NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    transaction_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date);
  CREATE INDEX IF NOT EXISTS idx_transactions_product ON transactions(product_id);
  CREATE INDEX IF NOT EXISTS idx_products_expiry ON products(expiry_date);
`);

function formatLocalDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayStr() {
  return formatLocalDate(new Date());
}

function offsetDateStr(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return formatLocalDate(d);
}

function offsetDateTimeStr(days, hour = 12, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const datePart = formatLocalDate(d);
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${datePart} ${hh}:${mm}:00`;
}

function computeProductMeta(product, todayStr = getTodayStr()) {
  let daysLeft = null;
  let expiryStatus = 'none';
  let suggestedDiscount = 0;

  if (product.expiry_date) {
    const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
    const expMs = new Date(`${product.expiry_date}T00:00:00`).getTime();
    if (!Number.isNaN(expMs)) {
      daysLeft = Math.round((expMs - todayMs) / (1000 * 60 * 60 * 24));
      if (daysLeft < 0) {
        expiryStatus = 'expired';
        suggestedDiscount = 70;
      } else if (daysLeft <= 2) {
        expiryStatus = 'critical';
        suggestedDiscount = 50;
      } else if (daysLeft <= 7) {
        expiryStatus = 'warning';
        suggestedDiscount = 30;
      } else if (daysLeft <= 14) {
        expiryStatus = 'notice';
        suggestedDiscount = 15;
      } else {
        expiryStatus = 'fresh';
        suggestedDiscount = 0;
      }
    }
  }

  const qty = Number(product.quantity) || 0;
  const minStock = Number(product.min_stock) || 0;
  let stockStatus = 'ok';
  if (qty <= 0) {
    stockStatus = 'out';
  } else if (qty <= minStock) {
    stockStatus = 'low';
  }

  const discount = Number(product.discount_percent) || 0;
  const sellingPrice = Number(product.selling_price) || 0;
  const effectivePrice = Math.round(sellingPrice * (1 - discount / 100));

  return {
    ...product,
    days_left: daysLeft,
    expiry_status: expiryStatus,
    suggested_discount: suggestedDiscount,
    stock_status: stockStatus,
    effective_price: effectivePrice,
  };
}

function seedIfEmpty() {
  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (username, full_name, role, password_hash)
    VALUES (?, ?, ?, ?)
  `);

  const adminResult = insertUser.run('admin', 'Azizbek Karimov', 'admin', hashPassword('admin123'));
  insertUser.run('omborchi', 'Dilshod Tursunov', 'manager', hashPassword('ombor123'));
  const adminId = Number(adminResult.lastInsertRowid);

  const sampleProducts = [
    {
      name: 'Musaffo Sut 3.2% (1L)',
      sku: 'MILK-001',
      category: 'dairy',
      unit: 'dona',
      purchase_price: 9500,
      selling_price: 12500,
      discount_percent: 0,
      quantity: 28,
      min_stock: 15,
      expiry_date: offsetDateStr(1), // critical: tomorrow
      supplier: 'Musaffo Agro',
      notes: 'Sovutkich kamerada saqlanadi',
    },
    {
      name: 'Lactel Yogurt Qulupnay 290g',
      sku: 'DAIRY-002',
      category: 'dairy',
      unit: 'dona',
      purchase_price: 8000,
      selling_price: 11000,
      discount_percent: 0,
      quantity: 14,
      min_stock: 10,
      expiry_date: offsetDateStr(-2), // expired 2 days ago
      supplier: 'Lactel Distribution',
      notes: 'Muddati o\'tgan — zudlik bilan tekshirish',
    },
    {
      name: 'Coca-Cola Classic 1.5L',
      sku: 'DRINK-101',
      category: 'drinks',
      unit: 'dona',
      purchase_price: 10500,
      selling_price: 14000,
      discount_percent: 0,
      quantity: 120,
      min_stock: 30,
      expiry_date: offsetDateStr(180),
      supplier: 'CCI Uzbekistan',
      notes: 'Eng talabgir ichimlik',
    },
    {
      name: 'Hydrolife Gazsiz Suv 1.5L',
      sku: 'DRINK-102',
      category: 'drinks',
      unit: 'dona',
      purchase_price: 2800,
      selling_price: 4500,
      discount_percent: 0,
      quantity: 185,
      min_stock: 50,
      expiry_date: offsetDateStr(320),
      supplier: 'Hydrolife Bottlers',
      notes: '',
    },
    {
      name: 'Toshkent Noni (Yangi)',
      sku: 'BAK-201',
      category: 'bakery',
      unit: 'dona',
      purchase_price: 3500,
      selling_price: 5000,
      discount_percent: 30,
      quantity: 18,
      min_stock: 20,
      expiry_date: offsetDateStr(0), // expires today
      supplier: 'Chorsu Nonvoyxona',
      notes: 'Kunlik yangi partiya',
    },
    {
      name: 'Alpen Gold Shokolad 85g',
      sku: 'BAK-202',
      category: 'bakery',
      unit: 'dona',
      purchase_price: 11000,
      selling_price: 15500,
      discount_percent: 0,
      quantity: 44,
      min_stock: 12,
      expiry_date: offsetDateStr(12), // notice
      supplier: 'Mondelez Trade',
      notes: '',
    },
    {
      name: 'Qizil Olma (Samarqand)',
      sku: 'PROD-301',
      category: 'produce',
      unit: 'kg',
      purchase_price: 11000,
      selling_price: 16000,
      discount_percent: 0,
      quantity: 62,
      min_stock: 20,
      expiry_date: offsetDateStr(5), // warning
      supplier: 'Samarqand Bog\'lari',
      notes: '1-nav sara olma',
    },
    {
      name: 'Banan Ekvador',
      sku: 'PROD-302',
      category: 'produce',
      unit: 'kg',
      purchase_price: 18000,
      selling_price: 24000,
      discount_percent: 25,
      quantity: 9,
      min_stock: 15,
      expiry_date: offsetDateStr(2), // critical + low stock
      supplier: 'Import Fruit',
      notes: 'Kam qoldi, yangi buyurtma kerak',
    },
    {
      name: 'Sherin Doktorlik Kolbasasi',
      sku: 'MEAT-401',
      category: 'meat',
      unit: 'kg',
      purchase_price: 54000,
      selling_price: 72000,
      discount_percent: 0,
      quantity: 16,
      min_stock: 10,
      expiry_date: offsetDateStr(6), // warning
      supplier: 'Sherin Meat',
      notes: '',
    },
    {
      name: 'Tovuq Filesi (Sovutilgan)',
      sku: 'MEAT-402',
      category: 'meat',
      unit: 'kg',
      purchase_price: 38000,
      selling_price: 49000,
      discount_percent: 0,
      quantity: 4,
      min_stock: 12,
      expiry_date: offsetDateStr(1), // critical + low stock
      supplier: 'Parranda Farm',
      notes: '',
    },
    {
      name: 'Oltin Don Kungaboqar Yog\'i 1L',
      sku: 'GROC-501',
      category: 'grocery',
      unit: 'dona',
      purchase_price: 17500,
      selling_price: 23000,
      discount_percent: 0,
      quantity: 74,
      min_stock: 20,
      expiry_date: offsetDateStr(240),
      supplier: 'Maslo Trade',
      notes: '',
    },
    {
      name: 'Lazer Guruch 1kg',
      sku: 'GROC-502',
      category: 'grocery',
      unit: 'kg',
      purchase_price: 22000,
      selling_price: 28500,
      discount_percent: 0,
      quantity: 95,
      min_stock: 25,
      expiry_date: offsetDateStr(300),
      supplier: 'Xorazm Don',
      notes: '',
    },
    {
      name: 'Fairy Limon Idish Yuvish 450ml',
      sku: 'HOME-601',
      category: 'household',
      unit: 'dona',
      purchase_price: 16000,
      selling_price: 22000,
      discount_percent: 0,
      quantity: 0,
      min_stock: 10,
      expiry_date: null,
      supplier: 'P&G Uz',
      notes: 'Tugagan — qayta kirim kutilmoqda',
    },
    {
      name: 'Ariel Kir Yuvish Kukuni 3kg',
      sku: 'HOME-602',
      category: 'household',
      unit: 'dona',
      purchase_price: 68000,
      selling_price: 89000,
      discount_percent: 0,
      quantity: 21,
      min_stock: 8,
      expiry_date: null,
      supplier: 'P&G Uz',
      notes: '',
    },
  ];

  const insertProduct = db.prepare(`
    INSERT INTO products (
      name, sku, category, unit, purchase_price, selling_price,
      discount_percent, quantity, min_stock, expiry_date, supplier, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const productIds = {};
  for (const p of sampleProducts) {
    const res = insertProduct.run(
      p.name,
      p.sku,
      p.category,
      p.unit,
      p.purchase_price,
      p.selling_price,
      p.discount_percent,
      p.quantity,
      p.min_stock,
      p.expiry_date,
      p.supplier,
      p.notes
    );
    productIds[p.sku] = { id: Number(res.lastInsertRowid), ...p };
  }

  const insertTx = db.prepare(`
    INSERT INTO transactions (
      product_id, type, reason, quantity, unit_price, total_amount,
      stock_after, note, user_id, transaction_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Multi-day history + rich today's sales for daily top-seller rankings
  const txRows = [
    // 5 days ago - Kirim
    { sku: 'DRINK-101', type: 'in', reason: 'purchase', qty: 160, days: -5, h: 9, m: 15, note: 'Asosiy omborga kirim' },
    { sku: 'DRINK-102', type: 'in', reason: 'purchase', qty: 240, days: -5, h: 9, m: 30, note: 'Yangi partiya' },
    { sku: 'GROC-501', type: 'in', reason: 'purchase', qty: 90, days: -4, h: 10, m: 10, note: 'Omborga qabul' },
    { sku: 'GROC-502', type: 'in', reason: 'purchase', qty: 110, days: -4, h: 11, m: 5, note: 'Xorazm partiyasi' },
    { sku: 'PROD-301', type: 'in', reason: 'purchase', qty: 85, days: -3, h: 8, m: 45, note: 'Samarqand bog\'idan' },
    { sku: 'MILK-001', type: 'in', reason: 'purchase', qty: 60, days: -2, h: 7, m: 30, note: 'Ertalabki sut' },
    { sku: 'BAK-201', type: 'in', reason: 'purchase', qty: 50, days: -1, h: 6, m: 45, note: 'Nonvoyxonadan' },
    // Past days sales
    { sku: 'DRINK-101', type: 'out', reason: 'sale', qty: 24, days: -3, h: 15, m: 20, note: 'Kassadan sotuv' },
    { sku: 'DRINK-102', type: 'out', reason: 'sale', qty: 32, days: -3, h: 18, m: 10, note: 'Kassadan sotuv' },
    { sku: 'GROC-501', type: 'out', reason: 'sale', qty: 10, days: -2, h: 14, m: 40, note: 'Chakana sotuv' },
    { sku: 'PROD-301', type: 'out', reason: 'sale', qty: 15, days: -2, h: 16, m: 5, note: 'Chakana sotuv' },
    { sku: 'MILK-001', type: 'out', reason: 'sale', qty: 19, days: -1, h: 11, m: 25, note: 'Kundalik sotuv' },
    { sku: 'DRINK-101', type: 'out', reason: 'sale', qty: 22, days: -1, h: 17, m: 50, note: 'Kechki sotuv' },
    { sku: 'BAK-201', type: 'out', reason: 'sale', qty: 20, days: -1, h: 19, m: 10, note: 'Chegirmali sotuv' },
    { sku: 'DAIRY-002', type: 'out', reason: 'write_off', qty: 4, days: -1, h: 20, m: 0, note: 'Muddati o\'tgan qismi chiqarildi' },
    // TODAY Kirim & Chiqim (drives daily top-selling leaderboard)
    { sku: 'BAK-201', type: 'in', reason: 'purchase', qty: 40, days: 0, h: 7, m: 0, note: 'Ertalabki yangi non' },
    { sku: 'DRINK-102', type: 'out', reason: 'sale', qty: 38, days: 0, h: 9, m: 40, note: 'Ertalabki chakana sotuv' },
    { sku: 'DRINK-101', type: 'out', reason: 'sale', qty: 29, days: 0, h: 10, m: 15, note: 'Tushlik oldi sotuv' },
    { sku: 'BAK-201', type: 'out', reason: 'sale', qty: 26, days: 0, h: 10, m: 35, note: 'Kundalik non sotuvi' },
    { sku: 'MILK-001', type: 'out', reason: 'sale', qty: 17, days: 0, h: 11, m: 12, note: 'Sut sotuvi' },
    { sku: 'PROD-301', type: 'out', reason: 'sale', qty: 14, days: 0, h: 11, m: 45, note: 'Olma sotuvi' },
    { sku: 'GROC-502', type: 'out', reason: 'sale', qty: 12, days: 0, h: 12, m: 5, note: 'Guruch sotuvi' },
    { sku: 'MEAT-401', type: 'out', reason: 'sale', qty: 6, days: 0, h: 12, m: 20, note: 'Kolbasa sotuvi' },
    { sku: 'BAK-202', type: 'out', reason: 'sale', qty: 11, days: 0, h: 12, m: 30, note: 'Shokolad sotuvi' },
    { sku: 'HOME-602', type: 'out', reason: 'sale', qty: 4, days: 0, h: 12, m: 45, note: 'Ariel sotuv' },
  ];

  for (const tx of txRows) {
    const p = productIds[tx.sku];
    if (!p) continue;
    const price =
      tx.type === 'in'
        ? p.purchase_price
        : Math.round(p.selling_price * (1 - (p.discount_percent || 0) / 100));
    const total = Math.round(price * tx.qty);
    insertTx.run(
      p.id,
      tx.type,
      tx.reason,
      tx.qty,
      price,
      total,
      p.quantity,
      tx.note,
      adminId,
      offsetDateTimeStr(tx.days, tx.h, tx.m)
    );
  }
}

seedIfEmpty();

module.exports = {
  db,
  getTodayStr,
  formatLocalDate,
  computeProductMeta,
};
