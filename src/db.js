import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'data', 'db.json');

const DEFAULT_DB = {
  users: [],        // { id, name, email, passwordHash, createdAt }
  accounts: [],      // { id, userId, type, provider, connectedAt, snapshot }
  transactions: [],  // { id, userId, date, description, amount, category, source }
  simulations: [],   // { id, userId, label, amount, months, result, createdAt }
  profile: []        // { userId, salary: { amount, frequency }, loans: [...], assets: [...], updatedAt }
};

function ensureDb() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
  }
}

function read() {
  ensureDb();
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  try {
    const parsed = JSON.parse(raw);
    // Merge in any top-level keys (like the new "profile" collection) that
    // don't exist yet in an older db.json, without touching existing data.
    return { ...structuredClone(DEFAULT_DB), ...parsed };
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}

// Simple write queue so concurrent requests don't stomp on each other's writes.
let writeChain = Promise.resolve();
function write(data) {
  writeChain = writeChain.then(
    () => fs.promises.writeFile(DB_PATH, JSON.stringify(data, null, 2))
  );
  return writeChain;
}

let idCounter = Date.now();
export function nextId(prefix) {
  idCounter += 1;
  return `${prefix}_${idCounter.toString(36)}`;
}

export const db = {
  get: () => read(),
  save: (data) => write(data)
};