(function () {
  const state = {
    accessToken: null,
    user: null,
    groups: [],
    currentGroupId: null,
    members: [],
    tab: 'expenses',
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];
  const els = {
    authView: $('#authView'),
    appView: $('#appView'),
    loginForm: $('#loginForm'),
    registerForm: $('#registerForm'),
    logoutBtn: $('#logoutBtn'),
    syncBtn: $('#syncBtn'),
    syncStatus: $('#syncStatus'),
    netDot: $('#netDot'),
    groupList: $('#groupList'),
    groupsEmpty: $('#groupsEmpty'),
    groupCount: $('#groupCount'),
    createGroupForm: $('#createGroupForm'),
    joinGroupForm: $('#joinGroupForm'),
    noGroupHint: $('#noGroupHint'),
    groupHeader: $('#groupHeader'),
    groupName: $('#groupName'),
    groupCode: $('#groupCode'),
    copyCodeBtn: $('#copyCodeBtn'),
    memberChips: $('#memberChips'),
    tabs: $('#tabs'),
    tabExpenses: $('#tab-expenses'),
    tabBalances: $('#tab-balances'),
    tabSettle: $('#tab-settle'),
    expenseForm: $('#expenseForm'),
    splitRows: $('#splitRows'),
    splitSum: $('#splitSum'),
    splitTarget: $('#splitTarget'),
    expensesList: $('#expensesList'),
    expensesEmpty: $('#expensesEmpty'),
    balancesList: $('#balancesList'),
    balancesEmpty: $('#balancesEmpty'),
    settleForm: $('#settleForm'),
    settlePayee: $('#settlePayee'),
    toasts: $('#toasts'),
  };

  function toast(message, kind = 'info', ms = 3000) {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = message;
    els.toasts.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateY(8px)'; }, ms - 200);
    setTimeout(() => el.remove(), ms);
  }

  function toCents(n) { return Math.round(Number(n) * 100); }
  function fromCents(c) { return Math.round(c) / 100; }
  function fmt(n) { return Number(n).toFixed(2); }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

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
    els.netDot.classList.toggle('online', online);
    els.netDot.classList.toggle('offline', !online);
    els.netDot.title = online ? 'online' : 'offline';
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

  // ---------- Auth tab switching ----------
  $$('#authView .tab').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      $$('#authView .tab').forEach(t => t.classList.toggle('active', t === btn));
      $$('#authView .tab-panel').forEach(p => p.hidden = p.dataset.panel !== target);
    });
  });

  async function handleLogin(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const body = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: fd.get('email'), password: fd.get('password') }),
      });
      await onAuth(body);
    } catch (err) { toast(err.message, 'error'); }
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
    } catch (err) { toast(err.message, 'error'); }
  }

  async function onAuth({ accessToken, user }) {
    state.accessToken = accessToken;
    state.user = user;
    await metaSet('accessToken', accessToken);
    await metaSet('user', user);
    showApp();
    toast(`Welcome, ${user.name}`, 'success');
    await loadGroups();
    await sync();
  }

  async function handleLogout() {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    state.accessToken = null;
    state.user = null;
    state.currentGroupId = null;
    state.groups = [];
    await metaSet('accessToken', null);
    await metaSet('user', null);
    showAuth();
  }

  // ---------- Groups ----------
  async function loadGroups() {
    try {
      const { groups } = await api('/api/sync/groups');
      state.groups = groups;
      await db.groups.clear();
      if (groups.length) await db.groups.bulkPut(groups);
    } catch {
      state.groups = await db.groups.toArray();
    }
    renderGroups();
  }

  function renderGroups() {
    els.groupList.innerHTML = '';
    els.groupCount.textContent = state.groups.length || '';
    els.groupsEmpty.hidden = state.groups.length > 0;
    for (const g of state.groups) {
      const li = document.createElement('li');
      li.className = g.id === state.currentGroupId ? 'active' : '';
      li.innerHTML = `
        <span class="name">${esc(g.name)}</span>
        <small>${esc(g.role || '')}</small>
      `;
      li.addEventListener('click', () => selectGroup(g.id));
      els.groupList.appendChild(li);
    }
  }

  async function handleCreateGroup(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const { group } = await api('/api/sync/groups', {
        method: 'POST',
        body: JSON.stringify({ action: 'create', name: fd.get('name') }),
      });
      e.target.reset();
      await loadGroups();
      selectGroup(group.id);
      toast(`Group "${group.name}" created`, 'success');
    } catch (err) { toast(err.message, 'error'); }
  }

  async function handleJoinGroup(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const { group } = await api('/api/sync/groups', {
        method: 'POST',
        body: JSON.stringify({ action: 'join', inviteCode: fd.get('inviteCode') }),
      });
      e.target.reset();
      await loadGroups();
      selectGroup(group.id);
      toast(`Joined "${group.name}"`, 'success');
    } catch (err) { toast(err.message, 'error'); }
  }

  async function selectGroup(groupId) {
    state.currentGroupId = groupId;
    const group = state.groups.find(g => g.id === groupId);
    if (!group) return;

    els.noGroupHint.hidden = true;
    els.groupHeader.hidden = false;
    els.tabs.hidden = false;
    els.groupName.textContent = group.name;
    els.groupCode.textContent = group.inviteCode;
    renderGroups();
    activateTab(state.tab);

    await loadGroupDetail(groupId);
    await loadExpenses(groupId);
    await loadBalances(groupId);
  }

  async function loadGroupDetail(groupId) {
    try {
      const { group } = await api(`/api/groups/${groupId}`);
      const mems = (group.GroupMembers || []).map(m => ({
        id: m.userId,
        name: m.User?.name || m.userId.slice(0, 6),
      }));
      state.members = mems;
      renderMemberChips();
      renderSplitRows();
      renderSettlePayees();
      updateSplitTotal();
    } catch (err) {
      state.members = state.user ? [{ id: state.user.id, name: state.user.name }] : [];
      renderMemberChips();
      renderSplitRows();
      renderSettlePayees();
      updateSplitTotal();
    }
  }

  function renderMemberChips() {
    els.memberChips.innerHTML = '';
    for (const m of state.members) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = m.name;
      els.memberChips.appendChild(chip);
    }
  }

  function renderSplitRows() {
    els.splitRows.innerHTML = '';
    const mode = els.expenseForm.elements.splitMode.value;
    for (const m of state.members) {
      const row = document.createElement('label');
      const suffix = mode === 'percentage' ? '%' : '';
      row.innerHTML = `
        <span>${esc(m.name)} ${suffix ? `<small class="muted">${suffix}</small>` : ''}</span>
        <input data-user="${esc(m.id)}" type="number" step="0.01" min="0" value="0" />
      `;
      els.splitRows.appendChild(row);
    }
    els.splitRows.querySelectorAll('input').forEach(i => i.addEventListener('input', updateSplitTotal));
  }

  function renderSettlePayees() {
    els.settlePayee.innerHTML = '';
    for (const m of state.members) {
      if (state.user && m.id === state.user.id) continue;
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name;
      els.settlePayee.appendChild(opt);
    }
  }

  function updateSplitTotal() {
    const amount = Number(els.expenseForm.elements.amount.value || 0);
    const mode = els.expenseForm.elements.splitMode.value;
    const rows = [...els.splitRows.querySelectorAll('input[data-user]')];

    let sumDisplay;
    let targetDisplay;
    let ok;

    if (mode === 'equal') {
      sumDisplay = fmt(amount);
      targetDisplay = fmt(amount);
      ok = amount > 0;
    } else if (mode === 'percentage') {
      const sum = rows.reduce((a, r) => a + Number(r.value || 0), 0);
      sumDisplay = fmt(sum) + '%';
      targetDisplay = '100%';
      ok = Math.abs(sum - 100) < 0.01;
    } else {
      const sum = rows.reduce((a, r) => a + Number(r.value || 0), 0);
      sumDisplay = fmt(sum);
      targetDisplay = fmt(amount);
      ok = Math.abs(toCents(sum) - toCents(amount)) <= rows.length;
    }
    els.splitSum.textContent = sumDisplay;
    els.splitTarget.textContent = targetDisplay;
    const box = els.splitSum.closest('.split-total');
    box.classList.toggle('ok', ok);
    box.classList.toggle('bad', !ok && amount > 0);
  }

  // ---------- Tabs ----------
  function activateTab(name) {
    state.tab = name;
    $$('.main-tabs .tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    els.tabExpenses.hidden = name !== 'expenses';
    els.tabBalances.hidden = name !== 'balances';
    els.tabSettle.hidden = name !== 'settle';
  }
  $$('.main-tabs .tab').forEach(b => b.addEventListener('click', () => activateTab(b.dataset.tab)));

  // ---------- Expenses ----------
  async function loadExpenses(groupId) {
    try {
      const { expenses } = await api(`/api/expenses/${groupId}?limit=50`);
      renderExpenses(expenses);
    } catch {
      const local = await db.transactions.where({ groupId }).toArray();
      renderExpenses(local);
    }
  }

  function renderExpenses(list) {
    els.expensesList.innerHTML = '';
    els.expensesEmpty.hidden = list.length > 0;
    for (const e of list) {
      const li = document.createElement('li');
      li.className = `tx-${e.type || 'expense'}` + (e.type === 'payment' ? ' tx-type-payment' : '');
      const who = e.payer?.name || 'you';
      const desc = e.description || (e.type === 'payment' ? 'Payment' : '(no description)');
      const amount = fmt(e.amount);
      const pending = e.syncStatus === 'pending' ? ' <span class="pill">pending</span>' : '';
      const canDelete = state.user && (e.payerId === state.user.id);
      li.innerHTML = `
        <div>
          <div class="tx-desc">${esc(desc)}${pending}</div>
          <div class="tx-meta">${esc(who)}</div>
        </div>
        <div class="tx-amount">${amount}</div>
        <div>${canDelete && e.id ? `<button class="btn ghost sm danger" data-delete="${esc(e.id)}">Delete</button>` : ''}</div>
      `;
      els.expensesList.appendChild(li);
    }
    els.expensesList.querySelectorAll('[data-delete]').forEach(b => {
      b.addEventListener('click', () => handleDeleteExpense(b.dataset.delete));
    });
  }

  async function handleDeleteExpense(id) {
    if (!confirm('Delete this expense?')) return;
    try {
      await api(`/api/expenses/${id}`, { method: 'DELETE' });
      toast('Expense deleted', 'success');
      if (state.currentGroupId) {
        await loadExpenses(state.currentGroupId);
        await loadBalances(state.currentGroupId);
      }
    } catch (err) { toast(err.message, 'error'); }
  }

  async function loadBalances(groupId) {
    try {
      const { balances } = await api(`/api/expenses/${groupId}/balances`);
      els.balancesList.innerHTML = '';
      const nonZero = balances.filter(b => Math.abs(b.balance) > 0.009);
      els.balancesEmpty.hidden = nonZero.length > 0;
      for (const b of balances) {
        const li = document.createElement('li');
        const cls = b.balance > 0 ? 'pos' : b.balance < 0 ? 'neg' : '';
        const sign = b.balance > 0 ? 'is owed' : b.balance < 0 ? 'owes' : 'settled';
        li.innerHTML = `<span>${esc(b.name || b.userId)} <small class="muted">${sign}</small></span>
          <strong class="${cls}">${fmt(Math.abs(b.balance))}</strong>`;
        els.balancesList.appendChild(li);
      }
    } catch {}
  }

  function computeSplits(amount, mode) {
    const rows = [...els.splitRows.querySelectorAll('input[data-user]')];
    if (rows.length === 0) return [];
    const totalCents = toCents(amount);

    if (mode === 'equal') {
      const n = rows.length;
      const base = Math.floor(totalCents / n);
      const remainder = totalCents - base * n;
      return rows.map((r, i) => ({
        userId: r.dataset.user,
        amount: fromCents(base + (i < remainder ? 1 : 0)),
      }));
    }

    if (mode === 'percentage') {
      const pcts = rows.map(r => Number(r.value || 0));
      const sum = pcts.reduce((a, p) => a + p, 0);
      if (Math.abs(sum - 100) > 0.01) {
        throw new Error(`Percentages must sum to 100 (got ${sum})`);
      }
      const cents = pcts.map(p => Math.round((totalCents * p) / 100));
      const drift = totalCents - cents.reduce((a, c) => a + c, 0);
      cents[0] += drift;
      return rows.map((r, i) => ({ userId: r.dataset.user, amount: fromCents(cents[i]) }));
    }

    const splits = rows.map(r => ({ userId: r.dataset.user, amount: Number(r.value || 0) }));
    const actual = splits.reduce((a, s) => a + toCents(s.amount), 0);
    if (Math.abs(actual - totalCents) > rows.length) {
      throw new Error(`Custom splits sum to ${fromCents(actual)}, expected ${fromCents(totalCents)}`);
    }
    return splits;
  }

  async function handleAddExpense(e) {
    e.preventDefault();
    if (!state.currentGroupId) return;
    const fd = new FormData(e.target);
    const amount = Number(fd.get('amount'));
    const mode = fd.get('splitMode');
    let splits;
    try { splits = computeSplits(amount, mode); }
    catch (err) { return toast(err.message, 'error'); }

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
    updateSplitTotal();
    toast('Expense added', 'success');
    await loadExpenses(state.currentGroupId);
    sync();
  }

  async function handleSettle(e) {
    e.preventDefault();
    if (!state.currentGroupId) return;
    const fd = new FormData(e.target);
    const payeeId = fd.get('payeeId');
    const amount = Number(fd.get('amount'));
    if (!payeeId || !(amount > 0)) return;

    const op = {
      clientId: crypto.randomUUID(),
      groupId: state.currentGroupId,
      type: 'payment',
      payerId: state.user.id,
      payeeId,
      amount,
      description: fd.get('description') || 'Payment',
      splitMode: 'custom',
      splits: [{ userId: payeeId, amount }],
      occurredAt: new Date().toISOString(),
      syncStatus: 'pending',
    };

    await db.transactions.put({ id: op.clientId, ...op, updatedAt: new Date().toISOString() });
    await db.queue.add({ clientId: op.clientId, op, createdAt: Date.now() });
    e.target.reset();
    toast('Payment recorded', 'success');
    await loadExpenses(state.currentGroupId);
    sync();
  }

  async function handleCopyCode() {
    const code = els.groupCode.textContent;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      toast('Invite code copied', 'success', 1500);
    } catch {
      toast(`Code: ${code}`, 'info', 4000);
    }
  }

  // ---------- Sync loop ----------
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

      for (const { clientId, serverId, error } of body.accepted || []) {
        await db.queue.where({ clientId }).delete();
        if (error) {
          toast(`Sync rejected: ${error}`, 'error', 5000);
          continue;
        }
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

  // ---------- Boot ----------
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

  // ---------- Listeners ----------
  els.loginForm.addEventListener('submit', handleLogin);
  els.registerForm.addEventListener('submit', handleRegister);
  els.logoutBtn.addEventListener('click', handleLogout);
  els.syncBtn.addEventListener('click', () => sync());
  els.createGroupForm.addEventListener('submit', handleCreateGroup);
  els.joinGroupForm.addEventListener('submit', handleJoinGroup);
  els.expenseForm.addEventListener('submit', handleAddExpense);
  els.expenseForm.elements.amount.addEventListener('input', updateSplitTotal);
  els.expenseForm.elements.splitMode.addEventListener('change', () => {
    renderSplitRows();
    updateSplitTotal();
  });
  els.settleForm.addEventListener('submit', handleSettle);
  els.copyCodeBtn.addEventListener('click', handleCopyCode);

  boot();
})();
