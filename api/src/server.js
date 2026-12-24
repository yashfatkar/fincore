import pg from 'pg';
import { createApp } from './app.js';

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 3000 });
db.on('error', () => console.error('database connection lost'));
const server = createApp(db).listen(process.env.PORT || 4000, () => console.log('API started'));

process.on('SIGTERM', () => server.close(() => db.end()));
