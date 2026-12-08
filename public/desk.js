const byId = id => document.getElementById(id);
let token = sessionStorage.getItem('policy-desk-token');
let registering = false;
let upload;
let polling;

function message(text = '') {
  byId('message').textContent = text;
  byId('message').hidden = !text;
}

function render(user) {
  byId('auth').hidden = Boolean(user);
  byId('account').hidden = !user;
  byId('identity').textContent = user ? user.email : '';
  byId('pending').hidden = user?.role !== 'pending';
  byId('questions').hidden = !['employee', 'admin'].includes(user?.role);
  byId('library').hidden = user?.role !== 'admin';
  byId('inbox').hidden = user?.role !== 'admin';
  byId('admin').hidden = user?.role !== 'admin';
}

function signOut() {
  token = null;
  sessionStorage.removeItem('policy-desk-token');
  clearTimeout(polling);
  upload = undefined;
  byId('upload-status').textContent = '';
  byId('check-upload').hidden = true;
  byId('messages').replaceChildren();
  byId('document-list').replaceChildren();
  byId('library-status').textContent = '';
  byId('requests').replaceChildren();
  byId('inbox-status').textContent = '';
  for (const id of ['auth-form', 'question-form', 'upload-form']) byId(id).reset();
  render();
}

async function api(path, { method = 'GET', data } = {}) {
  const requestToken = token;
  const headers = { Accept: 'application/json' };
  if (requestToken) headers.Authorization = 'Bearer ' + requestToken;
  if (data && !(data instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    data = JSON.stringify(data);
  }
  const response = await fetch('/api/v1' + path, {
    method, headers, body: data, signal: AbortSignal.timeout(90000)
  });
  if (requestToken !== token) throw new DOMException('Session changed', 'AbortError');
  const body = await response.json();
  if (!response.ok) {
    if (response.status === 401 && requestToken) signOut();
    throw new Error(body.error?.details?.[0]?.message || body.error?.message || 'Request failed.');
  }
  return body;
}

async function run(button, task) {
  button.disabled = true;
  message();
  try {
    await task();
  } catch (error) {
    if (error.name !== 'AbortError') {
      message(error.name === 'TimeoutError' ? 'The request timed out.' : error.message);
    }
  } finally {
    button.disabled = false;
  }
}

function setMode(next) {
  registering = next;
  byId('auth-title').textContent = next ? 'Request access' : 'Sign in';
  byId('auth-submit').textContent = next ? 'Create account' : 'Sign in';
  byId('auth-mode').textContent = next ? 'Back to sign in' : 'Request access';
  byId('password').autocomplete = next ? 'new-password' : 'current-password';
}

async function loadAccount() {
  const { user } = await api('/auth/me');
  const company = user.companyName || 'Ai assistant';
  byId('bot-name').textContent = company;
  render(user);
  if (user.role === 'admin') await Promise.all([loadInbox(), loadLibrary()]);
}

async function loadLibrary(confirmation = '') {
  const { documents } = await api('/documents');
  byId('document-list').replaceChildren(...documents.map(doc => {
    const row = document.createElement('li');
    const details = document.createElement('span');
    const uploaded = new Date(doc.created_at).toLocaleString();
    details.textContent = doc.original_name + ' | ' + uploaded + ' | ' + doc.status;
    const remove = document.createElement('button');
    remove.textContent = 'Remove';
    remove.className = 'secondary';
    remove.disabled = !['completed', 'failed'].includes(doc.status);
    remove.setAttribute('aria-label', 'Remove ' + doc.original_name + ' uploaded ' + uploaded);
    remove.onclick = () => {
      if (!window.confirm('Permanently remove ' + doc.original_name + ' (uploaded ' + uploaded + ') and its searchable text?')) return;
      run(remove, async () => {
        await api('/documents/' + doc.id, { method: 'DELETE' });
        await loadLibrary('Removed ' + doc.original_name + '. ');
      });
    };
    row.append(details, remove);
    return row;
  }));
  byId('library-status').textContent = confirmation + (documents.length ? '' : 'No company documents yet.');
}

byId('reload-library').addEventListener('click', event => run(event.currentTarget, () => loadLibrary()));

async function loadInbox(confirmation = '') {
  const { requests } = await api('/auth/requests');
  byId('requests').replaceChildren(...requests.map(request => {
    const row = document.createElement('li');
    const details = document.createElement('span');
    details.textContent = request.email + ' (' + new Date(request.created_at).toLocaleDateString() + ')';
    const approve = document.createElement('button');
    approve.textContent = 'Approve';
    approve.setAttribute('aria-label', 'Approve ' + request.email);
    approve.onclick = () => run(approve, async () => {
      const approved = await api('/auth/requests/' + request.id + '/approve', { method: 'POST' });
      await loadInbox('Approved ' + approved.email + '. ');
    });
    row.append(details, approve);
    return row;
  }));
  byId('inbox-status').textContent = confirmation + (requests.length ? 'Pending requests shown: ' + requests.length : 'No pending requests.');
}

byId('reload-inbox').addEventListener('click', event => run(event.currentTarget, () => loadInbox()));

byId('auth-mode').addEventListener('click', () => {
  setMode(!registering);
  message();
});
byId('sign-out').addEventListener('click', () => {
  signOut();
  setMode(false);
  message();
});
byId('refresh').addEventListener('click', event => run(event.currentTarget, loadAccount));
byId('auth-form').addEventListener('submit', event => {
  event.preventDefault();
  run(byId('auth-submit'), async () => {
    const data = { email: byId('email').value.trim(), password: byId('password').value };
    if (registering) {
      await api('/auth/register', { method: 'POST', data });
      byId('password').value = '';
      setMode(false);
      message('Account created. Sign in to check your approval status.');
      return;
    }
    const login = await api('/auth/login', { method: 'POST', data });
    token = login.token;
    sessionStorage.setItem('policy-desk-token', token);
    byId('password').value = '';
    await loadAccount();
  });
});
for (const example of byId('examples').querySelectorAll('button')) {
  example.addEventListener('click', () => {
    const input = byId('question');
    input.value = example.textContent.trim();
    input.focus();
  });
}

byId('question-form').addEventListener('submit', event => {
  event.preventDefault();
  const send = event.currentTarget.querySelector('button');
  const input = byId('question');
  const question = input.value.trim();
  if (!question || send.disabled) return;
  run(send, async () => {
    function bubble(text, direction) {
      const item = document.createElement('p');
      item.className = 'bubble ' + direction;
      item.textContent = text;
      byId('messages').append(item);
      item.scrollIntoView({ block: 'nearest' });
      return item;
    }
    bubble(question, 'outgoing');
    input.value = '';
    input.focus();
    const reply = bubble('Thinking...', 'incoming');
    try {
      const result = await api('/questions/ask', { method: 'POST', data: { question } });
      reply.textContent = result.answer;
    } catch (error) {
      reply.textContent = 'Message failed. Please try again.';
      if (!input.value && reply.isConnected) input.value = question;
      throw error;
    }
    reply.scrollIntoView({ block: 'nearest' });
  });
});

async function poll(current, remaining = 60) {
  clearTimeout(polling);
  const { document: status } = await api('/documents/' + current.id + '/status');
  if (upload !== current) return;
  const terminal = ['completed', 'failed'].includes(status.status);
  const labels = {
    uploaded: 'Queued for processing',
    processing: 'Processing',
    completed: 'Published',
    failed: 'Processing failed'
  };
  byId('upload-status').textContent = current.name + ' · ' + labels[status.status];
  byId('check-upload').hidden = terminal;
  if (terminal) await loadLibrary();
  if (!terminal && remaining > 0) {
    polling = setTimeout(() => poll(current, remaining - 1).catch(error => {
      if (upload === current) message(error.message);
    }), 2000);
  }
}

byId('check-upload').addEventListener('click', event => run(event.currentTarget, () => poll(upload)));
byId('upload-form').addEventListener('submit', event => {
  event.preventDefault();
  run(event.submitter, async () => {
    const file = byId('pdf').files[0];
    if (!file || !/\.pdf$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
      throw new Error('Choose a PDF of up to 10 MiB.');
    }
    const data = new FormData();
    data.append('document', file);
    const response = await api('/documents/upload', { method: 'POST', data });
    upload = { id: response.document.id, name: file.name };
    byId('upload-form').reset();
    byId('upload-status').textContent = file.name + ' · Queued for processing';
    byId('check-upload').hidden = false;
    await poll(upload);
  });
});
if (token) loadAccount().catch(error => {
  if (error.name !== 'AbortError') message(error.message);
});
