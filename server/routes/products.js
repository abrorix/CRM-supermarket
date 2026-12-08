const express = require('express');
const { db, getTodayStr, computeProductMeta } = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

function formatNowDateTime() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function generateSku(category) {
  const prefix = String(category || 'PRD').slice(0, 4).toUpperCase();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${rand}`;
}

router.get('/', (req, res) => {
  const { search = '', category = '', stock_status = '', expiry_status = '', sort = 'updated' } = req.query;
  const rows = db.prepare('SELECT * FROM products ORDER BY id DESC').all();
  const today = getTodayStr();

  let items = rows.map((r) => computeProductMeta(r, today));

  const q = String(search).trim().toLowerCase();
  if (q) {
    items = items.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.supplier || '').toLowerCase().includes(q)
    );
  }

  if (category && category !== 'all') {
    items = items.filter((p) => p.category === category);
  }

  if (stock_status && stock_status !== 'all') {
    items = items.filter((p) => p.stock_status === stock_status);
  }

  if (expiry_status && expiry_status !== 'all') {
    if (expiry_status === 'expiring') {
      items = items.filter((p) => ['expired', 'critical', 'warning', 'notice'].includes(p.expiry_status));
    } else {
      items = items.filter((p) => p.expiry_status === expiry_status);
    }
  }

  switch (sort) {
    case 'name':
      items.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'quantity_asc':
      items.sort((a, b) => a.quantity - b.quantity);
      break;
    case 'quantity_desc':
      items.sort((a, b) => b.quantity - a.quantity);
      break;
    case 'expiry':
      items.sort((a, b) => {
        if (a.days_left === null && b.days_left === null) return 0;
        if (a.days_left === null) return 1;
        if (b.days_left === null) return -1;
        return a.days_left - b.days_left;
      });
      break;
    case 'price_desc':
      items.sort((a, b) => b.selling_price - a.selling_price);
      break;
    default:
      items.sort((a, b) => b.id - a.id);
  }

  res.json({ products: items });
});

router.post('/', (req, res) => {
  const body = req.body || {};
  const name = String(body.name || '').trim();
  if (!name) {
    return res.status(400).json({ error: 'NAME_REQUIRED' });
  }

  const category = String(body.category || 'other').trim();
  let sku = String(body.sku || '').trim().toUpperCase();
  if (!sku) {
    sku = generateSku(category);
  }

  const unit = String(body.unit || 'dona').trim();
  const purchasePrice = Math.max(0, Number(body.purchase_price) || 0);
  const sellingPrice = Math.max(0, Number(body.selling_price) || 0);
  const discountPercent = Math.min(95, Math.max(0, Number(body.discount_percent) || 0));
  const quantity = Math.max(0, Number(body.quantity) || 0);
  const minStock = Math.max(0, Number(body.min_stock) || 5);
  const expiryDate = body.expiry_date ? String(body.expiry_date).trim() : null;
  const supplier = String(body.supplier || '').trim();
  const notes = String(body.notes || '').trim();

  const existingSku = db.prepare('SELECT id FROM products WHERE UPPER(sku) = ?').get(sku);
  if (existingSku) {
    return res.status(409).json({ error: 'SKU_EXISTS' });
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const resInsert = db
      .prepare(
        `INSERT INTO products (
          name, sku, category, unit, purchase_price, selling_price,
          discount_percent, quantity, min_stock, expiry_date, supplier, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name,
        sku,
        category,
        unit,
        purchasePrice,
        sellingPrice,
        discountPercent,
        quantity,
        minStock,
        expiryDate || null,
        supplier,
        notes
      );

    const productId = Number(resInsert.lastInsertRowid);

    if (quantity > 0) {
      db.prepare(
        `INSERT INTO transactions (
          product_id, type, reason, quantity, unit_price, total_amount,
          stock_after, note, user_id, transaction_date
        ) VALUES (?, 'in', 'purchase', ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        productId,
        quantity,
        purchasePrice,
        Math.round(quantity * purchasePrice),
        quantity,
        'Boshlang\'ich qoldiq / Начальный остаток',
        req.user.id,
        formatNowDateTime()
      );
    }

    db.exec('COMMIT');

    const created = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    res.status(201).json({ product: computeProductMeta(created) });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'CREATE_FAILED', details: err.message });
  }
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'PRODUCT_NOT_FOUND' });
  }

  const body = req.body || {};
  const name = String(body.name ?? existing.name).trim();
  if (!name) {
    return res.status(400).json({ error: 'NAME_REQUIRED' });
  }

  const sku = String(body.sku ?? existing.sku).trim().toUpperCase();
  const conflict = db.prepare('SELECT id FROM products WHERE UPPER(sku) = ? AND id != ?').get(sku, id);
  if (conflict) {
    return res.status(409).json({ error: 'SKU_EXISTS' });
  }

  const category = String(body.category ?? existing.category).trim();
  const unit = String(body.unit ?? existing.unit).trim();
  const purchasePrice = Math.max(0, Number(body.purchase_price ?? existing.purchase_price) || 0);
  const sellingPrice = Math.max(0, Number(body.selling_price ?? existing.selling_price) || 0);
  const discountPercent = Math.min(95, Math.max(0, Number(body.discount_percent ?? existing.discount_percent) || 0));
  const minStock = Math.max(0, Number(body.min_stock ?? existing.min_stock) || 0);
  const expiryDate =
    body.expiry_date === '' || body.expiry_date === null
      ? null
      : String(body.expiry_date ?? existing.expiry_date ?? '').trim() || null;
  const supplier = String(body.supplier ?? existing.supplier).trim();
  const notes = String(body.notes ?? existing.notes).trim();

  db.prepare(
    `UPDATE products SET
      name = ?, sku = ?, category = ?, unit = ?, purchase_price = ?, selling_price = ?,
      discount_percent = ?, min_stock = ?, expiry_date = ?, supplier = ?, notes = ?,
      updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    name,
    sku,
    category,
    unit,
    purchasePrice,
    sellingPrice,
    discountPercent,
    minStock,
    expiryDate,
    supplier,
    notes,
    id
  );

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json({ product: computeProductMeta(updated) });
});

router.patch('/:id/discount', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'PRODUCT_NOT_FOUND' });
  }

  const rawDiscount = Number(req.body?.discount_percent);
  if (Number.isNaN(rawDiscount) || rawDiscount < 0 || rawDiscount > 95) {
    return res.status(400).json({ error: 'INVALID_DISCOUNT' });
  }

  db.prepare(
    `UPDATE products SET discount_percent = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
  ).run(Math.round(rawDiscount), id);

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json({ product: computeProductMeta(updated) });
});

router.post('/apply-suggested-discounts', (req, res) => {
  const rows = db.prepare('SELECT * FROM products WHERE expiry_date IS NOT NULL AND quantity > 0').all();
  const today = getTodayStr();
  let updatedCount = 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    const updateStmt = db.prepare(
      `UPDATE products SET discount_percent = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
    );
    for (const row of rows) {
      const meta = computeProductMeta(row, today);
      if (meta.suggested_discount > 0 && meta.discount_percent < meta.suggested_discount) {
        updateStmt.run(meta.suggested_discount, row.id);
        updatedCount++;
      }
    }
    db.exec('COMMIT');
    res.json({ updated_count: updatedCount });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'BULK_DISCOUNT_FAILED' });
  }
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'PRODUCT_NOT_FOUND' });
  }
  db.prepare('DELETE FROM products WHERE id = ?').run(id);
  res.json({ ok: true });
});

module.exports = router;
