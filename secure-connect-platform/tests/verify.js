require('dotenv').config();

const assert = require('assert');
const mongoose = require('mongoose');

// Isolate test data in a dedicated test database
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/secure_connect_lab4_test';
process.env.PORT = '5055';

const { server, io, startServer } = require('../server');
const User = require('../models/User');

const BASE_URL = 'http://127.0.0.1:5055';

function connectSocketClient(token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:5055/socket.io/?EIO=4&transport=websocket`);
    const events = [];
    let connected = false;

    ws.addEventListener('message', (ev) => {
      const data = String(ev.data);
      if (data === '2') {
        ws.send('3'); // Engine.IO pong
        return;
      }
      if (data.startsWith('0')) {
        // Engine.IO open -> send Socket.IO CONNECT with optional auth token
        const connectPayload = token ? `40${JSON.stringify({ token })}` : '40';
        ws.send(connectPayload);
        return;
      }
      if (data.startsWith('40')) {
        connected = true;
        resolve({ ws, events });
        return;
      }
      if (data.startsWith('42')) {
        try {
          const parsed = JSON.parse(data.slice(2));
          events.push(parsed);
        } catch (_) {}
      }
      if (data.startsWith('44')) {
        reject(new Error(`Socket.IO connect error: ${data}`));
      }
    });

    ws.addEventListener('error', (err) => {
      if (!connected) reject(err);
    });
  });
}

async function waitForEvent(events, eventName, predicate, timeoutMs = 3000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const match = events.find(([name, payload]) => name === eventName && (!predicate || predicate(payload)));
    if (match) return match[1];
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for Socket.IO event "${eventName}"`);
}

