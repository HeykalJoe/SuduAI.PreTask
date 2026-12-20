require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { createDatabase } = require('./database');
const { createApp } = require('./app');

const port = process.env.PORT ? Number(process.env.PORT) : 3000;
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Invalid PORT. Set it to a whole number between 1 and 65535.');
  process.exitCode = 1;
} else {
  let db;
  let server;

  try {
    const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'orders.sqlite');
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });

    db = createDatabase(dbPath);
    const app = createApp({ db });
    server = app.listen(port);
    server.on('listening', () => {
      console.log(`Production orders API listening on http://localhost:${port}`);
    });
    server.on('error', (error) => {
      console.error(`Could not start API on port ${port}: ${error.message}`);
      db.close();
      process.exitCode = 1;
    });

    let shuttingDown = false;
    function shutdown() {
      if (shuttingDown) return;
      shuttingDown = true;
      server.close((error) => {
        if (error) {
          console.error(`Error while stopping API: ${error.message}`);
          process.exitCode = 1;
        }
        db.close();
      });
    }

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (error) {
    console.error(`Could not initialize production orders API: ${error.message}`);
    if (db) db.close();
    process.exitCode = 1;
  }
}
