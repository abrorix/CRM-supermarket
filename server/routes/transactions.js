const express = require('express');
const { db } = require('../db');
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

function queryTransactions(queryParams) {
  const {
    type = 'all',
    reason = 'all',
    product_id = '',
    date_from = '',
    date_to = '',
    search = '',
    limit = '200',
  } = queryParams;

  const conditions = [];
  const params = [];

  if (type && type !== 'all') {
    conditions.push('t.type = ?');
    params.push(type);
  }
  if (reason && reason !== 'all') {
    conditions.push('t.reason = ?');
    params.push(reason);
  }
  if (product_id) {
    conditions.push('t.product_id = ?');
    params.push(Number(product_id));
  }
  if (date_from) {
    conditions.push('substr(t.transaction_date, 1, 10) >= ?');
    params.push(String(date_from));
  }
  if (date_to) {
    conditions.push('substr(t.transaction_date, 1, 10) <= ?');
    params.push(String(date_to));
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim().toLowerCase()}%`;
    conditions.push('(LOWER(p.name) LIKE ? OR LOWER(p.sku) LIKE ? OR LOWER(t.note) LIKE ?)');
    params.push(q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const maxRows = Math.min(1000, Math.max(1, Number(limit) || 200));

  const sql = `
    SELECT
      t.*,
      p.name AS product_name,
      p.sku AS product_sku,
      p.unit AS product_unit,
      p.category AS product_category,
      COALESCE(u.full_name, u.username, 'System') AS user_name
    FROM transactions t
    JOIN products p ON p.id = t.product_id
    LEFT JOIN users u ON u.id = t.user_id
    ${whereClause}
    ORDER BY t.transaction_date DESC, t.id DESC
    LIMIT ?
  `;

  return db.prepare(sql).all(...params, maxRows);
}

router.get('/', (req, res) => {
  const transactions = queryTransactions(req.query);
  res.json({ transactions });
});

router.get('/export', (req, res) => {
  const rows = queryTransactions({ ...req.query, limit: '1000' });
  const header = ['ID', 'Date', 'Type', 'Reason', 'SKU', 'Product', 'Quantity', 'Unit', 'UnitPrice', 'TotalAmount', 'StockAfter', 'User', 'Note'];
  const csvEscape = (val) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.transaction_date,
        r.type,
        r.reason,
        r.product_sku,
        r.product_name,
        r.quantity,
        r.product_unit,
        r.unit_price,
        r.total_amount,
        r.stock_after,
        r.user_name,
        r.note,
      ]
        .map(csvEscape)
        .join(',')
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ombor-kirim-chiqim.csv"');
  res.send('\uFEFF' + lines.join('\n'));
});

router.post('/', (req, res) => {
  const body = req.body || {};
  const productId = Number(body.product_id);
  const type = body.type === 'in' ? 'in' : body.type === 'out' ? 'out' : null;
  const qty = Number(body.quantity);
  const reason = String(body.reason || (type === 'in' ? 'purchase' : 'sale')).trim();
  const note = String(body.note || '').trim();
  const newExpiry = body.new_expiry_date ? String(body.new_expiry_date).trim() : null;
  const customDate = body.transaction_date ? String(body.transaction_date).trim() : null;

  if (!productId || !type) {
    return res.status(400).json({ error: 'INVALID_TRANSACTION' });
  }
  if (Number.isNaN(qty) || qty <= 0) {
    return res.status(400).json({ error: 'INVALID_QUANTITY' });
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
    if (!product) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: 'PRODUCT_NOT_FOUND' });
    }

    const currentQty = Number(product.quantity) || 0;
    if (type === 'out' && currentQty < qty) {
      db.exec('ROLLBACK');
      return res.status(400).json({
        error: 'INSUFFICIENT_STOCK',
        available: currentQty,
        unit: product.unit,
      });
    }

    const newQty = Number((type === 'in' ? currentQty + qty : currentQty - qty).toFixed(3));

    let unitPrice = body.unit_price !== undefined && body.unit_price !== '' && body.unit_price !== null
      ? Math.max(0, Number(body.unit_price) || 0)
      : null;

    if (unitPrice === null) {
      if (type === 'in') {
        unitPrice = Number(product.purchase_price) || 0;
      } else if (reason === 'write_off') {
        unitPrice = Number(product.purchase_price) || 0;
      } else {
        const discount = Number(product.discount_percent) || 0;
        unitPrice = Math.round((Number(product.selling_price) || 0) * (1 - discount / 100));
      }
    }

    const totalAmount = Math.round(unitPrice * qty);
    const txDate =
      customDate && /^\d{4}-\d{2}-\d{2}/.test(customDate)
        ? customDate.length === 10
          ? `${customDate} ${formatNowDateTime().slice(11)}`
          : customDate
        : formatNowDateTime();

    if (type === 'in' && newExpiry) {
      db.prepare(
        `UPDATE products SET quantity = ?, expiry_date = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
      ).run(newQty, newExpiry, productId);
    } else {
      db.prepare(
        `UPDATE products SET quantity = ?, updated_at = datetime('now', 'localtime') WHERE id = ?`
      ).run(newQty, productId);
    }

    const insertRes = db
      .prepare(
        `INSERT INTO transactions (
          product_id, type, reason, quantity, unit_price, total_amount,
          stock_after, note, user_id, transaction_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(productId, type, reason, qty, unitPrice, totalAmount, newQty, note, req.user.id, txDate);

    db.exec('COMMIT');

    const created = db
      .prepare(
        `SELECT t.*, p.name AS product_name, p.sku AS product_sku, p.unit AS product_unit,
                COALESCE(u.full_name, u.username, 'System') AS user_name
         FROM transactions t
         JOIN products p ON p.id = t.product_id
         LEFT JOIN users u ON u.id = t.user_id
         WHERE t.id = ?`
      )
      .get(Number(insertRes.lastInsertRowid));

    res.status(201).json({ transaction: created });
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({ error: 'TRANSACTION_FAILED', details: err.message });
  }
});

module.exports = router;