async function runTests() {
  await startServer();
  await mongoose.connection.dropDatabase();

  try {
    // 1. Signup
    const signupRes = await fetch(`${BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'victor',
        email: 'victor@example.com',
        password: '123456',
      }),
    });
    assert.strictEqual(signupRes.status, 201, 'Signup should return 201');
    const signupBody = await signupRes.json();
    assert.strictEqual(signupBody.message, 'User registered');
    assert.ok(signupBody.id, 'Signup should return user id');
    assert.strictEqual(signupBody.username, 'victor');
    assert.strictEqual(signupBody.email, 'victor@example.com');

    // Verify password is hashed with bcrypt
    const dbUser = await User.findById(signupBody.id);
    assert.ok(dbUser.password.startsWith('$2'), 'Password must be bcrypt-hashed');

    // Duplicate email rejected
    const dupRes = await fetch(`${BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'victor2',
        email: 'victor@example.com',
        password: '123456',
      }),
    });
    assert.strictEqual(dupRes.status, 409);

    // 2. Login
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'victor@example.com',
        password: '123456',
      }),
    });
    assert.strictEqual(loginRes.status, 200);
    const loginBody = await loginRes.json();
    assert.strictEqual(loginBody.message, 'Login successful');
    assert.ok(loginBody.token, 'Login should return JWT token');
    const setCookie = loginRes.headers.get('set-cookie');
    assert.ok(setCookie && setCookie.includes('token='), 'Login should set token cookie');

    // 3. Protected routes without token -> 403 Forbidden
    const unauthNotes = await fetch(`${BASE_URL}/api/notes`);
    assert.strictEqual(unauthNotes.status, 403);
    const unauthBody = await unauthNotes.json();
    assert.strictEqual(unauthBody.message, 'No token provided');

    const protectedRes = await fetch(`${BASE_URL}/api/protected`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.strictEqual(protectedRes.status, 200);
    const protectedBody = await protectedRes.json();
    assert.strictEqual(protectedBody.user.email, 'victor@example.com');

    const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Cookie: `token=${loginBody.token}` },
    });
    assert.strictEqual(meRes.status, 200);
    const meBody = await meRes.json();
    assert.strictEqual(meBody.password, undefined);

    // Invalid token -> 401
    const badTokenRes = await fetch(`${BASE_URL}/api/notes`, {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    assert.strictEqual(badTokenRes.status, 401);

    // 4. Create & List Notes (Bearer and Cookie)
    const createNote1 = await fetch(`${BASE_URL}/api/notes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginBody.token}`,
      },
      body: JSON.stringify({
        title: 'My First Note',
        content: 'This is my first note of web dev -III',
      }),
    });
    assert.strictEqual(createNote1.status, 201);
    const note1 = await createNote1.json();
    assert.strictEqual(note1.title, 'My First Note');
    assert.strictEqual(note1.owner, signupBody.id);
    assert.ok(note1.createdAt && note1.updatedAt);

    const createNote2 = await fetch(`${BASE_URL}/api/notes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `token=${loginBody.token}`,
      },
      body: JSON.stringify({
        title: 'My Second Note',
        content: 'This is my second note of web dev -III',
      }),
    });
    assert.strictEqual(createNote2.status, 201);
    const note2 = await createNote2.json();

    const listNotesRes = await fetch(`${BASE_URL}/api/notes`, {
      headers: { Cookie: `token=${loginBody.token}` },
    });
    assert.strictEqual(listNotesRes.status, 200);
    const notesList = await listNotesRes.json();
    assert.strictEqual(notesList.length, 2);
    assert.strictEqual(notesList[0].title, 'My First Note');
    assert.strictEqual(notesList[1].title, 'My Second Note');

    // Update Note
    const updateRes = await fetch(`${BASE_URL}/api/notes/${note1._id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginBody.token}`,
      },
      body: JSON.stringify({ title: 'Updated First Note' }),
    });
    assert.strictEqual(updateRes.status, 200);
    const updatedNote = await updateRes.json();
    assert.strictEqual(updatedNote.title, 'Updated First Note');

    // 5. RBAC & Ownership checks
    // Regular user denied on admin routes
    const userAdminRes = await fetch(`${BASE_URL}/api/notes/all`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.strictEqual(userAdminRes.status, 403);

    // Another regular user cannot delete Victor's note
    await fetch(`${BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'rohan', email: 'rohan@example.com', password: 'password123' }),
    });
    const rohanLogin = await (await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'rohan@example.com', password: 'password123' }),
    })).json();

    const forbiddenDelete = await fetch(`${BASE_URL}/api/notes/${note1._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${rohanLogin.token}` },
    });
    assert.strictEqual(forbiddenDelete.status, 403);

    // Admin user CAN access /api/notes/all, /api/admin/users, /api/admin/events
    await fetch(`${BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'aditi',
        email: 'aditi@example.com',
        password: 'adminpassword',
        role: 'admin',
      }),
    });
    const adminLogin = await (await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'aditi@example.com', password: 'adminpassword' }),
    })).json();

    const adminNotesRes = await fetch(`${BASE_URL}/api/notes/all`, {
      headers: { Authorization: `Bearer ${adminLogin.token}` },
    });
    assert.strictEqual(adminNotesRes.status, 200);
    const allNotes = await adminNotesRes.json();
    assert.strictEqual(allNotes.length, 2);

    const adminUsersRes = await fetch(`${BASE_URL}/api/admin/users`, {
      headers: { Authorization: `Bearer ${adminLogin.token}` },
    });
    assert.strictEqual(adminUsersRes.status, 200);
    const allUsers = await adminUsersRes.json();
    assert.strictEqual(allUsers.length, 3);

    const eventsRes = await fetch(`${BASE_URL}/api/admin/events`, {
      headers: { Authorization: `Bearer ${adminLogin.token}` },
    });
    assert.strictEqual(eventsRes.status, 200);
    const eventHistory = await eventsRes.json();
    assert.ok(eventHistory.some((e) => e.type === 'user:signup'));
    assert.ok(eventHistory.some((e) => e.type === 'note:created'));
    assert.ok(eventHistory.some((e) => e.type === 'security:unauthorized'));

    // Delete Note as owner
    const deleteRes = await fetch(`${BASE_URL}/api/notes/${note2._id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.strictEqual(deleteRes.status, 200);

    // 6. Real-Time Socket.IO Chat verification
    const client1 = await connectSocketClient(adminLogin.token); // Aditi
    const client2 = await connectSocketClient(rohanLogin.token); // Rohan

    client1.ws.send('42' + JSON.stringify(['joinRoom', { room: 'general' }]));
    client2.ws.send('42' + JSON.stringify(['joinRoom', { room: 'general' }]));

    await waitForEvent(client2.events, 'systemMessage', (p) => p.message.includes('rohan joined room general'));

    client1.ws.send('42' + JSON.stringify(['chatMessage', { room: 'general', message: 'Hey team, backend is ready' }]));
    const received = await waitForEvent(
      client2.events,
      'chatMessage',
      (p) => p.sender === 'aditi' && p.message === 'Hey team, backend is ready'
    );
    assert.strictEqual(received.room, 'general');

    client1.ws.close();
    client2.ws.close();

    console.log('\nALL VERIFICATION CHECKS PASSED!');
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    io.close();
    server.close();
  }
}

runTests().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
