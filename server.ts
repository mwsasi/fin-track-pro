import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database('finance.db');
db.pragma('foreign_keys = ON');
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-key';

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    password TEXT
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    name TEXT,
    type TEXT, -- 'income' or 'expense'
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS banks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    name TEXT,
    balance REAL DEFAULT 0,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    category_id INTEGER,
    bank_id INTEGER,
    amount REAL,
    date TEXT,
    description TEXT,
    receipt_path TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(category_id) REFERENCES categories(id),
    FOREIGN KEY(bank_id) REFERENCES banks(id)
  );

  CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    category_id INTEGER,
    amount REAL,
    month TEXT, -- YYYY-MM
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(category_id) REFERENCES categories(id)
  );
`);

const app = express();
app.use(express.json());

// Request logger for debugging
app.use((req, res, next) => {
  const start = Date.now();
  console.log(`[DEBUG] Incoming request: ${req.method} ${req.url}`);
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[DEBUG] Request finished: ${req.method} ${req.url} - Status: ${res.statusCode} - Duration: ${duration}ms`);
  });
  next();
});

// Error handling wrapper
const asyncHandler = (fn: any) => (req: any, res: any, next: any) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// File upload setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'uploads/';
    if (!fs.existsSync(dir)) fs.mkdirSync(dir);
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname);
  }
});
const upload = multer({ storage });

app.use('/uploads', express.static('uploads'));

// Auth Middleware
const authenticate = (req: any, res: any, next: any) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    console.warn(`Unauthorized access attempt to ${req.url} - No token provided`);
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const token = authHeader.split(' ')[1];
  if (!token) {
    console.warn(`Unauthorized access attempt to ${req.url} - Malformed token`);
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { userId: number };
    req.userId = decoded.userId;
    next();
  } catch (err) {
    console.warn(`Unauthorized access attempt to ${req.url} - Invalid token`);
    res.status(401).json({ error: 'Invalid token' });
  }
};

// API Router
const apiRouter = express.Router();

// Debug middleware for API router
apiRouter.use((req, res, next) => {
  console.log(`[DEBUG] API Router hit: ${req.method} ${req.url}`);
  next();
});

// Auth Routes
apiRouter.post('/auth/signup', asyncHandler(async (req: any, res: any) => {
  const { email, password } = req.body;
  const hashedPassword = await bcrypt.hash(password, 10);
  try {
    const result = db.prepare('INSERT INTO users (email, password) VALUES (?, ?)').run(email, hashedPassword);
    const userId = result.lastInsertRowid;
    
    // Default categories
    const defaultCategories = [
      ['Fuel', 'expense'], ['House expenses', 'expense'], ['Tea', 'expense'], 
      ['Food', 'expense'], ['Bike Accessories', 'expense'], ['Bike repair', 'expense'],
      ['Parcel expenses', 'expense'], ['Haircut', 'expense'], ['Medical expenses', 'expense'],
      ['Mobile top up', 'expense'], ['Internet top up', 'expense'], ['Entertainment', 'expense'],
      ['Salary', 'income'], ['Freelance', 'income'], ['Brought Forward', 'income'],
      ['Savings', 'expense']
    ];
    const stmt = db.prepare('INSERT INTO categories (user_id, name, type) VALUES (?, ?, ?)');
    defaultCategories.forEach(([name, type]) => stmt.run(userId, name, type));

    // Default banks
    const defaultBanks = ['Commercial Bank', 'Amana Takaful', 'HNB', 'Cash'];
    const bankStmt = db.prepare('INSERT INTO banks (user_id, name, balance) VALUES (?, ?, ?)');
    defaultBanks.forEach(name => bankStmt.run(userId, name, 0));

    const token = jwt.sign({ userId }, JWT_SECRET);
    res.json({ token, userId });
  } catch (err) {
    res.status(400).json({ error: 'Email already exists' });
  }
}));

apiRouter.post('/auth/login', asyncHandler(async (req: any, res: any) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = jwt.sign({ userId: user.id }, JWT_SECRET);
  res.json({ token, userId: user.id });
}));

// Categories
apiRouter.get('/categories', authenticate, asyncHandler(async (req: any, res: any) => {
  const categories = db.prepare('SELECT * FROM categories WHERE user_id = ?').all(req.userId);
  res.json(categories);
}));

