(function () {
  const state = {
    accessToken: null,
    user: null,
    groups: [],
    currentGroupId: null,
    members: [],
  };

  const $ = (sel) => document.querySelector(sel);
  const els = {
    authView: $('#authView'),
    appView: $('#appView'),
    loginForm: $('#loginForm'),
    registerForm: $('#registerForm'),
    logoutBtn: $('#logoutBtn'),
    syncBtn: $('#syncBtn'),
    syncStatus: $('#syncStatus'),
    netStatus: $('#netStatus'),
    groupList: $('#groupList'),
    createGroupForm: $('#createGroupForm'),
    joinGroupForm: $('#joinGroupForm'),
    groupHeader: $('#groupHeader'),
    groupName: $('#groupName'),
    groupCode: $('#groupCode'),
    addExpenseCard: $('#addExpenseCard'),
    expenseForm: $('#expenseForm'),
    splitRows: $('#splitRows'),
    balancesCard: $('#balancesCard'),
    balancesList: $('#balancesList'),
    expensesCard: $('#expensesCard'),
    expensesList: $('#expensesList'),
  };

  async function api(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (state.accessToken) headers.Authorization = `Bearer ${state.accessToken}`;
    const res = await fetch(path, { credentials: 'include', ...opts, headers });
    if (res.status === 401 && state.accessToken && !opts._retry) {
      const refreshed = await refresh();
      if (refreshed) return api(path, { ...opts, _retry: true });
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
    return body;
  }

  async function refresh() {
    try {
      const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
      if (!res.ok) return false;
      const body = await res.json();
      state.accessToken = body.accessToken;
      await metaSet('accessToken', body.accessToken);
      return true;
    } catch { return false; }
  }

  function setSyncStatus(text) { els.syncStatus.textContent = text; }
  function setOnline(online) {
    els.netStatus.classList.toggle('online', online);
    els.netStatus.classList.toggle('offline', !online);
    els.netStatus.title = online ? 'online' : 'offline';
  }

  function showApp() {
    els.authView.hidden = true;
    els.appView.hidden = false;
    els.logoutBtn.hidden = false;
  }
  function showAuth() {
    els.authView.hidden = false;
    els.appView.hidden = true;
    els.logoutBtn.hidden = true;
  }

  async function handleLogin(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const body = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: fd.get('email'), password: fd.get('password') }),
      });
      await onAuth(body);
    } catch (err) { alert(err.message); }
  }

  async function handleRegister(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const body = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: fd.get('name'),
          email: fd.get('email'),
          password: fd.get('password'),
          upiId: fd.get('upiId') || undefined,
        }),
      });
      await onAuth(body);
    } catch (err) { alert(err.message); }
  }

  async function onAuth({ accessToken, user }) {
    state.accessToken = accessToken;
    state.user = user;
    await metaSet('accessToken', accessToken);
    await metaSet('user', user);
    showApp();
    await loadGroups();
    await sync();
  }

  async function handleLogout() {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    state.accessToken = null;
    state.user = null;
    state.currentGroupId = null;
    await metaSet('accessToken', null);
    await metaSet('user', null);
    showAuth();
  }

  async function loadGroups() {
    try {
      const { groups } = await api('/api/sync/groups');
      state.groups = groups;
      await db.groups.clear();
      await db.groups.bulkPut(groups);
      renderGroups();
    } catch {
      state.groups = await db.groups.toArray();
      renderGroups();
    }
  }

  function renderGroups() {
    els.groupList.innerHTML = '';
    for (const g of state.groups) {
      const li = document.createElement('li');
      li.className = g.id === state.currentGroupId ? 'active' : '';
      li.innerHTML = `<span>${escapeHtml(g.name)}</span><small>${g.role || ''}</small>`;
      li.addEventListener('click', () => selectGroup(g.id));
      els.groupList.appendChild(li);
    }
  }

  async function handleCreateGroup(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/sync/groups', {
        method: 'POST',
        body: JSON.stringify({ action: 'create', name: fd.get('name') }),
      });
      e.target.reset();
      await loadGroups();
    } catch (err) { alert(err.message); }
  }

  async function handleJoinGroup(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/sync/groups', {
        method: 'POST',
        body: JSON.stringify({ action: 'join', inviteCode: fd.get('inviteCode') }),
      });
      e.target.reset();
      await loadGroups();
    } catch (err) { alert(err.message); }
  }

  async function selectGroup(groupId) {
    state.currentGroupId = groupId;
    const group = state.groups.find(g => g.id === groupId);
    if (!group) return;
    els.groupHeader.hidden = false;
    els.addExpenseCard.hidden = false;
    els.balancesCard.hidden = false;
    els.expensesCard.hidden = false;
    els.groupName.textContent = group.name;
    els.groupCode.textContent = group.inviteCode;
    renderGroups();
    await loadGroupDetail(groupId);
    await loadExpenses(groupId);
    await loadBalances(groupId);
  }

  async function loadGroupDetail(groupId) {
    try {
      const { group } = await api(`/api/groups/${groupId}`);
      state.members = (group.GroupMembers || []).map(m => ({ id: m.userId, name: m.User?.name }));
      renderSplitRows();
    } catch {}
  }

  function renderSplitRows() {
    els.splitRows.innerHTML = '';
    for (const m of state.members) {
      const row = document.createElement('label');
      row.innerHTML = `${escapeHtml(m.name || m.id)}
        <input data-user="${m.id}" type="number" step="0.01" min="0" value="0" />`;
      els.splitRows.appendChild(row);
    }
  }

  async function loadExpenses(groupId) {
    try {
      const { expenses } = await api(`/api/expenses/${groupId}?limit=20`);
      renderExpenses(expenses);
    } catch {
      const local = await db.transactions.where({ groupId }).toArray();
      renderExpenses(local);
    }
  }

  function renderExpenses(list) {
    els.expensesList.innerHTML = '';
    for (const e of list) {
      const li = document.createElement('li');
      const who = e.payer?.name || e.payerId || 'you';
      const desc = escapeHtml(e.description || '(no description)');
      const amount = Number(e.amount).toFixed(2);
      const pending = e.syncStatus === 'pending' ? ' <span class="pill">pending</span>' : '';
      li.innerHTML = `<span>${desc} <small>— ${escapeHtml(who)}</small>${pending}</span><strong>${amount}</strong>`;
      els.expensesList.appendChild(li);
    }
  }

  async function loadBalances(groupId) {
    try {
      const { balances } = await api(`/api/expenses/${groupId}/balances`);
      els.balancesList.innerHTML = '';
      for (const b of balances) {
        const li = document.createElement('li');
        const cls = b.balance > 0 ? 'pos' : b.balance < 0 ? 'neg' : '';
        li.innerHTML = `<span>${escapeHtml(b.name || b.userId)}</span><strong class="${cls}">${b.balance.toFixed(2)}</strong>`;
        els.balancesList.appendChild(li);
      }
    } catch {}
  }

  function computeSplits(amount, mode) {
    const rows = [...els.splitRows.querySelectorAll('input[data-user]')];
    if (mode === 'equal') {
      const share = Math.round((amount / rows.length) * 100) / 100;
      return rows.map(r => ({ userId: r.dataset.user, amount: share }));
    }
    if (mode === 'percentage') {
      return rows.map(r => {
        const pct = Number(r.value || 0);
        return { userId: r.dataset.user, amount: Math.round((amount * pct) / 100 * 100) / 100 };
      });
    }
    return rows.map(r => ({ userId: r.dataset.user, amount: Number(r.value || 0) }));
  }

  async function handleAddExpense(e) {
    e.preventDefault();
    if (!state.currentGroupId) return;
    const fd = new FormData(e.target);
    const amount = Number(fd.get('amount'));
    const mode = fd.get('splitMode');
    const splits = computeSplits(amount, mode);

    const op = {
      clientId: crypto.randomUUID(),
      groupId: state.currentGroupId,
      type: 'expense',
      payerId: state.user.id,
      amount,
      description: fd.get('description'),
      splitMode: mode,
      splits,
      occurredAt: new Date().toISOString(),
      syncStatus: 'pending',
    };

    await db.transactions.put({ id: op.clientId, ...op, updatedAt: new Date().toISOString() });
    await db.queue.add({ clientId: op.clientId, op, createdAt: Date.now() });
    e.target.reset();
    renderSplitRows();
    await loadExpenses(state.currentGroupId);
    sync();
  }

  let syncing = false;
  async function sync() {
    if (syncing || !state.accessToken || !navigator.onLine) return;
    syncing = true;
    setSyncStatus('syncing…');
    try {
      const queued = await db.queue.toArray();
      const push = queued.map(q => q.op);
      const cursor = await metaGet('syncCursor');
      const body = await api('/api/sync', {
        method: 'POST',
        body: JSON.stringify({ push, cursor, limit: 200 }),
      });

      for (const { clientId, serverId } of body.accepted || []) {
        await db.queue.where({ clientId }).delete();
        const local = await db.transactions.get(clientId);
        if (local) {
          await db.transactions.delete(clientId);
          await db.transactions.put({ ...local, id: serverId, syncStatus: 'synced' });
        }
      }

      for (const row of body.pulled || []) {
        await db.transactions.put({ ...row, syncStatus: 'synced' });
      }
      if (body.cursor) await metaSet('syncCursor', body.cursor);

      setSyncStatus(body.hasMore ? 'more pending' : 'up to date');
      if (state.currentGroupId) {
        await loadExpenses(state.currentGroupId);
        await loadBalances(state.currentGroupId);
      }
    } catch (err) {
      setSyncStatus('sync error');
      console.warn('sync failed', err);
    } finally {
      syncing = false;
    }
  }

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  async function boot() {
    const token = await metaGet('accessToken');
    const user = await metaGet('user');
    setOnline(navigator.onLine);
    window.addEventListener('online', () => { setOnline(true); sync(); });
    window.addEventListener('offline', () => setOnline(false));
    setInterval(() => sync(), 30 * 1000);

    if (token && user) {
      state.accessToken = token;
      state.user = user;
      showApp();
      await loadGroups();
      sync();
    } else {
      const ok = await refresh();
      if (ok) {
        try {
          const { user: u } = await api('/api/user/profile');
          state.user = u;
          await metaSet('user', u);
          showApp();
          await loadGroups();
          sync();
          return;
        } catch {}
      }
      showAuth();
    }

    if ('serviceWorker' in navigator) {
      try { await navigator.serviceWorker.register('/sw.js'); } catch {}
    }
  }

  els.loginForm.addEventListener('submit', handleLogin);
  els.registerForm.addEventListener('submit', handleRegister);
  els.logoutBtn.addEventListener('click', handleLogout);
  els.syncBtn.addEventListener('click', () => sync());
  els.createGroupForm.addEventListener('submit', handleCreateGroup);
  els.joinGroupForm.addEventListener('submit', handleJoinGroup);
  els.expenseForm.addEventListener('submit', handleAddExpense);

  boot();
})();
