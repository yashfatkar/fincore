import express from 'express';

export function createApp(db) {
  const app = express();
  app.use(express.json());
  // health: is the server running?
  app.get('/health', (req, res) => res.json({ status: 'ok' }));
  // ready: can the server reach the database?
  app.get('/ready', async (req, res) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ error: 'database unavailable' });
    }
  });
  return app;
}
