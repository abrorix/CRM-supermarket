const express = require('express');
const { db } = require('../db');
const { hashPassword, verifyPassword, signToken, requireAuth } = require('../auth');

const router = express.Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '');

  if (!cleanUser || !cleanPass) {
    return res.status(400).json({ error: 'MISSING_CREDENTIALS' });
  }

  const user = db
    .prepare('SELECT id, username, full_name, role, password_hash FROM users WHERE LOWER(username) = ?')
    .get(cleanUser);

  if (!user || !verifyPassword(cleanPass, user.password_hash)) {
    return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
  }

  const token = signToken({
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    role: user.role,
  });

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
    },
  });
});

router.post('/register', (req, res) => {
  const { username, full_name, password } = req.body || {};
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanName = String(full_name || '').trim();
  const cleanPass = String(password || '');

  if (cleanUser.length < 3 || !/^[a-z0-9_.-]+$/.test(cleanUser)) {
    return res.status(400).json({ error: 'INVALID_USERNAME' });
  }
  if (cleanName.length < 2) {
    return res.status(400).json({ error: 'INVALID_FULL_NAME' });
  }
  if (cleanPass.length < 4) {
    return res.status(400).json({ error: 'WEAK_PASSWORD' });
  }

  const existing = db
    .prepare('SELECT id FROM users WHERE LOWER(username) = ?')
    .get(cleanUser);
  if (existing) {
    return res.status(409).json({ error: 'USERNAME_TAKEN' });
  }

  const passwordHash = hashPassword(cleanPass);
  const result = db
    .prepare('INSERT INTO users (username, full_name, role, password_hash) VALUES (?, ?, ?, ?)')
    .run(cleanUser, cleanName, 'manager', passwordHash);

  const user = {
    id: Number(result.lastInsertRowid),
    username: cleanUser,
    full_name: cleanName,
    role: 'manager',
  };
  const token = signToken(user);

  res.status(201).json({ token, user });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db
    .prepare('SELECT id, username, full_name, role, created_at FROM users WHERE id = ?')
    .get(req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'USER_NOT_FOUND' });
  }
  res.json({ user });
});

router.post('/change-password', requireAuth, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!current_password || !new_password || String(new_password).length < 4) {
    return res.status(400).json({ error: 'WEAK_PASSWORD' });
  }

  const user = db
    .prepare('SELECT id, password_hash FROM users WHERE id = ?')
    .get(req.user.id);
  if (!user || !verifyPassword(String(current_password), user.password_hash)) {
    return res.status(401).json({ error: 'INVALID_CREDENTIALS' });
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(String(new_password)),
    user.id
  );
  res.json({ ok: true });
});

module.exports = router;
