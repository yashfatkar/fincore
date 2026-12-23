import express from 'express';
import { authRoutes } from './auth.js';
import { walletRoutes } from './wallet.js';
import { paymentRoutes, webhookRoutes } from './payments.js';
import { assistantRoutes } from './assistant.js';
import { pickProvider } from './providers.js';
import { customerRoutes, staffRoutes } from './support.js';

export function createApp(db) {
  const app = express();
  // Must come before express.json, to keep the raw body
  app.use('/webhooks', webhookRoutes(db, process.env.PAYMENT_WEBHOOK_SECRET));
  app.use(express.json({ limit: '10kb' }));
  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  app.get('/ready', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ error: 'database unavailable' });
    }
  });
  app.use('/auth', authRoutes(db));
  app.use('/wallet', walletRoutes(db));
  app.use('/payments', paymentRoutes(db));
  app.use('/assistant', assistantRoutes(db, pickProvider(process.env), process.env.AI_ENABLED !== 'false'));
  app.use('/staff', staffRoutes(db));
  app.use('/customer', customerRoutes(db));
  // Never show stack traces to users
  app.use((err, req, res, next) => {
    const status = err.status ?? 500;
    if (status === 500) console.error(err.message);
    const message = err.expose ? err.message : status === 500 ? 'something went wrong' : 'bad request';
    res.status(status).json({ error: message });
  });
  return app;
}
