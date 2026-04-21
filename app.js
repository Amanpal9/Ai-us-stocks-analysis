// ============================================================
// SplitWise — Group Budget Tracker & Expense Splitter
// ============================================================

(function () {
  'use strict';

  // ===== CONSTANTS =====
  const STORAGE_KEY = 'splitwise_data';
  const API_BASE = 'api/index.php';
  const MEMBER_COLORS = [
    '#7c3aed', '#ef4444', '#f59e0b', '#10b981', '#3b82f6',
    '#ec4899', '#14b8a6', '#8b5cf6', '#f97316', '#06b6d4',
    '#84cc16', '#e11d48', '#6366f1', '#0ea5e9', '#d946ef',
  ];
  const CATEGORIES = {
    food: { abbr: '🛒', label: 'Food & Drinks' },
    transport: { abbr: '🚗', label: 'Transport' },
    entertainment: { abbr: '🎬', label: 'Entertainment' },
    shopping: { abbr: '🛍️', label: 'Shopping' },
    bills: { abbr: '💡', label: 'Bills & Utilities' },
    other: { abbr: '📦', label: 'Other' },
  };

  // ===== API HELPER =====
  async function apiCall(action, data = null, method = 'GET') {
    try {
      const opts = { method };
      if (data && method !== 'GET') {
        opts.headers = { 'Content-Type': 'application/json' };
        opts.body = JSON.stringify(data);
      }
      const res = await fetch(`${API_BASE}?action=${action}`, opts);
      return await res.json();
    } catch (e) {
      console.warn('API call failed:', action, e);
      return { success: false, message: 'Server unavailable' };
    }
  }

  // ===== APP STATE =====
  let state = loadState();

  function defaultState() {
    return {
      members: [],       // { id, name, color }
      expenses: [],      // { id, desc, amount, paidBy, category, splitMethod, splits: {memberId: amount}, date }
      currentUser: null,  // memberId of "you" for dashboard
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return { ...defaultState(), ...parsed };
      }
    } catch (e) { /* ignore */ }
    return defaultState();
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  // Load state from MySQL on startup
  async function loadFromDB() {
    const res = await apiCall('get_all');
    if (res.success) {
      // Map DB format to app format
      state.members = res.members.map(m => ({
        id: String(m.id),
        name: m.name,
        color: m.color
      }));
      state.expenses = res.expenses.map(e => ({
        id: String(e.id),
        desc: e.description,
        amount: e.amount,
        paidBy: String(e.paid_by),
        category: e.category,
        splitMethod: e.split_method,
        splits: Object.fromEntries(Object.entries(e.splits).map(([k,v]) => [String(k), v])),
        date: e.expense_date,
      }));
      if (state.members.length > 0 && !state.currentUser) {
        state.currentUser = state.members[0].id;
      }
      saveState();
      renderAll();
    }
  }

  // ===== DOM REFERENCES =====
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  // Nav (sidebar)
  const navItems = $$('.nav-item');
  const tabPanels = $$('.tab-panel');

  // Members
  const memberNameInput = $('#memberNameInput');
  const btnAddMember = $('#btnAddMember');
  const membersGrid = $('#membersGrid');
  const membersEmpty = $('#membersEmpty');

  // Expense form
  const expDesc = $('#expDesc');
  const expAmount = $('#expAmount');
  const expPaidBy = $('#expPaidBy');
  const expCategory = $('#expCategory');
  const splitOptions = $$('.split-option');
  const splitMemberGrid = $('#splitMemberGrid');
  const customSplitArea = $('#customSplitArea');
  const btnCustomSplitArea = $('#customSplitArea');
  const btnAddExpense = $('#btnAddExpense');
  const btnCancelEdit = $('#btnCancelEdit');
  const expenseFormContent = $('#expenseFormContent');
  const noMembersMsg = $('#noMembersMsg');
  
  let editingExpenseId = null;

  if(btnCancelEdit) {
    btnCancelEdit.addEventListener('click', () => {
      resetExpenseForm();
    });
  }

  function resetExpenseForm() {
    expDesc.value = '';
    expAmount.value = '';
    expPaidBy.value = '';
    customSplitArea.innerHTML = '';
    editingExpenseId = null;
    btnAddExpense.textContent = 'Add Expense';
    if(btnCancelEdit) btnCancelEdit.style.display = 'none';
    currentSplitMethod = 'equal';
    splitOptions.forEach(b => b.classList.remove('active'));
    splitOptions[0].classList.add('active');
    selectedSplitMembers = new Set();
    if(state.members.length > 0) {
      state.members.forEach(m => selectedSplitMembers.add(m.id));
    }
    renderSplitMemberGrid();
  }

  // Dashboard
  const statTotal = $('#statTotal');
  const statTotalSub = $('#statTotalSub');
  const statOwed = $('#statOwed');
  const statOwedSub = $('#statOwedSub');
  const statOwe = $('#statOwe');
  const statOweSub = $('#statOweSub');
  const categoryChart = $('#categoryChart');
  const balanceList = $('#balanceList');
  const recentExpenseList = $('#recentExpenseList');

  // History
  const expenseList = $('#expenseList');
  const historyEmpty = $('#historyEmpty');
  const historyCount = $('#historyCount');
  const filterSearch = $('#filterSearch');
  const filterCategory = $('#filterCategory');
  const filterMember = $('#filterMember');

  // Settlements
  const settlementList = $('#settlementList');
  const settlementEmpty = $('#settlementEmpty');

  // Header actions
  const btnExport = $('#btnExport');
  const userGreeting = $('#userGreeting');
  const userAvatarDisplay = $('#userAvatarDisplay');

  // Right sidebar
  const quickExpDesc = $('#quickExpDesc');
  const quickExpAmount = $('#quickExpAmount');
  const quickExpPaidBy = $('#quickExpPaidBy');
  const btnQuickAdd = $('#btnQuickAdd');
  const groupsList = $('#groupsList');
  const settleList = $('#settleList');
  const settleSubtitle = $('#settleSubtitle');
  const btnViewSettlements = $('#btnViewSettlements');
  const btnAddMemberSidebar = $('#btnAddMemberSidebar');
  const linkManageGroups = $('#linkManageGroups');
  const linkViewAll = $('#linkViewAll');

  // Modal
  const confirmModal = $('#confirmModal');
  const confirmTitle = $('#confirmTitle');
  const confirmMessage = $('#confirmMessage');
  const confirmCancel = $('#confirmCancel');
  const confirmOk = $('#confirmOk');

  // Toast
  const toastContainer = $('#toastContainer');

  // Current split method
  let currentSplitMethod = 'equal';
  let selectedSplitMembers = new Set();

  // ===== UTILITY =====
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
  }

  function formatCurrency(amount) {
    return '₹' + Math.abs(amount).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr);
    const now = new Date();
    const diffMs = now - d;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Today, ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    if (diffDays === 1) return 'Yesterday, ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  }

  function getInitials(name) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return name.substring(0, 2).toUpperCase();
  }

  function getMemberById(id) {
    return state.members.find(m => m.id === id);
  }

  function getRelativeDate(dateStr) {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  // ===== TOAST =====
  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, 3000);
  }

  // ===== CONFIRM MODAL =====
  let confirmResolve = null;

  function showConfirm(title, message) {
    confirmTitle.textContent = title;
    confirmMessage.textContent = message;
    confirmModal.classList.add('show');
    return new Promise(resolve => {
      confirmResolve = resolve;
    });
  }

  confirmCancel.addEventListener('click', () => {
    confirmModal.classList.remove('show');
    if (confirmResolve) confirmResolve(false);
  });

  confirmOk.addEventListener('click', () => {
    confirmModal.classList.remove('show');
    if (confirmResolve) confirmResolve(true);
  });

  confirmModal.addEventListener('click', (e) => {
    if (e.target === confirmModal) {
      confirmModal.classList.remove('show');
      if (confirmResolve) confirmResolve(false);
    }
  });

  // ===== NAVIGATION (SIDEBAR) =====
  function switchTab(target) {
    navItems.forEach(t => t.classList.remove('active'));
    document.querySelector(`.nav-item[data-tab="${target}"]`)?.classList.add('active');
    tabPanels.forEach(p => {
      p.classList.remove('active');
      if (p.id === `panel-${target}`) p.classList.add('active');
    });
  }

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      switchTab(item.dataset.tab);
    });
  });

  // Link shortcuts
  if (linkViewAll) linkViewAll.addEventListener('click', () => switchTab('history'));
  if (btnViewSettlements) btnViewSettlements.addEventListener('click', () => switchTab('settlements'));
  if (linkManageGroups) linkManageGroups.addEventListener('click', () => switchTab('members'));
  if (btnAddMemberSidebar) {
    btnAddMemberSidebar.addEventListener('click', () => switchTab('members'));
  }

  // ===== MEMBER MANAGEMENT =====
  async function addMember(name) {
    name = name.trim();
    if (!name) {
      showToast('Please enter a name', 'error');
      return;
    }
    if (name.length > 30) {
      showToast('Name is too long (max 30 chars)', 'error');
      return;
    }
    if (state.members.some(m => m.name.toLowerCase() === name.toLowerCase())) {
      showToast('Member already exists', 'error');
      return;
    }

    const color = MEMBER_COLORS[state.members.length % MEMBER_COLORS.length];

    // Save to MySQL
    const res = await apiCall('add_member', { name, color }, 'POST');
    if (!res.success) {
      showToast(res.message || 'Failed to add member', 'error');
      return;
    }

    const member = {
      id: String(res.member.id),
      name: res.member.name,
      color: res.member.color,
    };
    state.members.push(member);

    // Set first member as current user
    if (state.members.length === 1) {
      state.currentUser = member.id;
    }

    saveState();
    renderAll();
    memberNameInput.value = '';
    memberNameInput.focus();
    showToast(`${name} added to the group!`, 'success');
  }

  async function removeMember(id) {
    const member = getMemberById(id);
    if (!member) return;

    const hasExpenses = state.expenses.some(e => e.paidBy === id || (e.splits && e.splits[id]));
    if (hasExpenses) {
      const ok = await showConfirm('Remove Member', `${member.name} has expenses. Removing them will delete related expenses. Continue?`);
      if (!ok) return;
    }

    // Delete from MySQL
    const res = await apiCall('delete_member', { member_id: parseInt(id) }, 'POST');
    if (!res.success) {
      showToast(res.message || 'Failed to remove member', 'error');
      return;
    }

    // Remove from local state
    state.expenses = state.expenses.filter(e => e.paidBy !== id && !(e.splits && e.splits[id]));
    state.members = state.members.filter(m => m.id !== id);
    if (state.currentUser === id) {
      state.currentUser = state.members.length > 0 ? state.members[0].id : null;
    }
    saveState();
    renderAll();
    showToast(`${member.name} removed`, 'info');
  }

  function renderMembers() {
    if (state.members.length === 0) {
      membersGrid.innerHTML = '';
      membersGrid.appendChild(membersEmpty);
      membersEmpty.style.display = 'block';
      return;
    }
    membersEmpty.style.display = 'none';
    membersGrid.innerHTML = '';
    state.members.forEach((m, i) => {
      const chip = document.createElement('div');
      chip.className = 'member-chip';
      chip.style.animationDelay = `${i * 0.05}s`;
      const isCurrentUser = m.id === state.currentUser;
      chip.innerHTML = `
        <div class="member-avatar" style="background: ${m.color}">${getInitials(m.name)}</div>
        <div class="member-info">
          <div class="member-name">${m.name} ${isCurrentUser ? '<span style="font-size:0.65rem;color:var(--accent-purple);">(You)</span>' : ''}</div>
          <div class="member-balance">${isCurrentUser ? 'Click others to set as You' : 'Click to set as You'}</div>
        </div>
        <button class="member-remove" data-id="${m.id}" title="Remove">✕</button>
      `;
      // Click to set as "You"
      chip.addEventListener('click', (e) => {
        if (e.target.closest('.member-remove')) return;
        state.currentUser = m.id;
        saveState();
        renderAll();
        showToast(`${m.name} set as You`, 'info');
      });
      chip.querySelector('.member-remove').addEventListener('click', () => removeMember(m.id));
      membersGrid.appendChild(chip);
    });
  }

  btnAddMember.addEventListener('click', () => addMember(memberNameInput.value));
  memberNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addMember(memberNameInput.value);
  });

  // ===== EXPENSE FORM =====
  function renderExpenseForm() {
    if (state.members.length < 2) {
      expenseFormContent.style.display = 'none';
      noMembersMsg.style.display = 'block';
      return;
    }
    expenseFormContent.style.display = 'block';
    noMembersMsg.style.display = 'none';

    // Paid by dropdown
    expPaidBy.innerHTML = '<option value="">Select who paid</option>';
    state.members.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name + (m.id === state.currentUser ? ' (You)' : '');
      expPaidBy.appendChild(opt);
    });

    // Split member chips
    renderSplitMemberGrid();

    // Filter member dropdown
    filterMember.innerHTML = '<option value="">All Members</option>';
    state.members.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name;
      filterMember.appendChild(opt);
    });

    // Quick add paid by
    quickExpPaidBy.innerHTML = '<option value="">Split With</option>';
    state.members.forEach(m => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name + (m.id === state.currentUser ? ' (You)' : '');
      quickExpPaidBy.appendChild(opt);
    });
  }

  function renderSplitMemberGrid() {
    splitMemberGrid.innerHTML = '';
    // Select all by default
    if (selectedSplitMembers.size === 0) {
      state.members.forEach(m => selectedSplitMembers.add(m.id));
    }
    // Ensure only existing members
    selectedSplitMembers = new Set([...selectedSplitMembers].filter(id => state.members.some(m => m.id === id)));
    if (selectedSplitMembers.size === 0) {
      state.members.forEach(m => selectedSplitMembers.add(m.id));
    }

    state.members.forEach(m => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'member-select-chip' + (selectedSplitMembers.has(m.id) ? ' selected' : '');
      chip.innerHTML = `
        <span class="mini-avatar" style="background:${m.color}">${getInitials(m.name)}</span>
        ${m.name}
      `;
      chip.addEventListener('click', () => {
        if (selectedSplitMembers.has(m.id)) {
          if (selectedSplitMembers.size > 1) selectedSplitMembers.delete(m.id);
        } else {
          selectedSplitMembers.add(m.id);
        }
        renderSplitMemberGrid();
        renderCustomSplitInputs();
      });
      splitMemberGrid.appendChild(chip);
    });
  }

  // Split method toggle
  splitOptions.forEach(btn => {
    btn.addEventListener('click', () => {
      splitOptions.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentSplitMethod = btn.dataset.split;
      renderCustomSplitInputs();
    });
  });

  function renderCustomSplitInputs() {
    if (currentSplitMethod === 'equal') {
      customSplitArea.innerHTML = '';
      return;
    }

    const selectedMembers = state.members.filter(m => selectedSplitMembers.has(m.id));
    const label = currentSplitMethod === 'percentage' ? '%' : '₹';

    let html = '<div class="custom-split-grid">';
    selectedMembers.forEach(m => {
      html += `
        <div class="custom-split-row">
          <div class="member-avatar" style="background:${m.color};width:28px;height:28px;font-size:0.65rem;">${getInitials(m.name)}</div>
          <span class="member-name">${m.name}</span>
          <input type="number" id="split_${m.id}" placeholder="0" min="0" step="0.01" />
          <span style="color:var(--text-muted);font-size:0.8rem;">${label}</span>
        </div>
      `;
    });
    html += '</div>';
    customSplitArea.innerHTML = html;
  }

  // Add expense
  btnAddExpense.addEventListener('click', async () => {
    const desc = expDesc.value.trim();
    const amount = parseFloat(expAmount.value);
    const paidBy = expPaidBy.value;
    const category = expCategory.value;

    if (!desc) return showToast('Enter a description', 'error');
    if (!amount || amount <= 0) return showToast('Enter a valid amount', 'error');
    if (!paidBy) return showToast('Select who paid', 'error');
    if (selectedSplitMembers.size === 0) return showToast('Select at least one member to split', 'error');

    const selectedIds = [...selectedSplitMembers];
    let splits = {};

    if (currentSplitMethod === 'equal') {
      const share = amount / selectedIds.length;
      selectedIds.forEach(id => splits[id] = Math.round(share * 100) / 100);
    } else if (currentSplitMethod === 'custom') {
      let total = 0;
      selectedIds.forEach(id => {
        const input = $(`#split_${id}`);
        const val = input ? parseFloat(input.value) || 0 : 0;
        splits[id] = val;
        total += val;
      });
      if (Math.abs(total - amount) > 0.01) {
        return showToast(`Custom amounts (₹${total.toFixed(2)}) don't add up to ₹${amount.toFixed(2)}`, 'error');
      }
    } else if (currentSplitMethod === 'percentage') {
      let totalPct = 0;
      selectedIds.forEach(id => {
        const input = $(`#split_${id}`);
        const pct = input ? parseFloat(input.value) || 0 : 0;
        totalPct += pct;
        splits[id] = Math.round((pct / 100) * amount * 100) / 100;
      });
      if (Math.abs(totalPct - 100) > 0.1) {
        return showToast(`Percentages (${totalPct.toFixed(1)}%) must add up to 100%`, 'error');
      }
    }

    // Save to MySQL
    const action = editingExpenseId ? 'edit_expense' : 'add_expense';
    const payload = {
      description: desc,
      amount,
      paid_by: parseInt(paidBy),
      category,
      split_method: currentSplitMethod,
      splits,
      expense_date: editingExpenseId ? (state.expenses.find(e => e.id === editingExpenseId)?.date.slice(0, 19).replace('T', ' ') || new Date().toISOString().slice(0, 19).replace('T', ' ')) : new Date().toISOString().slice(0, 19).replace('T', ' ')
    };
    if (editingExpenseId) payload.expense_id = parseInt(editingExpenseId);

    const res = await apiCall(action, payload, 'POST');

    if (!res.success) {
      showToast(res.message || `Failed to ${editingExpenseId ? 'update' : 'add'} expense`, 'error');
      return;
    }

    const expense = {
      id: String(res.expense.id),
      desc,
      amount,
      paidBy,
      category,
      splitMethod: currentSplitMethod,
      splits,
      date: editingExpenseId ? state.expenses.find(e => e.id === editingExpenseId)?.date : new Date().toISOString(),
    };

    if (editingExpenseId) {
      state.expenses = state.expenses.map(e => e.id === editingExpenseId ? expense : e);
    } else {
      state.expenses.unshift(expense);
    }
    
    saveState();
    renderAll();

    resetExpenseForm();
    showToast(`Expense ${editingExpenseId ? 'updated' : 'added'} successfully!`, 'success');
  });

  // Quick Add Expense
  btnQuickAdd.addEventListener('click', async () => {
    const desc = quickExpDesc.value.trim();
    const amount = parseFloat(quickExpAmount.value);
    const paidBy = quickExpPaidBy.value || state.currentUser;

    if (!desc) return showToast('Enter a description', 'error');
    if (!amount || amount <= 0) return showToast('Enter a valid amount', 'error');
    if (state.members.length < 2) return showToast('Add at least 2 members first', 'error');
    if (!paidBy) return showToast('Select who paid', 'error');

    const share = amount / state.members.length;
    const splits = {};
    state.members.forEach(m => splits[m.id] = Math.round(share * 100) / 100);

    // Save to MySQL
    const res = await apiCall('add_expense', {
      description: desc,
      amount,
      paid_by: parseInt(paidBy),
      category: 'other',
      split_method: 'equal',
      splits,
      expense_date: new Date().toISOString().slice(0, 19).replace('T', ' ')
    }, 'POST');

    if (!res.success) {
      showToast(res.message || 'Failed to add expense', 'error');
      return;
    }

    const expense = {
      id: String(res.expense.id),
      desc,
      amount,
      paidBy,
      category: 'other',
      splitMethod: 'equal',
      splits,
      date: new Date().toISOString(),
    };

    state.expenses.unshift(expense);
    saveState();
    renderAll();

    quickExpDesc.value = '';
    quickExpAmount.value = '';
    quickExpPaidBy.value = '';
    showToast('Expense added!', 'success');
  });

  // ===== CALCULATE BALANCES =====
  function calculateBalances() {
    // net[memberId] = how much the group owes them (positive = they are owed, negative = they owe)
    const net = {};
    state.members.forEach(m => net[m.id] = 0);

    state.expenses.forEach(exp => {
      // The payer paid the full amount
      if (net[exp.paidBy] !== undefined) {
        net[exp.paidBy] += exp.amount;
      }
      // Each split member owes their share
      for (const [memberId, share] of Object.entries(exp.splits)) {
        if (net[memberId] !== undefined) {
          net[memberId] -= share;
        }
      }
    });

    return net;
  }

  // ===== SETTLEMENT ALGORITHM (minimize transactions) =====
  function calculateSettlements() {
    const net = calculateBalances();
    const creditors = []; // { id, amount } (positive net)
    const debtors = [];   // { id, amount } (negative net, stored as positive)

    for (const [id, amount] of Object.entries(net)) {
      if (amount > 0.01) {
        creditors.push({ id, amount });
      } else if (amount < -0.01) {
        debtors.push({ id, amount: -amount });
      }
    }

    // Sort descending
    creditors.sort((a, b) => b.amount - a.amount);
    debtors.sort((a, b) => b.amount - a.amount);

    const settlements = [];
    let i = 0, j = 0;

    while (i < debtors.length && j < creditors.length) {
      const debtor = debtors[i];
      const creditor = creditors[j];
      const settle = Math.min(debtor.amount, creditor.amount);

      if (settle > 0.01) {
        settlements.push({
          from: debtor.id,
          to: creditor.id,
          amount: Math.round(settle * 100) / 100,
        });
      }

      debtor.amount -= settle;
      creditor.amount -= settle;

      if (debtor.amount < 0.01) i++;
      if (creditor.amount < 0.01) j++;
    }

    return settlements;
  }

  // ===== RENDER DASHBOARD =====
  function renderDashboard() {
    const totalSpent = state.expenses.reduce((sum, e) => sum + e.amount, 0);
    const net = calculateBalances();
    const currentNet = state.currentUser ? (net[state.currentUser] || 0) : 0;

    // Total balance card
    if (currentNet >= 0) {
      statTotal.textContent = '+' + formatCurrency(currentNet);
      statTotal.className = 'balance-card-value ' + (currentNet > 0 ? 'positive' : 'neutral');
    } else {
      statTotal.textContent = '-' + formatCurrency(Math.abs(currentNet));
      statTotal.className = 'balance-card-value negative';
    }
    statTotalSub.textContent = `${state.expenses.length} expense${state.expenses.length !== 1 ? 's' : ''}`;

    // You owe
    const settlements = calculateSettlements();
    const iOwe = settlements.filter(s => s.from === state.currentUser);
    const iAmOwed = settlements.filter(s => s.to === state.currentUser);

    const totalOwe = iOwe.reduce((s, x) => s + x.amount, 0);
    const totalOwed = iAmOwed.reduce((s, x) => s + x.amount, 0);

    statOwe.textContent = totalOwe > 0 ? '-' + formatCurrency(totalOwe) : '₹0';
    if (statOweSub) statOweSub.textContent = `To ${iOwe.length} people`;

    statOwed.textContent = totalOwed > 0 ? '+' + formatCurrency(totalOwed) : '₹0';
    if (statOwedSub) statOwedSub.textContent = `From ${iAmOwed.length} people`;

    // Category chart
    renderCategoryChart();

    // Balance list
    renderBalanceList(net);

    // Recent expenses (dashboard)
    renderRecentExpenses();

    // Right sidebar widgets
    renderGroupsWidget();
    renderSettleWidget(settlements);
  }

  function renderRecentExpenses() {
    const recent = state.expenses.slice(0, 8);
    const dashboardEmpty = $('#dashboardEmpty');

    if (recent.length === 0) {
      recentExpenseList.innerHTML = '';
      if (dashboardEmpty) {
        recentExpenseList.appendChild(dashboardEmpty);
        dashboardEmpty.style.display = 'block';
      }
      return;
    }

    if (dashboardEmpty) dashboardEmpty.style.display = 'none';
    recentExpenseList.innerHTML = '';

    recent.forEach((exp, i) => {
      const cat = CATEGORIES[exp.category] || CATEGORIES.other;
      const payer = getMemberById(exp.paidBy);
      const payerName = payer ? payer.name : 'Unknown';
      const splitCount = Object.keys(exp.splits).length;

      // Determine status for current user
      let statusText = '';
      let statusClass = '';
      if (exp.paidBy === state.currentUser) {
        statusText = 'You paid';
        statusClass = 'you-paid';
      } else if (exp.splits[state.currentUser]) {
        statusText = 'You owe ' + formatCurrency(exp.splits[state.currentUser]);
        statusClass = 'you-owe';
      } else {
        statusText = 'Not involved';
        statusClass = '';
      }

      // Split avatars
      let avatarsHtml = '';
      const splitMembers = Object.keys(exp.splits).slice(0, 3);
      splitMembers.forEach(id => {
        const m = getMemberById(id);
        if (m) {
          avatarsHtml += `<div class="split-avatar-mini" style="background:${m.color}">${getInitials(m.name)}</div>`;
        }
      });
      const remaining = Object.keys(exp.splits).length - 3;
      if (remaining > 0) {
        avatarsHtml += `<div class="split-avatar-mini split-avatar-more">+${remaining}</div>`;
      }

      const item = document.createElement('div');
      item.className = 'expense-item';
      item.style.animationDelay = `${i * 0.04}s`;
      item.innerHTML = `
        <div class="expense-category-icon cat-${exp.category}">${cat.abbr}</div>
        <div class="expense-details">
          <div class="expense-desc">${exp.desc}</div>
          <div class="expense-meta">
            <span>${formatDate(exp.date)} • ${payerName === (getMemberById(state.currentUser)?.name) ? 'You' : payerName}</span>
          </div>
        </div>
        <div class="expense-split-info">
          Split between ${splitCount} people
          <div class="split-avatars">${avatarsHtml}</div>
        </div>
        <div class="expense-amount-col">
          <div class="expense-amount">${formatCurrency(exp.amount)}</div>
          <div class="expense-status ${statusClass}">${statusText}</div>
        </div>
      `;

      recentExpenseList.appendChild(item);
    });
  }

  function renderGroupsWidget() {
    if (!groupsList) return;
    if (state.members.length === 0) {
      groupsList.innerHTML = '<p style="font-size:0.82rem;color:var(--text-muted);padding:8px 0;">No members yet. Add members to get started.</p>';
      return;
    }

    const net = calculateBalances();
    let html = '';
    // Show member as "groups" for now
    const groupColors = ['#7c3aed', '#ef4444', '#f59e0b', '#10b981', '#ec4899'];
    state.members.forEach((m, i) => {
      const bal = net[m.id] || 0;
      let balClass = 'zero';
      let balText = '₹0.00';
      if (bal > 0.01) { balClass = 'positive'; balText = '+' + formatCurrency(bal); }
      else if (bal < -0.01) { balClass = 'negative'; balText = '-' + formatCurrency(Math.abs(bal)); }

      html += `
        <div class="group-item">
          <div class="group-avatar" style="background:${m.color}">${getInitials(m.name)}</div>
          <div class="group-info">
            <div class="group-name">${m.name}</div>
            <div class="group-members-count">${m.id === state.currentUser ? 'You' : 'Member'}</div>
          </div>
          <div class="group-balance ${balClass}">${balText}</div>
        </div>
      `;
    });
    groupsList.innerHTML = html;
  }

  function renderSettleWidget(settlements) {
    if (!settleList) return;
    // Show settlements involving current user
    const mySettlements = settlements.filter(s => s.from === state.currentUser || s.to === state.currentUser);

    if (mySettlements.length === 0) {
      settleSubtitle.textContent = 'All settled up!';
      settleList.innerHTML = '';
      return;
    }

    settleSubtitle.textContent = `You have ${mySettlements.length} pending settlement${mySettlements.length > 1 ? 's' : ''}`;

    let html = '';
    mySettlements.slice(0, 4).forEach(s => {
      const other = s.from === state.currentUser ? getMemberById(s.to) : getMemberById(s.from);
      if (!other) return;
      html += `
        <div class="settle-item">
          <div class="settle-avatar" style="background:${other.color}">${getInitials(other.name)}</div>
          <div class="settle-name">${other.name}</div>
          <div class="settle-amount">${formatCurrency(s.amount)}</div>
        </div>
      `;
    });
    settleList.innerHTML = html;
  }

  function renderCategoryChart() {
    const catTotals = {};
    state.expenses.forEach(e => {
      catTotals[e.category] = (catTotals[e.category] || 0) + e.amount;
    });

    const entries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) {
      categoryChart.innerHTML = '<div class="empty-state"><div class="empty-icon-circle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 3v18h18"/><path d="M7 16l4-8 4 4 4-6"/></svg></div><p>Add expenses to see category breakdown</p></div>';
      return;
    }

    const max = entries[0][1];
    let html = '';
    entries.forEach(([cat, total]) => {
      const info = CATEGORIES[cat] || CATEGORIES.other;
      const pct = (total / max) * 100;
      html += `
        <div class="chart-bar-row">
          <span class="chart-label">${info.label}</span>
          <div class="chart-bar-track">
            <div class="chart-bar-fill ${cat}" style="width: ${pct}%">${formatCurrency(total)}</div>
          </div>
        </div>
      `;
    });
    categoryChart.innerHTML = html;

    // Animate bars
    requestAnimationFrame(() => {
      categoryChart.querySelectorAll('.chart-bar-fill').forEach(bar => {
        const w = bar.style.width;
        bar.style.width = '0%';
        requestAnimationFrame(() => { bar.style.width = w; });
      });
    });
  }

  function renderBalanceList(net) {
    if (state.members.length === 0) {
      balanceList.innerHTML = '<div class="empty-state"><div class="empty-icon-circle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg></div><p>Add members and expenses to see balances</p></div>';
      return;
    }

    let html = '';
    state.members.forEach(m => {
      const bal = net[m.id] || 0;
      let cls = 'zero';
      let sign = '';
      if (bal > 0.01) { cls = 'positive'; sign = '+'; }
      else if (bal < -0.01) { cls = 'negative'; sign = '-'; }

      html += `
        <div class="balance-item">
          <div class="member-info-row">
            <div class="member-avatar" style="background:${m.color};width:32px;height:32px;font-size:0.7rem;">${getInitials(m.name)}</div>
            <span style="font-size:0.88rem;font-weight:500;">${m.name}</span>
          </div>
          <span class="balance-amount ${cls}">${sign}${formatCurrency(bal)}</span>
        </div>
      `;
    });
    balanceList.innerHTML = html;
  }

  // ===== RENDER HISTORY =====
  function renderHistory() {
    const search = filterSearch.value.toLowerCase();
    const catFilter = filterCategory.value;
    const memFilter = filterMember.value;

    let filtered = state.expenses.filter(e => {
      if (search && !e.desc.toLowerCase().includes(search)) return false;
      if (catFilter && e.category !== catFilter) return false;
      if (memFilter && e.paidBy !== memFilter && !(e.splits && e.splits[memFilter])) return false;
      return true;
    });

    historyCount.textContent = `${filtered.length} expense${filtered.length !== 1 ? 's' : ''}`;

    if (filtered.length === 0) {
      expenseList.innerHTML = '';
      expenseList.appendChild(historyEmpty);
      historyEmpty.style.display = 'block';
      return;
    }

    historyEmpty.style.display = 'none';
    expenseList.innerHTML = '';

    filtered.forEach((exp, i) => {
      const cat = CATEGORIES[exp.category] || CATEGORIES.other;
      const payer = getMemberById(exp.paidBy);
      const payerName = payer ? payer.name : 'Unknown';
      const splitNames = Object.keys(exp.splits).map(id => {
        const m = getMemberById(id);
        return m ? m.name : 'Unknown';
      }).join(', ');

      const item = document.createElement('div');
      item.className = 'expense-item';
      item.style.animationDelay = `${i * 0.04}s`;
      item.innerHTML = `
        <div class="expense-category-icon cat-${exp.category}">${cat.abbr}</div>
        <div class="expense-details">
          <div class="expense-desc">${exp.desc}</div>
          <div class="expense-meta">
            <span>Paid by <strong>${payerName}</strong></span>
            <span>${getRelativeDate(exp.date)}</span>
            <span>Split: ${splitNames}</span>
          </div>
        </div>
        <div class="expense-amount-col">
          <div class="expense-amount">${formatCurrency(exp.amount)}</div>
        </div>
        <div style="display:flex; flex-direction:column; gap:4px; margin-left:12px;">
          <button class="expense-edit" data-id="${exp.id}" title="Edit" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:1.1rem;padding:4px;" onmouseover="this.style.color='var(--accent-blue)'" onmouseout="this.style.color='var(--text-muted)'">✎</button>
          <button class="expense-delete" data-id="${exp.id}" title="Delete" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:1.1rem;padding:4px;" onmouseover="this.style.color='var(--danger-red)'" onmouseout="this.style.color='var(--text-muted)'">✕</button>
        </div>
      `;

      item.querySelector('.expense-edit').addEventListener('click', () => {
        editingExpenseId = exp.id;
        expDesc.value = exp.desc;
        expAmount.value = exp.amount;
        expPaidBy.value = exp.paidBy;
        expCategory.value = exp.category;
        
        currentSplitMethod = exp.splitMethod;
        splitOptions.forEach(b => b.classList.remove('active'));
        document.querySelector(`.split-option[data-split="${exp.splitMethod}"]`)?.classList.add('active');
        
        selectedSplitMembers = new Set(Object.keys(exp.splits));
        renderSplitMemberGrid();
        
        if (currentSplitMethod !== 'equal') {
          setTimeout(() => {
            Object.keys(exp.splits).forEach(id => {
               const input = document.getElementById(`split_${id}`);
               if (input) {
                 if (currentSplitMethod === 'percentage') {
                   input.value = Math.round((exp.splits[id] / exp.amount) * 100);
                 } else {
                   input.value = exp.splits[id];
                 }
               }
            });
          }, 0);
        }
        
        btnAddExpense.textContent = 'Save Changes';
        if(btnCancelEdit) btnCancelEdit.style.display = 'block';
        switchTab('add-expense');
      });

      item.querySelector('.expense-delete').addEventListener('click', async () => {
        const ok = await showConfirm('Delete Expense', `Delete "${exp.desc}" (${formatCurrency(exp.amount)})?`);
        if (ok) {
          // Delete from MySQL
          const res = await apiCall('delete_expense', { expense_id: parseInt(exp.id) }, 'POST');
          if (!res.success) {
            showToast(res.message || 'Failed to delete expense', 'error');
            return;
          }
          state.expenses = state.expenses.filter(e => e.id !== exp.id);
          saveState();
          renderAll();
          showToast('Expense deleted', 'info');
        }
      });

      expenseList.appendChild(item);
    });
  }

  filterSearch.addEventListener('input', renderHistory);
  filterCategory.addEventListener('change', renderHistory);
  filterMember.addEventListener('change', renderHistory);

  // ===== RENDER SETTLEMENTS =====
  function renderSettlements() {
    const settlements = calculateSettlements();

    if (settlements.length === 0) {
      settlementList.innerHTML = '';
      if (state.expenses.length > 0) {
        settlementList.innerHTML = `
          <div class="settled-message">
            <div class="checkmark-circle"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg></div>
            <h3>All Settled!</h3>
            <p>Everyone is even — no payments needed.</p>
          </div>
        `;
      } else {
        settlementList.appendChild(settlementEmpty);
        settlementEmpty.style.display = 'block';
      }
      return;
    }

    settlementEmpty.style.display = 'none';
    settlementList.innerHTML = '';

    settlements.forEach((s, i) => {
      const from = getMemberById(s.from);
      const to = getMemberById(s.to);
      if (!from || !to) return;

      const item = document.createElement('div');
      item.className = 'settlement-item';
      item.style.animationDelay = `${i * 0.1}s`;
      item.innerHTML = `
        <div class="settlement-arrow">
          <div class="settlement-from">
            <div class="member-avatar" style="background:${from.color};width:36px;height:36px;font-size:0.8rem;">${getInitials(from.name)}</div>
            <strong>${from.name}</strong>
          </div>
          <span class="settlement-icon">→</span>
          <div class="settlement-to">
            <div class="member-avatar" style="background:${to.color};width:36px;height:36px;font-size:0.8rem;">${getInitials(to.name)}</div>
            <strong>${to.name}</strong>
          </div>
        </div>
        <div class="settlement-amount">${formatCurrency(s.amount)}</div>
      `;
      settlementList.appendChild(item);
    });
  }

  // ===== EXPORT =====
  btnExport.addEventListener('click', () => {
    const data = JSON.stringify(state, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `splitwise_export_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Data exported!', 'success');
  });

  // ===== LOGOUT (via user profile) =====
  const userProfileBtn = $('#userProfileBtn');
  if (userProfileBtn) {
    userProfileBtn.addEventListener('click', async () => {
      const ok = await showConfirm('Sign Out', 'Do you want to sign out?');
      if (ok) {
        try {
          await fetch('api/index.php?action=logout');
        } catch (e) { /* ignore */ }
        localStorage.removeItem('splitwise_user');
        window.location.href = 'login.html';
      }
    });
  }

  // ===== ANALYTICS =====
  const monthLabel = $('#monthLabel');
  const btnPrevMonth = $('#btnPrevMonth');
  const btnNextMonth = $('#btnNextMonth');
  const monthTotal = $('#monthTotal');
  const monthExpCount = $('#monthExpCount');
  const monthDailyAvg = $('#monthDailyAvg');
  const monthHighest = $('#monthHighest');
  const monthHighestDesc = $('#monthHighestDesc');
  const monthChange = $('#monthChange');
  const monthChangeSub = $('#monthChangeSub');
  const dailyTrendChart = $('#dailyTrendChart');
  const monthlyCategoryChart = $('#monthlyCategoryChart');
  const memberMonthlyBreakdown = $('#memberMonthlyBreakdown');
  const topExpensesList = $('#topExpensesList');

  // Current analytics month
  let analyticsYear = new Date().getFullYear();
  let analyticsMonth = new Date().getMonth(); // 0-indexed

  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  const CAT_COLORS = {
    food: '#f59e0b',
    transport: '#3b82f6',
    entertainment: '#ec4899',
    shopping: '#7c3aed',
    bills: '#ef4444',
    other: '#64748b',
  };

  btnPrevMonth.addEventListener('click', () => {
    analyticsMonth--;
    if (analyticsMonth < 0) { analyticsMonth = 11; analyticsYear--; }
    renderAnalytics();
  });

  btnNextMonth.addEventListener('click', () => {
    analyticsMonth++;
    if (analyticsMonth > 11) { analyticsMonth = 0; analyticsYear++; }
    renderAnalytics();
  });

  function getMonthExpenses(year, month) {
    return state.expenses.filter(e => {
      const d = new Date(e.date);
      return d.getFullYear() === year && d.getMonth() === month;
    });
  }

  function getDaysInMonth(year, month) {
    return new Date(year, month + 1, 0).getDate();
  }

  function renderAnalytics() {
    monthLabel.textContent = `${MONTH_NAMES[analyticsMonth]} ${analyticsYear}`;

    const expenses = getMonthExpenses(analyticsYear, analyticsMonth);
    const prevExpenses = getMonthExpenses(
      analyticsMonth === 0 ? analyticsYear - 1 : analyticsYear,
      analyticsMonth === 0 ? 11 : analyticsMonth - 1
    );

    // --- Summary Stats ---
    const total = expenses.reduce((s, e) => s + e.amount, 0);
    const prevTotal = prevExpenses.reduce((s, e) => s + e.amount, 0);
    const daysInMonth = getDaysInMonth(analyticsYear, analyticsMonth);
    const today = new Date();
    const daysElapsed = (analyticsYear === today.getFullYear() && analyticsMonth === today.getMonth())
      ? today.getDate() : daysInMonth;
    const dailyAvg = daysElapsed > 0 ? total / daysElapsed : 0;

    monthTotal.textContent = formatCurrency(total);
    monthExpCount.textContent = `${expenses.length} expense${expenses.length !== 1 ? 's' : ''}`;
    monthDailyAvg.textContent = formatCurrency(dailyAvg);

    // Highest expense
    if (expenses.length > 0) {
      const highest = expenses.reduce((a, b) => a.amount > b.amount ? a : b);
      monthHighest.textContent = formatCurrency(highest.amount);
      monthHighestDesc.textContent = highest.desc;
    } else {
      monthHighest.textContent = '₹0';
      monthHighestDesc.textContent = '-';
    }

    // Month-over-month change
    if (prevTotal > 0) {
      const pctChange = ((total - prevTotal) / prevTotal) * 100;
      const sign = pctChange > 0 ? '+' : '';
      monthChange.textContent = `${sign}${pctChange.toFixed(1)}%`;
      monthChange.className = 'stat-value ' + (pctChange > 0 ? 'trend-up' : pctChange < 0 ? 'trend-down' : 'trend-neutral');
      monthChangeSub.textContent = pctChange > 0 ? 'more than last month' : pctChange < 0 ? 'less than last month' : 'same as last month';
    } else if (total > 0) {
      monthChange.textContent = 'New';
      monthChange.className = 'stat-value trend-neutral';
      monthChangeSub.textContent = 'no data last month';
    } else {
      monthChange.textContent = '-';
      monthChange.className = 'stat-value trend-neutral';
      monthChangeSub.textContent = 'no data';
    }

    // --- Daily Trend Chart ---
    renderDailyTrend(expenses, daysInMonth);

    // --- Category Donut ---
    renderMonthlyCategories(expenses, total);

    // --- Member Spending ---
    renderMemberSpending(expenses);

    // --- Top Expenses ---
    renderTopExpenses(expenses);
  }

  function renderDailyTrend(expenses, daysInMonth) {
    if (expenses.length === 0) {
      dailyTrendChart.innerHTML = '<div class="empty-state"><div class="empty-icon-circle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 3v18h18"/><path d="M7 16l4-8 4 4 4-6"/></svg></div><p>No expenses this month</p></div>';
      return;
    }

    // Group by day
    const dailyTotals = new Array(daysInMonth).fill(0);
    expenses.forEach(e => {
      const day = new Date(e.date).getDate();
      dailyTotals[day - 1] += e.amount;
    });

    const maxDaily = Math.max(...dailyTotals, 1);

    let barsHtml = '';
    for (let i = 0; i < daysInMonth; i++) {
      const pct = (dailyTotals[i] / maxDaily) * 100;
      const showLabel = (i === 0 || i === Math.floor(daysInMonth / 4) || i === Math.floor(daysInMonth / 2) || i === Math.floor(3 * daysInMonth / 4) || i === daysInMonth - 1);
      barsHtml += `
        <div class="trend-bar-wrapper">
          <div class="trend-bar" style="height: ${Math.max(pct, 1.5)}%">
            <div class="trend-bar-tooltip">${formatCurrency(dailyTotals[i])} · Day ${i + 1}</div>
          </div>
          ${showLabel ? `<span class="trend-bar-day">${i + 1}</span>` : ''}
        </div>
      `;
    }

    dailyTrendChart.innerHTML = `<div class="trend-chart">${barsHtml}</div>`;

    // Animate bars
    requestAnimationFrame(() => {
      dailyTrendChart.querySelectorAll('.trend-bar').forEach(bar => {
        const h = bar.style.height;
        bar.style.height = '1.5%';
        requestAnimationFrame(() => { bar.style.height = h; });
      });
    });
  }

  function renderMonthlyCategories(expenses, total) {
    if (expenses.length === 0) {
      monthlyCategoryChart.innerHTML = '<div class="empty-state"><div class="empty-icon-circle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><path d="M12 2a10 10 0 0 1 10 10"/><path d="M12 12V2"/><path d="M12 12l7.07 7.07"/></svg></div><p>No data for this month</p></div>';
      return;
    }

    const catTotals = {};
    expenses.forEach(e => {
      catTotals[e.category] = (catTotals[e.category] || 0) + e.amount;
    });

    const entries = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);

    // Build donut SVG
    const radius = 50;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    let circlesHtml = '';
    let legendHtml = '';

    // Background circle
    circlesHtml += `<circle cx="70" cy="70" r="${radius}" stroke="#e8e9f0" stroke-dasharray="${circumference}" stroke-dashoffset="0"/>`;

    entries.forEach(([cat, val]) => {
      const pct = val / total;
      const dash = pct * circumference;
      const color = CAT_COLORS[cat] || CAT_COLORS.other;
      const info = CATEGORIES[cat] || CATEGORIES.other;

      circlesHtml += `<circle cx="70" cy="70" r="${radius}" stroke="${color}" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="-${offset}"/>`;
      offset += dash;

      legendHtml += `
        <div class="donut-legend-item">
          <div class="donut-legend-dot" style="background:${color}"></div>
          <span class="donut-legend-label">${info.label}</span>
          <span class="donut-legend-value">${formatCurrency(val)}</span>
        </div>
      `;
    });

    monthlyCategoryChart.innerHTML = `
      <div class="donut-wrapper">
        <div class="donut-ring-container">
          <svg viewBox="0 0 140 140">${circlesHtml}</svg>
          <div class="donut-center-label">
            <span class="amount">${formatCurrency(total)}</span>
            <span class="sub">Total</span>
          </div>
        </div>
        <div class="donut-legend">${legendHtml}</div>
      </div>
    `;
  }

  function renderMemberSpending(expenses) {
    if (expenses.length === 0 || state.members.length === 0) {
      memberMonthlyBreakdown.innerHTML = '<div class="empty-state"><div class="empty-icon-circle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg></div><p>No member data for this month</p></div>';
      return;
    }

    // Calculate how much each member paid (not split)
    const memberPaid = {};
    state.members.forEach(m => memberPaid[m.id] = 0);
    expenses.forEach(e => {
      if (memberPaid[e.paidBy] !== undefined) {
        memberPaid[e.paidBy] += e.amount;
      }
    });

    const sorted = state.members
      .map(m => ({ ...m, paid: memberPaid[m.id] || 0 }))
      .sort((a, b) => b.paid - a.paid);

    const maxPaid = sorted[0]?.paid || 1;

    let html = '<div class="member-spend-list">';
    sorted.forEach(m => {
      const pct = (m.paid / maxPaid) * 100;
      html += `
        <div class="member-spend-row">
          <div class="member-spend-info">
            <div class="member-avatar" style="background:${m.color};width:28px;height:28px;font-size:0.62rem;">${getInitials(m.name)}</div>
            <span class="name">${m.name}</span>
          </div>
          <div class="member-spend-bar-track">
            <div class="member-spend-bar-fill" style="width:${pct}%;background:${m.color};opacity:0.8;">${formatCurrency(m.paid)}</div>
          </div>
        </div>
      `;
    });
    html += '</div>';
    memberMonthlyBreakdown.innerHTML = html;

    // Animate
    requestAnimationFrame(() => {
      memberMonthlyBreakdown.querySelectorAll('.member-spend-bar-fill').forEach(bar => {
        const w = bar.style.width;
        bar.style.width = '0%';
        requestAnimationFrame(() => { bar.style.width = w; });
      });
    });
  }

  function renderTopExpenses(expenses) {
    if (expenses.length === 0) {
      topExpensesList.innerHTML = '<div class="empty-state"><div class="empty-icon-circle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/></svg></div><p>No expenses this month</p></div>';
      return;
    }

    const sorted = [...expenses].sort((a, b) => b.amount - a.amount).slice(0, 5);

    let html = '';
    sorted.forEach((exp, i) => {
      const cat = CATEGORIES[exp.category] || CATEGORIES.other;
      const payer = getMemberById(exp.paidBy);
      const payerName = payer ? payer.name : 'Unknown';

      html += `
        <div class="expense-item" style="animation-delay:${i * 0.06}s">
          <div class="expense-category-icon cat-${exp.category}">${cat.abbr}</div>
          <div class="expense-details">
            <div class="expense-desc">${exp.desc}</div>
            <div class="expense-meta">
              <span>Paid by <strong>${payerName}</strong></span>
              <span>${getRelativeDate(exp.date)}</span>
            </div>
          </div>
          <div class="expense-amount-col">
            <div class="expense-amount">${formatCurrency(exp.amount)}</div>
          </div>
        </div>
      `;
    });
    topExpensesList.innerHTML = html;
  }

  // ===== USER GREETING =====
  function showUserGreeting() {
    try {
      const user = JSON.parse(localStorage.getItem('splitwise_user'));
      if (user && user.name) {
        userGreeting.textContent = user.name;
        userAvatarDisplay.textContent = getInitials(user.name);
      }
    } catch (e) { /* ignore */ }
  }

  // ===== RENDER ALL =====
  function renderAll() {
    renderMembers();
    renderExpenseForm();
    renderDashboard();
    renderHistory();
    renderSettlements();
    renderAnalytics();
  }

  // ===== INITIALIZE =====
  showUserGreeting();
  renderAll();
  // Load data from MySQL (overrides localStorage with DB data)
  loadFromDB();

})();
