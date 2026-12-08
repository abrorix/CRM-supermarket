const express = require('express');
const { db, getTodayStr, formatLocalDate, computeProductMeta } = require('../db');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

router.get('/dashboard', (req, res) => {
  const todayStr = getTodayStr();
  const selectedDate =
    req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date))
      ? String(req.query.date)
      : todayStr;
  const rangeDays = Math.min(30, Math.max(7, Number(req.query.range) || 7));

  const rawProducts = db.prepare('SELECT * FROM products').all();
  const products = rawProducts.map((p) => computeProductMeta(p, todayStr));

  let totalUnits = 0;
  let inventoryCostValue = 0;
  let inventoryRetailValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let expiredCount = 0;
  let expiringSoonCount = 0;
  let discountedCount = 0;

  const categoryMap = new Map();

  for (const p of products) {
    const qty = Number(p.quantity) || 0;
    totalUnits += qty;
    inventoryCostValue += qty * (Number(p.purchase_price) || 0);
    inventoryRetailValue += qty * (Number(p.effective_price) || 0);

    if (p.stock_status === 'out') outOfStockCount++;
    else if (p.stock_status === 'low') lowStockCount++;

    if (p.expiry_status === 'expired') expiredCount++;
    else if (['critical', 'warning', 'notice'].includes(p.expiry_status)) expiringSoonCount++;

    if ((Number(p.discount_percent) || 0) > 0) discountedCount++;

    const catEntry = categoryMap.get(p.category) || {
      category: p.category,
      product_count: 0,
      total_units: 0,
      stock_value: 0,
    };
    catEntry.product_count++;
    catEntry.total_units += qty;
    catEntry.stock_value += Math.round(qty * (Number(p.effective_price) || 0));
    categoryMap.set(p.category, catEntry);
  }

  // Daily summary for selectedDate
  const dailyRows = db
    .prepare(
      `SELECT type, reason, COUNT(*) AS tx_count, COALESCE(SUM(quantity), 0) AS units, COALESCE(SUM(total_amount), 0) AS amount
       FROM transactions
       WHERE substr(transaction_date, 1, 10) = ?
       GROUP BY type, reason`
    )
    .all(selectedDate);

  const dailySummary = {
    date: selectedDate,
    sales_count: 0,
    sales_units: 0,
    sales_revenue: 0,
    kirim_count: 0,
    kirim_units: 0,
    kirim_cost: 0,
    write_off_count: 0,
    write_off_units: 0,
  };

  for (const row of dailyRows) {
    if (row.type === 'out' && row.reason === 'sale') {
      dailySummary.sales_count += row.tx_count;
      dailySummary.sales_units += Number(row.units);
      dailySummary.sales_revenue += Number(row.amount);
    } else if (row.type === 'in') {
      dailySummary.kirim_count += row.tx_count;
      dailySummary.kirim_units += Number(row.units);
      dailySummary.kirim_cost += Number(row.amount);
    } else if (row.type === 'out' && row.reason === 'write_off') {
      dailySummary.write_off_count += row.tx_count;
      dailySummary.write_off_units += Number(row.units);
    }
  }

  // Top selling products on selectedDate
  const topSellingToday = db
    .prepare(
      `SELECT
         p.id, p.name, p.sku, p.category, p.unit, p.quantity AS current_stock,
         p.selling_price, p.discount_percent,
         SUM(t.quantity) AS units_sold,
         SUM(t.total_amount) AS revenue,
         COUNT(t.id) AS tx_count
       FROM transactions t
       JOIN products p ON p.id = t.product_id
       WHERE t.type = 'out' AND t.reason = 'sale' AND substr(t.transaction_date, 1, 10) = ?
       GROUP BY p.id
       ORDER BY units_sold DESC, revenue DESC
       LIMIT 10`
    )
    .all(selectedDate);

  // Top selling over rangeDays
  const startDateObj = new Date(`${todayStr}T00:00:00`);
  startDateObj.setDate(startDateObj.getDate() - (rangeDays - 1));
  const startDateStr = formatLocalDate(startDateObj);

  const topSellingPeriod = db
    .prepare(
      `SELECT
         p.id, p.name, p.sku, p.category, p.unit, p.quantity AS current_stock,
         SUM(t.quantity) AS units_sold,
         SUM(t.total_amount) AS revenue,
         COUNT(t.id) AS tx_count
       FROM transactions t
       JOIN products p ON p.id = t.product_id
       WHERE t.type = 'out' AND t.reason = 'sale' AND substr(t.transaction_date, 1, 10) >= ?
       GROUP BY p.id
       ORDER BY units_sold DESC, revenue DESC
       LIMIT 10`
    )
    .all(startDateStr);

  // Daily series for Kirim vs Chiqim chart
  const seriesRows = db
    .prepare(
      `SELECT
         substr(transaction_date, 1, 10) AS tx_date,
         type,
         COALESCE(SUM(quantity), 0) AS units,
         COALESCE(SUM(total_amount), 0) AS amount
       FROM transactions
       WHERE substr(transaction_date, 1, 10) >= ?
       GROUP BY tx_date, type`
    )
    .all(startDateStr);

  const seriesLookup = new Map();
  for (const r of seriesRows) {
    const cur = seriesLookup.get(r.tx_date) || {
      in_units: 0,
      out_units: 0,
      in_amount: 0,
      out_amount: 0,
    };
    if (r.type === 'in') {
      cur.in_units += Number(r.units);
      cur.in_amount += Number(r.amount);
    } else {
      cur.out_units += Number(r.units);
      cur.out_amount += Number(r.amount);
    }
    seriesLookup.set(r.tx_date, cur);
  }

  const dailySeries = [];
  for (let i = rangeDays - 1; i >= 0; i--) {
    const d = new Date(`${todayStr}T00:00:00`);
    d.setDate(d.getDate() - i);
    const dStr = formatLocalDate(d);
    const val = seriesLookup.get(dStr) || {
      in_units: 0,
      out_units: 0,
      in_amount: 0,
      out_amount: 0,
    };
    dailySeries.push({
      date: dStr,
      label: dStr.slice(5), // MM-DD
      ...val,
    });
  }

  // Expiry alerts sorted by urgency
  const expiryAlerts = products
    .filter((p) => ['expired', 'critical', 'warning', 'notice'].includes(p.expiry_status) && p.quantity > 0)
    .sort((a, b) => (a.days_left ?? 999) - (b.days_left ?? 999));

  // Low stock alerts
  const lowStockAlerts = products
    .filter((p) => p.stock_status === 'out' || p.stock_status === 'low')
    .sort((a, b) => a.quantity - b.quantity);

  const categories = Array.from(categoryMap.values()).sort((a, b) => b.stock_value - a.stock_value);

  res.json({
    kpis: {
      total_products: products.length,
      total_units: Number(totalUnits.toFixed(2)),
      inventory_cost_value: Math.round(inventoryCostValue),
      inventory_retail_value: Math.round(inventoryRetailValue),
      low_stock_count: lowStockCount,
      out_of_stock_count: outOfStockCount,
      expired_count: expiredCount,
      expiring_soon_count: expiringSoonCount,
      discounted_count: discountedCount,
    },
    daily_summary: dailySummary,
    top_selling_today: topSellingToday,
    top_selling_period: topSellingPeriod,
    daily_series: dailySeries,
    categories,
    expiry_alerts: expiryAlerts,
    low_stock_alerts: lowStockAlerts,
  });
});

module.exports = router;
