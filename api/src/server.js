import pg from 'pg';
import { createApp } from './app.js';

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
db.on('error', () => console.error('database connection lost'));
const server = createApp(db).listen(4000, () => console.log('API on port 4000'));

process.on('SIGTERM', () => server.close(() => db.end()));
