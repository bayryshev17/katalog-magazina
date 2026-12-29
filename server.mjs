import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT, createConfig } from './src/config.mjs';
import { createApp } from './src/app.mjs';
import { getAdmin } from './src/auth.mjs';

const envPath = path.join(PROJECT_ROOT, '.env');
if (fs.existsSync(envPath)) {
  try {
    process.loadEnvFile(envPath);
  } catch (error) {
    console.warn(`Не удалось прочитать .env: ${error.message}`);
  }
}

const config = createConfig();
const app = createApp({ config });
const db = app.locals.db;

const server = app.listen(config.port, config.host, () => {
  console.log('');
  console.log('Каталог запущен.');
  console.log(`Сайт:    http://localhost:${config.port}`);
  console.log(`Админка: http://localhost:${config.port}/admin`);
  console.log(`Данные:  ${config.dataDir}`);
  if (!getAdmin(db)) {
    console.log('Первый вход: откройте админку и создайте логин, пароль и номер WhatsApp.');
  }
  console.log('');
});

server.on('error', (error) => {
  console.error(`Не удалось запустить сервер: ${error.message}`);
  process.exitCode = 1;
});

const shutdown = () => {
  server.close(() => {
    try {
      db.close();
    } catch {
      // База уже закрыта.
    }
    process.exit(0);
  });

  const forceExit = setTimeout(() => process.exit(1), 5000);
  forceExit.unref();
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