apiRouter.post('/categories', authenticate, asyncHandler(async (req: any, res: any) => {
  const { name, type } = req.body;
  const result = db.prepare('INSERT INTO categories (user_id, name, type) VALUES (?, ?, ?)').run(req.userId, name, type);
  res.json({ id: result.lastInsertRowid, name, type });
}));

apiRouter.put('/categories/:id', authenticate, asyncHandler(async (req: any, res: any) => {
  const { name, type } = req.body;
  const category = db.prepare('SELECT * FROM categories WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!category) return res.status(404).json({ error: 'Category not found' });
  
  db.prepare('UPDATE categories SET name = ?, type = ? WHERE id = ?').run(name, type, req.params.id);
  res.json({ success: true });
}));

apiRouter.delete('/categories/:id', authenticate, asyncHandler(async (req: any, res: any) => {
  const category = db.prepare('SELECT * FROM categories WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!category) return res.status(404).json({ error: 'Category not found' });
  
  // Check if category is used in transactions
  const used = db.prepare('SELECT id FROM transactions WHERE category_id = ? LIMIT 1').get(req.params.id);
  if (used) return res.status(400).json({ error: 'Category is in use and cannot be deleted' });
  
  db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
  res.json({ success: true });
}));

// Banks
apiRouter.get('/banks', authenticate, asyncHandler(async (req: any, res: any) => {
  const banks = db.prepare('SELECT * FROM banks WHERE user_id = ?').all(req.userId);
  res.json(banks);
}));

apiRouter.post('/banks', authenticate, asyncHandler(async (req: any, res: any) => {
  const { name, balance } = req.body;
  const result = db.prepare('INSERT INTO banks (user_id, name, balance) VALUES (?, ?, ?)').run(req.userId, name, balance || 0);
  res.json({ id: result.lastInsertRowid, name, balance });
}));

apiRouter.put('/banks/:id', authenticate, asyncHandler(async (req: any, res: any) => {
  const { name, balance } = req.body;
  const bank = db.prepare('SELECT * FROM banks WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!bank) return res.status(404).json({ error: 'Bank not found' });
  
  db.prepare('UPDATE banks SET name = ?, balance = ? WHERE id = ?').run(name, balance || 0, req.params.id);
  res.json({ success: true });
}));

apiRouter.delete('/banks/:id', authenticate, asyncHandler(async (req: any, res: any) => {
  const bank = db.prepare('SELECT * FROM banks WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!bank) return res.status(404).json({ error: 'Bank not found' });
  
  // Check if bank is used in transactions
  const used = db.prepare('SELECT id FROM transactions WHERE bank_id = ? LIMIT 1').get(req.params.id);
  if (used) return res.status(400).json({ error: 'Bank is in use and cannot be deleted' });
  
  db.prepare('DELETE FROM banks WHERE id = ?').run(req.params.id);
  res.json({ success: true });
}));

// Transactions
apiRouter.get('/transactions', authenticate, asyncHandler(async (req: any, res: any) => {
  const transactions = db.prepare(`
    SELECT t.*, c.name as category_name, c.type as category_type, b.name as bank_name
    FROM transactions t
    JOIN categories c ON t.category_id = c.id
    LEFT JOIN banks b ON t.bank_id = b.id
    WHERE t.user_id = ?
    ORDER BY t.date DESC
  `).all(req.userId);
  res.json(transactions);
}));

apiRouter.post('/transactions', authenticate, upload.single('receipt'), asyncHandler(async (req: any, res: any) => {
  const { category_id, bank_id, amount, date, description } = req.body;
  const numAmount = Number(amount);
  const receipt_path = req.file ? `/uploads/${req.file.filename}` : null;
  
  const bid = (bank_id === "" || bank_id === "null" || !bank_id) ? null : bank_id;

  const result = db.prepare(`
    INSERT INTO transactions (user_id, category_id, bank_id, amount, date, description, receipt_path)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(req.userId, category_id, bid, numAmount, date, description, receipt_path);

  // Update bank balance
  const category = db.prepare('SELECT type FROM categories WHERE id = ?').get(category_id);
  if (bid && category) {
    const multiplier = category.type === 'income' ? 1 : -1;
    db.prepare('UPDATE banks SET balance = balance + ? WHERE id = ?').run(numAmount * multiplier, bid);
  }

  res.json({ id: result.lastInsertRowid });
}));

apiRouter.put('/transactions/:id', authenticate, upload.single('receipt'), asyncHandler(async (req: any, res: any) => {
  const { category_id, bank_id, amount, date, description } = req.body;
  const numAmount = Number(amount);
  const transaction = db.prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!transaction) return res.status(404).json({ error: 'Not found' });

  const bid = (bank_id === "" || bank_id === "null" || !bank_id) ? null : bank_id;

  // Revert old balance
  const oldCategory = db.prepare('SELECT type FROM categories WHERE id = ?').get(transaction.category_id);
  if (transaction.bank_id && oldCategory) {
    const multiplier = oldCategory.type === 'income' ? -1 : 1;
    db.prepare('UPDATE banks SET balance = balance + ? WHERE id = ?').run(transaction.amount * multiplier, transaction.bank_id);
  }

  const receipt_path = req.file ? `/uploads/${req.file.filename}` : transaction.receipt_path;
  
  db.prepare(`
    UPDATE transactions 
    SET category_id = ?, bank_id = ?, amount = ?, date = ?, description = ?, receipt_path = ?
    WHERE id = ?
  `).run(category_id, bid, numAmount, date, description, receipt_path, req.params.id);

  // Apply new balance
  const newCategory = db.prepare('SELECT type FROM categories WHERE id = ?').get(category_id);
  if (bid && newCategory) {
    const multiplier = newCategory.type === 'income' ? 1 : -1;
    db.prepare('UPDATE banks SET balance = balance + ? WHERE id = ?').run(numAmount * multiplier, bid);
  }

  res.json({ success: true });
}));

apiRouter.delete('/transactions/:id', authenticate, asyncHandler(async (req: any, res: any) => {
  const transaction = db.prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!transaction) return res.status(404).json({ error: 'Not found' });

  const category = db.prepare('SELECT type FROM categories WHERE id = ?').get(transaction.category_id);
  if (transaction.bank_id && category) {
    const multiplier = category.type === 'income' ? -1 : 1;
    db.prepare('UPDATE banks SET balance = balance + ? WHERE id = ?').run(transaction.amount * multiplier, transaction.bank_id);
  }

  db.prepare('DELETE FROM transactions WHERE id = ?').run(req.params.id);
  res.json({ success: true });
}));

// Budgets
apiRouter.get('/budgets', authenticate, asyncHandler(async (req: any, res: any) => {
  const budgets = db.prepare(`
    SELECT b.*, c.name as category_name
    FROM budgets b
    JOIN categories c ON b.category_id = c.id
    WHERE b.user_id = ?
  `).all(req.userId);
  res.json(budgets);
}));

apiRouter.post('/budgets', authenticate, asyncHandler(async (req: any, res: any) => {
  const { category_id, amount, month } = req.body;
  const existing = db.prepare('SELECT id FROM budgets WHERE user_id = ? AND category_id = ? AND month = ?').get(req.userId, category_id, month);
  
  if (existing) {
    db.prepare('UPDATE budgets SET amount = ? WHERE id = ?').run(amount, existing.id);
    res.json({ id: existing.id });
  } else {
    const result = db.prepare('INSERT INTO budgets (user_id, category_id, amount, month) VALUES (?, ?, ?, ?)').run(req.userId, category_id, amount, month);
    res.json({ id: result.lastInsertRowid });
  }
}));

// Global error handler - MUST be defined as a function but not yet mounted
const globalErrorHandler = (err: any, req: any, res: any, next: any) => {
  console.error('[ERROR] Global Error Handler:', err);
  if (res.headersSent) return next(err);
  
  const status = err.status || 500;
  const message = err.message || 'Internal Server Error';
  
  // Check if it's an API request
  if (req.originalUrl.startsWith('/api')) {
    return res.status(status).json({ 
      error: message,
      code: err.code,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
    });
  }
  
  next(err);
};

// Vite Integration
async function startServer() {
  console.log('[DEBUG] Starting server initialization...');
  
  // Mount API Router BEFORE Vite
  app.use('/api', apiRouter);

  // API 404 Handler - Catch unmatched /api routes before Vite handles them
  app.use('/api', (req, res) => {
    console.warn(`[DEBUG] API 404: ${req.method} ${req.originalUrl}`);
    res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  if (process.env.NODE_ENV !== 'production') {
    console.log('[DEBUG] Setting up Vite middleware...');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    console.log('[DEBUG] Setting up production static serving...');
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  // Global Error Handler - MUST BE LAST
  app.use(globalErrorHandler);

  const port = parseInt(process.env.PORT || '3000', 10);
  app.listen(port, '0.0.0.0', () => {
    console.log(`[DEBUG] Server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

