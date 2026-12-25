// Make an account directly in the database.
//
// Used to mint the owner account, which cannot be made through the site: the
// join page needs an invitation, and an invitation needs an owner to issue it.
// Every account after the first comes from a link made in /accounts.
//
// The hash format must match src/lib/users.ts exactly -- `scrypt$<salt hex>$<hash
// hex>`, 64-byte key -- so this script verifies its own hash round-trips before
// it writes anything. A script that quietly wrote an unverifiable hash would
// lock the owner out of their own library.
//
// Usage:
//   node scripts/create-account.mjs --db=cookbook.local.db --username=dmarzari \
//     --display="D Marzari" --role=owner [--password=... | --password-file=...]
//
// Prefer --password-file on a shared machine. An argument is visible to anyone
// who can run `ps` while this is working, and it lands in the shell's history;
// a file can be given mode 600 and deleted afterwards.
//
// Prints the password on the last line. Nothing else prints it, and it is not
// recoverable afterwards -- only its hash is stored.
import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'crypto';

const KEY_LENGTH = 64;

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const at = a.indexOf('=');
    return at < 0 ? [a.replace(/^--/, ''), true] : [a.slice(2, at), a.slice(at + 1)];
  })
);

const dbPath = args.db || process.env.DATABASE_PATH || 'cookbook.local.db';
const rawUsername = args.username;
const display = args.display || rawUsername;
const role = args.role === 'owner' ? 'owner' : 'member';

if (!rawUsername) {
  console.error('Need --username=<name>');
  process.exit(1);
}

const normalizeUsername = (name) => (name || '').toLowerCase().replace(/\s+/g, '');

function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [scheme, saltHex, hashHex] = (stored || '').split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  if (expected.length === 0) return false;
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const username = normalizeUsername(rawUsername);
const password =
  args.password ||
  (args['password-file']
    ? readFileSync(args['password-file'], 'utf8').replace(/\r?\n$/, '')
    : randomBytes(18).toString('base64url'));

if (!password) {
  console.error('The password file is empty.');
  process.exit(1);
}

const hash = hashPassword(password);
if (!verifyPassword(password, hash) || verifyPassword(`${password}x`, hash)) {
  console.error('Refusing to write: the hash did not round-trip.');
  process.exit(1);
}

const db = new Database(dbPath);

// The app creates this on every connection open; repeated here so the script
// also works against a database the app has never touched.
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    display_name TEXT,
    role TEXT NOT NULL DEFAULT 'member',
    created_at TEXT
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username);
`);

const existing = db.prepare('SELECT id, role FROM users WHERE username = ?').get(username);

if (existing) {
  db.prepare('UPDATE users SET password_hash = ?, display_name = ?, role = ? WHERE id = ?').run(
    hash,
    display,
    role,
    existing.id
  );
  console.log(`Reset the password for "${username}" (${role}).`);
} else {
  if (role === 'owner') {
    const owner = db.prepare("SELECT username FROM users WHERE role = 'owner'").get();
    if (owner) {
      console.error(`There is already an owner: "${owner.username}". Refusing to make a second.`);
      process.exit(1);
    }
  }
  db.prepare(
    `INSERT INTO users (id, username, password_hash, display_name, role, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(randomUUID(), username, hash, display, role, new Date().toISOString());
  console.log(`Created "${username}" (${role}), display name "${display}".`);
}

// Everything in the database predates accounts, so it is the owner's. The app
// does this too on every connection open (src/lib/ownership.ts); repeated here
// because a freshly deployed process will have opened the database BEFORE this
// script gave it an owner to attribute anything to.
if (role === 'owner') {
  const owned = [
    'recipes', 'collections', 'sources', 'grocery_lists', 'meal_plan',
    'cook_logs', 'events', 'charcuterie_boards', 'charcuterie_pantry', 'ideas',
  ];
  const id = db.prepare('SELECT id FROM users WHERE username = ?').get(username).id;
  let claimed = 0;
  for (const table of owned) {
    const exists = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(table);
    if (!exists) continue;
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === 'owner_id')) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN owner_id TEXT`);
    }
    db.exec(`CREATE INDEX IF NOT EXISTS idx_${table}_owner ON ${table}(owner_id)`);
    claimed += db.prepare(`UPDATE ${table} SET owner_id = ? WHERE owner_id IS NULL`).run(id).changes;
  }
  console.log(`Attributed ${claimed} unowned rows to "${username}".`);
}

const total = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
console.log(`Accounts in ${dbPath}: ${total}`);
console.log(`username: ${username}`);
console.log(`password: ${password}`);

db.close();
