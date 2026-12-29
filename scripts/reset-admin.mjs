import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { PROJECT_ROOT, createConfig } from '../src/config.mjs';
import { openDatabase } from '../src/db.mjs';
import { getAdmin, hashPassword, updateAdminCredentials } from '../src/auth.mjs';
import { validateLogin, validatePassword, UserError } from '../src/utils.mjs';

const envPath = path.join(PROJECT_ROOT, '.env');
if (fs.existsSync(envPath)) {
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Продолжаем с обычными переменными окружения.
  }
}

const config = createConfig();
const db = openDatabase(config);
const admin = getAdmin(db);

if (!admin) {
  db.close();
  console.error('Вход в админку ещё не создан. Откройте /admin и заполните первый запуск.');
  process.exit(1);
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: Boolean(process.stdin.isTTY),
});

const queuedLines = [];
let pendingAnswer = null;

rl.on('line', (line) => {
  if (pendingAnswer) {
    const resolve = pendingAnswer;
    pendingAnswer = null;
    resolve(line);
  } else {
    queuedLines.push(line);
  }
});

function nextLine() {
  if (queuedLines.length) return Promise.resolve(queuedLines.shift());
  return new Promise((resolve) => {
    pendingAnswer = resolve;
  });
}

function ask(question) {
  process.stdout.write(question);
  return nextLine();
}

function askHidden(question) {
  if (!process.stdin.isTTY) return ask(question);

  process.stdout.write(question);
  const originalWrite = rl._writeToOutput;
  rl._writeToOutput = () => {};

  return nextLine().then((answer) => {
    rl._writeToOutput = originalWrite;
    process.stdout.write('\n');
    return answer;
  });
}

try {
  console.log('');
  console.log('Сброс входа в админку. Текущий логин: ' + admin.login);
  console.log('Все устройства, где был открыт вход, будут разлогинены.');
  console.log('');

  const loginAnswer = await ask('Новый логин (оставьте пустым, чтобы не менять): ');
  const login = validateLogin(loginAnswer || admin.login);

  const password = await askHidden('Новый пароль (не меньше 8 символов): ');
  const repeat = await askHidden('Повторите новый пароль: ');
  validatePassword(password, repeat);

  const passwordHash = await hashPassword(password);
  updateAdminCredentials(db, { login, passwordHash });
  db.prepare('DELETE FROM sessions').run();

  console.log('');
  console.log('Готово. Логин и пароль изменены, старые входы закрыты.');
  console.log('Теперь можно войти в /admin.');
} catch (error) {
  if (error instanceof UserError) {
    console.error('');
    console.error(error.userMessage);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
} finally {
  rl.close();
  db.close();
}
