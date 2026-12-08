import 'dotenv/config';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const { SMOKE_BASE_URL = 'http://localhost:3000', SMOKE_ADMIN_EMAIL, SMOKE_ADMIN_PASSWORD,
    SMOKE_EMPLOYEE_EMAIL, SMOKE_EMPLOYEE_PASSWORD } = process.env;
if (![SMOKE_ADMIN_EMAIL, SMOKE_ADMIN_PASSWORD, SMOKE_EMPLOYEE_EMAIL, SMOKE_EMPLOYEE_PASSWORD].every(Boolean)) {
    throw new Error('Set SMOKE_ADMIN_EMAIL, SMOKE_ADMIN_PASSWORD, SMOKE_EMPLOYEE_EMAIL, and SMOKE_EMPLOYEE_PASSWORD.');
}

async function call(path, { token, data } = {}) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    const json = data && !(data instanceof FormData);
    if (json) headers['Content-Type'] = 'application/json';
    const response = await fetch(new URL(path, SMOKE_BASE_URL), {
        method: data ? 'POST' : 'GET',
        headers,
        body: json ? JSON.stringify(data) : data,
        signal: AbortSignal.timeout(90000)
    });
    assert.ok(response.ok, path + ' returned HTTP ' + response.status);
    return response;
}

async function login(email, password, role) {
    const { token } = await (await call('/api/v1/auth/login', { data: { email, password } })).json();
    const { user } = await (await call('/api/v1/auth/me', { token })).json();
    assert.equal(user.role, role);
    return token;
}

assert.match(await (await call('/')).text(), /<title>Ai assistant<\/title>/);
await call('/health/db');
const admin = await login(SMOKE_ADMIN_EMAIL, SMOKE_ADMIN_PASSWORD, 'admin');
const employee = await login(SMOKE_EMPLOYEE_EMAIL, SMOKE_EMPLOYEE_PASSWORD, 'employee');
const pdf = await readFile(new URL('./fixtures/demo-leave-policy.pdf', import.meta.url));
const data = new FormData();
data.append('document', new Blob([pdf], { type: 'application/pdf' }), 'demo-leave-policy.pdf');
const { document } = await (await call('/api/v1/documents/upload', { token: admin, data })).json();
console.log('Uploaded document', document.id);
const deadline = Date.now() + 180000;
let status;
do {
    const response = await call('/api/v1/documents/' + document.id + '/status', { token: admin });
    status = (await response.json()).document.status;
    assert.notEqual(status, 'failed', 'The worker could not process the test PDF');
    if (status === 'completed') break;
    await delay(2000);
} while (Date.now() < deadline);
assert.equal(status, 'completed', 'Timed out waiting for the worker');
const answer = await (await call('/api/v1/questions/ask', {
    token: employee, data: { question: 'According to the demo leave policy, how many days of unused annual leave can I carry forward?' }
})).json();
assert.match(answer.answer, /\b(?:seven|7)\b/i);
assert.ok(answer.sources.some(source => source.documentId === document.id), 'The answer did not cite this upload');
console.log('Smoke test passed:', answer.answer);
