const fs = require('fs');
const path = require('path');
const DATA_PATH = path.join(__dirname, '..', 'data', 'users.json');

function ensureFile() {
  const dir = path.dirname(DATA_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DATA_PATH)) fs.writeFileSync(DATA_PATH, '[]', 'utf-8');
}

function loadUsers() {
  ensureFile();
  try {
    const raw = fs.readFileSync(DATA_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveUsers(users) {
  ensureFile();
  fs.writeFileSync(DATA_PATH, JSON.stringify(users, null, 2), 'utf-8');
}

function findByEmail(email) {
  const users = loadUsers();
  return users.find(u => u.email === email) || null;
}

function findById(id) {
  const users = loadUsers();
  return users.find(u => u.id === id) || null;
}

function createUser({ username, email, phone, passwordHash }) {
  const users = loadUsers();
  if (users.some(u => u.email === email || u.username === username)) {
    throw new Error('User already exists');
  }
  const id = users.length ? users[users.length - 1].id + 1 : 1;
  const user = {
    id,
    username,
    email,
    phone: phone || null,
    password: passwordHash,
    created_at: new Date().toISOString()
  };
  users.push(user);
  saveUsers(users);
  return user;
}

function listUsers() {
  return loadUsers();
}

module.exports = {
  findByEmail,
  findById,
  createUser,
  listUsers,
};
