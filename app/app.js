// DompetKeluarga — vanilla JS app. Hash-routed pages, live calculations,
// localStorage persistence. No network requests: all data lives in data.js
// (seed) and in the browser's localStorage after the first change.

(function () {
  'use strict';

  var KEY = 'dompetkeluarga-v1';
  var state = load();

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.transactions && parsed.categories) return parsed;
      }
    } catch (e) { /* corrupted storage: fall back to seed */ }
    return JSON.parse(JSON.stringify(window.DK_SEED));
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
  }

  // ---------- helpers ----------
  var fmt = new Intl.NumberFormat('id-ID');
  function rp(n) { return 'Rp' + fmt.format(Math.round(n)); }
  function rpShort(n) {
    if (n >= 1000000) return 'Rp' + (n / 1000000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' jt';
    if (n >= 1000) return 'Rp' + Math.round(n / 1000) + ' rb';
    return rp(n);
  }
  function pct(a, b) { return b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function catById(id) {
    for (var i = 0; i < state.categories.length; i++) if (state.categories[i].id === id) return state.categories[i];
    return { id: id, name: id, icon: '🧾', color: '#8a94a6' };
  }
  function monthTx(month) {
    return state.transactions.filter(function (t) { return t.date.slice(0, 7) === month; });
  }
  function monthIncome(month) {
    var s = 0;
    state.income.forEach(function (i) { if (i.date.slice(0, 7) === month) s += i.amount; });
    monthTx(month).forEach(function (t) { if (t.type === 'income') s += t.amount; });
    return s;
  }
  function monthExpense(month) {
    var s = 0;
    monthTx(month).forEach(function (t) { if (t.type === 'expense') s += t.amount; });
    return s;
  }
  function spentByCat(month) {
    var out = {};
    monthTx(month).forEach(function (t) {
      if (t.type === 'expense') out[t.cat] = (out[t.cat] || 0) + t.amount;
    });
    return out;
  }
  function monthLabel(month) {
    var m = { '01': 'Jan', '02': 'Feb', '03': 'Mar', '04': 'Apr', '05': 'Mei', '06': 'Jun', '07': 'Jul', '08': 'Agu', '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Des' };
    return m[month.slice(5, 7)] + ' ' + month.slice(0, 4);
  }
  function fmtDate(d) {
    var p = d.split('-');
    return parseInt(p[2], 10) + ' ' + monthLabel(d.slice(0, 7)).split(' ')[0] + ' ' + p[0];
  }
  function uid(prefix) { return prefix + '-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }

  // ---------- charts (inline SVG, no libraries) ----------
  function donutSVG(parts, size) {
    var total = parts.reduce(function (a, p) { return a + p.value; }, 0) || 1;
    var r = 70, cx = 100, cy = 100, acc = 0, paths = '';
    parts.forEach(function (p) {
      var frac = p.value / total;
      var a0 = acc * Math.PI * 2 - Math.PI / 2, a1 = (acc + frac) * Math.PI * 2 - Math.PI / 2;
      acc += frac;
      var large = frac > 0.5 ? 1 : 0;
      var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      var x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      paths += '<path d="M ' + cx + ' ' + cy + ' L ' + x0.toFixed(1) + ' ' + y0.toFixed(1) +
        ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
        ' Z" fill="' + p.color + '"/>';
    });
    return '<svg viewBox="0 0 200 200" width="' + size + '" height="' + size + '" role="img" aria-label="Pengeluaran per kategori">' +
      paths + '<circle cx="100" cy="100" r="46" fill="#fff"/>' +
      '<text x="100" y="96" text-anchor="middle" class="donut-num">' + rpShort(total) + '</text>' +
      '<text x="100" y="116" text-anchor="middle" class="donut-lab">pengeluaran</text></svg>';
  }

  function barsSVG(rows, height) {
    // rows: [{label, income, expense}]
    var max = 1;
    rows.forEach(function (r) { max = Math.max(max, r.income, r.expense); });
    var W = 560, H = height || 220, padB = 28, padT = 14, bw = 26, gap = 34;
    var x0 = 30, chartW = W - x0 - 10, chartH = H - padT - padB;
    var slot = chartW / rows.length;
    var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="bars" role="img" aria-label="Pemasukan vs pengeluaran per bulan">';
    [0.25, 0.5, 0.75, 1].forEach(function (f) {
      var y = padT + chartH * (1 - f);
      out += '<line x1="' + x0 + '" y1="' + y + '" x2="' + (W - 10) + '" y2="' + y + '" class="grid"/>';
    });
    rows.forEach(function (r, i) {
      var cx = x0 + slot * i + slot / 2;
      var ih = (r.income / max) * chartH, eh = (r.expense / max) * chartH;
      out += '<rect x="' + (cx - bw - 3) + '" y="' + (padT + chartH - ih) + '" width="' + bw + '" height="' + ih + '" rx="4" fill="#2fae7d"/>';
      out += '<rect x="' + (cx + 3) + '" y="' + (padT + chartH - eh) + '" width="' + bw + '" height="' + eh + '" rx="4" fill="#e0645a"/>';
      out += '<text x="' + cx + '" y="' + (H - 8) + '" text-anchor="middle" class="bar-lab">' + esc(r.label) + '</text>';
    });
    return out + '</svg>';
  }

  // ---------- shared bits ----------
  function progressBar(used, total, color) {
    var p = pct(used, total);
    var cls = p > 100 ? ' over' : p > 85 ? ' warn' : '';
    return '<div class="bar' + cls + '"><span style="width:' + Math.min(100, p) + '%;background:' + color + '"></span></div>';
  }
  function monthSelect(current) {
    var months = ['2026-09', '2026-10', '2026-11'];
    var opts = months.map(function (m) {
      return '<option value="' + m + '"' + (m === current ? ' selected' : '') + '>' + monthLabel(m) + '</option>';
    }).join('');
    return '<label class="month-pick">Bulan <select id="monthSel">' + opts + '</select></label>';
  }

  // ---------- views ----------
  var app = document.getElementById('app');

  function viewDashboard() {
    var m = state.household.month;
    var inc = monthIncome(m), exp = monthExpense(m), left = inc - exp;
    var spent = spentByCat(m);
    var parts = state.categories.filter(function (c) { return spent[c.id] > 0; })
      .map(function (c) { return { label: c.name, value: spent[c.id], color: c.color }; })
      .sort(function (a, b) { return b.value - a.value; });
    var saveRate = inc > 0 ? Math.round(((spent.tabungan || 0) / inc) * 100) : 0;
    var billsDue = state.bills.filter(function (b) { return !b.paid; });
    var billsDueAmt = billsDue.reduce(function (a, b) { return a + b.amount; }, 0);
    var recent = monthTx(m).slice().sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 6);
    var topBudgets = state.categories.slice().sort(function (a, b) { return (spent[b.id] || 0) - (spent[a.id] || 0); }).slice(0, 4);

    app.innerHTML =
      '<section class="hero"><div><p class="eyebrow">Anggaran ' + monthLabel(m) + '</p>' +
      '<h1>Halo, ' + esc(state.household.name) + ' 👋</h1>' +
      '<p class="lede">Pemasukan ' + rp(inc) + ' bulan ini. Sudah terpakai ' + pct(exp, inc) + '%, ' +
      'sisa <strong>' + rp(left) + '</strong> untuk 3 hari ke depan.</p></div>' +
      '<div class="hero-card"><span>Saldo aman dipakai</span><strong>' + rp(left) + '</strong>' +
      '<small>Tabungan bulan ini ' + saveRate + '% dari pemasukan</small></div></section>' +

      '<section class="cards">' +
      '<div class="stat"><span>Pemasukan</span><strong class="green">' + rp(inc) + '</strong><small>3 sumber: gaji + freelance</small></div>' +
      '<div class="stat"><span>Pengeluaran</span><strong class="red">' + rp(exp) + '</strong><small>' + monthTx(m).filter(function (t) { return t.type === 'expense'; }).length + ' transaksi</small></div>' +
      '<div class="stat"><span>Sisa anggaran</span><strong>' + rp(left) + '</strong><small>' + pct(left, inc) + '% belum terpakai</small></div>' +
      '<div class="stat"><span>Tagihan belum lunas</span><strong>' + billsDue.length + ' tagihan · ' + rp(billsDueAmt) + '</strong><small>Jatuh tempo terdekat 28 Nov</small></div>' +
      '</section>' +

      '<section class="grid2">' +
      '<div class="panel"><div class="panel-head"><h2>Ke mana uang pergi?</h2><a href="#/laporan">Lihat laporan →</a></div>' +
      '<div class="donut-wrap">' + donutSVG(parts, 200) +
      '<ul class="legend">' + parts.map(function (p) {
        return '<li><i style="background:' + p.color + '"></i>' + esc(p.label) + ' <b>' + rpShort(p.value) + '</b> <span>' + pct(p.value, exp) + '%</span></li>';
      }).join('') + '</ul></div></div>' +

      '<div class="panel"><div class="panel-head"><h2>Anggaran hampir habis</h2><a href="#/anggaran">Semua anggaran →</a></div>' +
      topBudgets.map(function (c) {
        var s = spent[c.id] || 0;
        return '<div class="budget-row"><div class="budget-top"><span>' + c.icon + ' ' + esc(c.name) + '</span><b>' + rpShort(s) + ' / ' + rpShort(c.budget) + '</b></div>' +
          progressBar(s, c.budget, c.color) +
          '<small>' + (s > c.budget ? 'Lewat ' + rp(s - c.budget) : 'Sisa ' + rp(c.budget - s)) + '</small></div>';
      }).join('') + '</div></section>' +

      '<section class="grid2">' +
      '<div class="panel"><div class="panel-head"><h2>Tagihan berikutnya</h2><a href="#/tagihan">Semua tagihan →</a></div>' +
      billsDue.map(function (b) {
        return '<div class="bill-line"><div><b>' + esc(b.name) + '</b><small>Jatuh tempo ' + b.dueDay + ' Nov · ' + esc(b.note) + '</small></div><strong>' + rp(b.amount) + '</strong></div>';
      }).join('') +
      (billsDue.length === 0 ? '<p class="empty">Semua tagihan bulan ini sudah lunas. 🎉</p>' : '') + '</div>' +

      '<div class="panel"><div class="panel-head"><h2>Tujuan menabung</h2><a href="#/tujuan">Semua tujuan →</a></div>' +
      state.goals.slice(0, 3).map(function (g) {
        return '<div class="budget-row"><div class="budget-top"><span>' + esc(g.name) + '</span><b>' + pct(g.saved, g.target) + '%</b></div>' +
          progressBar(g.saved, g.target, g.color) +
          '<small>' + rp(g.saved) + ' dari ' + rp(g.target) + ' · target ' + fmtDate(g.deadline) + '</small></div>';
      }).join('') + '</div></section>' +

      '<section class="panel"><div class="panel-head"><h2>Transaksi terakhir</h2><a href="#/transaksi">Semua transaksi →</a></div>' +
      '<table class="tx"><tbody>' + recent.map(txRow).join('') + '</tbody></table></section>';
  }

  function txRow(t) {
    var c = catById(t.cat);
    var sign = t.type === 'income' ? '+' : '−';
    return '<tr><td class="tx-date">' + fmtDate(t.date) + '</td>' +
      '<td><span class="cat-chip" style="background:' + c.color + '1a;color:' + c.color + '">' + c.icon + ' ' + esc(c.name) + '</span></td>' +
      '<td>' + esc(t.desc) + '</td>' +
      '<td class="num ' + (t.type === 'income' ? 'green' : 'red') + '">' + sign + ' ' + rp(t.amount) + '</td></tr>';
  }

  function viewTransactions() {
    var m = state.household.month;
    var q = (viewTransactions.q || '').toLowerCase();
    var fcat = viewTransactions.fcat || 'all';
    var list = monthTx(m).slice().sort(function (a, b) { return b.date.localeCompare(a.date) || b.id.localeCompare(a.id); });
    if (fcat !== 'all') list = list.filter(function (t) { return t.cat === fcat; });
    if (q) list = list.filter(function (t) { return t.desc.toLowerCase().indexOf(q) > -1; });
    var totalExp = list.filter(function (t) { return t.type === 'expense'; }).reduce(function (a, t) { return a + t.amount; }, 0);
    var totalInc = monthIncome(m); // gaji + freelance, incl. income not listed as a transaction row

    app.innerHTML =
      '<section class="page-head"><div><h1>Transaksi</h1><p>Semua pemasukan dan pengeluaran ' + esc(state.household.name) + ' — ' + monthLabel(m) + '.</p></div>' + monthSelect(m) + '</section>' +
      '<section class="cards small">' +
      '<div class="stat"><span>Total masuk</span><strong class="green">' + rp(totalInc) + '</strong><small>Gaji + freelance</small></div>' +
      '<div class="stat"><span>Total keluar</span><strong class="red">' + rp(totalExp) + '</strong></div>' +
      '<div class="stat"><span>Jumlah transaksi</span><strong>' + list.length + '</strong></div></section>' +

      '<section class="panel"><div class="panel-head"><h2>Tambah transaksi</h2></div>' +
      '<form id="txForm" class="form-grid">' +
      '<label>Tanggal<input type="date" id="f-date" value="2026-11-27" required></label>' +
      '<label>Keterangan<input type="text" id="f-desc" placeholder="cth: Belanja mingguan" required maxlength="80"></label>' +
      '<label>Kategori<select id="f-cat">' + state.categories.map(function (c) { return '<option value="' + c.id + '">' + c.icon + ' ' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>Jumlah (Rp)<input type="number" id="f-amount" min="1000" step="500" placeholder="150000" required></label>' +
      '<label>Jenis<select id="f-type"><option value="expense">Pengeluaran</option><option value="income">Pemasukan</option></select></label>' +
      '<button class="btn primary" type="submit">+ Simpan transaksi</button></form>' +
      '<p class="form-note" id="txMsg" role="status"></p></section>' +

      '<section class="panel"><div class="panel-head"><h2>Daftar transaksi</h2>' +
      '<div class="filters"><input type="search" id="f-search" placeholder="Cari keterangan…" value="' + esc(viewTransactions.q || '') + '">' +
      '<select id="f-filter"><option value="all">Semua kategori</option>' +
      state.categories.map(function (c) { return '<option value="' + c.id + '"' + (fcat === c.id ? ' selected' : '') + '>' + c.icon + ' ' + esc(c.name) + '</option>'; }).join('') +
      '</select></div></div>' +
      (list.length ? '<table class="tx full"><thead><tr><th>Tanggal</th><th>Kategori</th><th>Keterangan</th><th class="num">Jumlah</th><th></th></tr></thead><tbody>' +
        list.map(function (t) {
          return txRow(t).replace('</tr>', '<td><button class="btn tiny danger" data-del="' + t.id + '">Hapus</button></td></tr>');
        }).join('') + '</tbody></table>'
        : '<p class="empty">Tidak ada transaksi yang cocok. Ubah pencarian atau kategorinya.</p>') +
      '</section>';

    document.getElementById('monthSel').addEventListener('change', function (e) { state.household.month = e.target.value; save(); route(); });
    document.getElementById('f-search').addEventListener('change', function (e) { viewTransactions.q = e.target.value; route(); });
    document.getElementById('f-filter').addEventListener('change', function (e) { viewTransactions.fcat = e.target.value; route(); });
    document.getElementById('txForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var amount = parseInt(document.getElementById('f-amount').value, 10);
      if (!amount || amount <= 0) { document.getElementById('txMsg').textContent = 'Jumlah harus lebih dari Rp0.'; return; }
      state.transactions.push({
        id: uid('t'), date: document.getElementById('f-date').value,
        desc: document.getElementById('f-desc').value.trim(),
        cat: document.getElementById('f-cat').value, amount: amount,
        type: document.getElementById('f-type').value,
      });
      save();
      document.getElementById('txMsg').textContent = '✓ Transaksi tersimpan — total bulan ini diperbarui.';
      e.target.reset();
      document.getElementById('f-date').value = '2026-11-27';
      route();
    });
    app.querySelectorAll('[data-del]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.transactions = state.transactions.filter(function (t) { return t.id !== btn.getAttribute('data-del'); });
        save(); route();
      });
    });

    // (search applies on Enter/blur via the change event above)
  }

  function viewBudgets() {
    var m = state.household.month;
    var spent = spentByCat(m);
    var totalBudget = state.categories.reduce(function (a, c) { return a + c.budget; }, 0);
    var totalSpent = Object.keys(spent).reduce(function (a, k) { return a + spent[k]; }, 0);
    var over = state.categories.filter(function (c) { return (spent[c.id] || 0) > c.budget; }).length;

    app.innerHTML =
      '<section class="page-head"><div><h1>Anggaran Bulanan</h1><p>Amplop untuk tiap kebutuhan ' + monthLabel(m) + '. Ubah nominalnya kapan saja — grafik ikut berubah.</p></div>' + monthSelect(m) + '</section>' +
      '<section class="cards small">' +
      '<div class="stat"><span>Total anggaran</span><strong>' + rp(totalBudget) + '</strong></div>' +
      '<div class="stat"><span>Sudah terpakai</span><strong class="red">' + rp(totalSpent) + '</strong><small>' + pct(totalSpent, totalBudget) + '% dari total</small></div>' +
      '<div class="stat"><span>Amplop lewat batas</span><strong>' + over + ' dari ' + state.categories.length + '</strong></div></section>' +
      '<section class="budget-grid">' +
      state.categories.map(function (c) {
        var s = spent[c.id] || 0, p = pct(s, c.budget);
        var status = s > c.budget ? '<span class="tag over">Lewat ' + rp(s - c.budget) + '</span>'
          : p > 85 ? '<span class="tag warn">Hampir habis</span>' : '<span class="tag ok">Aman</span>';
        return '<article class="panel budget-card"><div class="budget-card-head"><span class="big-icon" style="background:' + c.color + '1a">' + c.icon + '</span>' +
          '<div><h2>' + esc(c.name) + '</h2><small>' + rpShort(s) + ' dari ' + rpShort(c.budget) + '</small></div>' + status + '</div>' +
          progressBar(s, c.budget, c.color) +
          '<div class="budget-edit"><label>Anggaran Rp <input type="number" min="0" step="50000" value="' + c.budget + '" data-budget="' + c.id + '"></label>' +
          '<button class="btn tiny" data-save-budget="' + c.id + '">Simpan</button></div>' +
          '<small class="muted">' + (s > c.budget ? 'Kurangi pengeluaran atau pindahkan dana dari amplop lain.' : 'Sisa ' + rp(c.budget - s) + ' untuk bulan ini.') + '</small></article>';
      }).join('') + '</section>';

    document.getElementById('monthSel').addEventListener('change', function (e) { state.household.month = e.target.value; save(); route(); });
    app.querySelectorAll('[data-save-budget]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-save-budget');
        var input = app.querySelector('input[data-budget="' + id + '"]');
        var v = parseInt(input.value, 10);
        if (isNaN(v) || v < 0) return;
        state.categories.forEach(function (c) { if (c.id === id) c.budget = v; });
        save(); route();
      });
    });
  }

  function viewBills() {
    var m = state.household.month;
    var unpaid = state.bills.filter(function (b) { return !b.paid; });
    var paid = state.bills.filter(function (b) { return b.paid; });
    var total = state.bills.reduce(function (a, b) { return a + b.amount; }, 0);
    var unpaidAmt = unpaid.reduce(function (a, b) { return a + b.amount; }, 0);
    var today = 27; // 27 Nov 2026 — the "today" this household's data is set on
    function billCard(b) {
      var dueIn = b.dueDay - today;
      var when = b.paid ? 'Lunas ' + fmtDate(b.paidDate || ('2026-11-' + String(b.dueDay).padStart(2, '0')))
        : dueIn < 0 ? 'Terlambat ' + Math.abs(dueIn) + ' hari'
        : dueIn === 0 ? 'Jatuh tempo hari ini'
        : 'Jatuh tempo dalam ' + dueIn + ' hari';
      var cls = b.paid ? 'ok' : dueIn <= 2 ? 'over' : 'warn';
      return '<article class="panel bill-card"><div><h2>' + esc(b.name) + '</h2>' +
        '<small>' + esc(b.note) + ' · jatuh tempo tiap tanggal ' + b.dueDay + '</small></div>' +
        '<div class="bill-right"><strong>' + rp(b.amount) + '</strong><span class="tag ' + cls + '">' + when + '</span>' +
        (b.paid
          ? '<button class="btn tiny" data-unpay="' + b.id + '">Batalkan lunas</button>'
          : '<button class="btn tiny primary" data-pay="' + b.id + '">Tandai lunas</button>') +
        '</div></article>';
    }

    app.innerHTML =
      '<section class="page-head"><div><h1>Tagihan Rutin</h1><p>Semua tagihan ' + monthLabel(m) + ' dalam satu tempat — tidak ada lagi yang terlewat.</p></div></section>' +
      '<section class="cards small">' +
      '<div class="stat"><span>Total tagihan bulan ini</span><strong>' + rp(total) + '</strong><small>' + state.bills.length + ' tagihan</small></div>' +
      '<div class="stat"><span>Belum dibayar</span><strong class="red">' + rp(unpaidAmt) + '</strong><small>' + unpaid.length + ' tagihan</small></div>' +
      '<div class="stat"><span>Sudah dibayar</span><strong class="green">' + rp(total - unpaidAmt) + '</strong><small>' + paid.length + ' tagihan</small></div></section>' +
      '<section><h2 class="section-title">Perlu dibayar</h2>' +
      (unpaid.length ? unpaid.map(billCard).join('') : '<p class="empty">Semua tagihan sudah lunas. 🎉</p>') + '</section>' +
      '<section><h2 class="section-title">Sudah lunas</h2>' +
      (paid.length ? paid.map(billCard).join('') : '<p class="empty">Belum ada tagihan yang lunas bulan ini.</p>') + '</section>';

    app.querySelectorAll('[data-pay]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.bills.forEach(function (b) {
          if (b.id === btn.getAttribute('data-pay')) { b.paid = true; b.paidDate = '2026-11-27'; }
        });
        save(); route();
      });
    });
    app.querySelectorAll('[data-unpay]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.bills.forEach(function (b) {
          if (b.id === btn.getAttribute('data-unpay')) { b.paid = false; b.paidDate = null; }
        });
        save(); route();
      });
    });
  }

  function viewGoals() {
    var totalSaved = state.goals.reduce(function (a, g) { return a + g.saved; }, 0);
    var totalTarget = state.goals.reduce(function (a, g) { return a + g.target; }, 0);

    app.innerHTML =
      '<section class="page-head"><div><h1>Tujuan Menabung</h1><p>Setiap rupiah punya tujuan. Tambah dana kapan saja dan lihat progresnya bergerak.</p></div></section>' +
      '<section class="cards small">' +
      '<div class="stat"><span>Total terkumpul</span><strong class="green">' + rp(totalSaved) + '</strong><small>' + pct(totalSaved, totalTarget) + '% dari semua target</small></div>' +
      '<div class="stat"><span>Total target</span><strong>' + rp(totalTarget) + '</strong></div>' +
      '<div class="stat"><span>Jumlah tujuan</span><strong>' + state.goals.length + '</strong></div></section>' +
      '<section class="goal-grid">' +
      state.goals.map(function (g) {
        var p = pct(g.saved, g.target);
        var left = g.target - g.saved;
        var monthly = left > 0 ? Math.ceil(left / Math.max(1, monthsLeft(g.deadline))) : 0;
        return '<article class="panel goal-card"><div class="goal-head"><h2>' + esc(g.name) + '</h2><span class="tag" style="background:' + g.color + '1a;color:' + g.color + '">' + p + '%</span></div>' +
          '<p class="muted">' + esc(g.note) + ' · target ' + fmtDate(g.deadline) + '</p>' +
          progressBar(g.saved, g.target, g.color) +
          '<p><strong>' + rp(g.saved) + '</strong> dari ' + rp(g.target) + ' · kurang ' + rp(left) + '</p>' +
          '<p class="muted">Sisihkan ' + rp(monthly) + '/bulan untuk sampai tepat waktu.</p>' +
          '<div class="goal-add"><label>Tambah dana Rp <input type="number" min="1000" step="10000" placeholder="100000" data-add="' + g.id + '"></label>' +
          '<button class="btn tiny primary" data-add-btn="' + g.id + '">+ Tambah</button></div></article>';
      }).join('') + '</section>' +
      '<section class="panel"><div class="panel-head"><h2>Buat tujuan baru</h2></div>' +
      '<form id="goalForm" class="form-grid">' +
      '<label>Nama tujuan<input type="text" id="g-name" placeholder="cth: Umroh Orang Tua" required maxlength="60"></label>' +
      '<label>Target (Rp)<input type="number" id="g-target" min="100000" step="100000" placeholder="10000000" required></label>' +
      '<label>Sudah terkumpul (Rp)<input type="number" id="g-saved" min="0" step="10000" value="0"></label>' +
      '<label>Target tanggal<input type="date" id="g-date" value="2027-12-31" required></label>' +
      '<button class="btn primary" type="submit">+ Buat tujuan</button></form>' +
      '<p class="form-note" id="goalMsg" role="status"></p></section>';

    function monthsLeft(deadline) {
      var d = new Date(deadline + 'T00:00:00');
      var now = new Date('2026-11-27T00:00:00');
      return Math.max(1, Math.round((d - now) / (1000 * 60 * 60 * 24 * 30)));
    }
    app.querySelectorAll('[data-add-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-add-btn');
        var input = app.querySelector('input[data-add="' + id + '"]');
        var v = parseInt(input.value, 10);
        if (!v || v <= 0) return;
        state.goals.forEach(function (g) { if (g.id === id) g.saved += v; });
        save(); route();
      });
    });
    document.getElementById('goalForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var target = parseInt(document.getElementById('g-target').value, 10);
      var saved = parseInt(document.getElementById('g-saved').value, 10) || 0;
      state.goals.push({
        id: uid('g'), name: document.getElementById('g-name').value.trim(),
        target: target, saved: saved,
        deadline: document.getElementById('g-date').value,
        color: '#0ea5b7', note: 'Tujuan baru keluarga',
      });
      save();
      document.getElementById('goalMsg').textContent = '✓ Tujuan baru dibuat.';
      route();
    });
  }

  function viewReports() {
    var m = state.household.month;
    var inc = monthIncome(m), exp = monthExpense(m);
    var spent = spentByCat(m);
    var rows = state.months.map(function (mo) {
      return {
        label: mo.label,
        income: mo.month === m ? inc : mo.income,
        expense: mo.month === m ? exp : (mo.expense || monthExpense(mo.month)),
      };
    });
    var needs = ['belanja', 'transport', 'tagihan', 'kesehatan', 'pendidikan'].reduce(function (a, id) { return a + (spent[id] || 0); }, 0);
    var wants = ['makan', 'hiburan', 'lainnya'].reduce(function (a, id) { return a + (spent[id] || 0); }, 0);
    var savings = (spent.tabungan || 0);
    function ruleRow(label, actual, idealPct, color) {
      var ideal = Math.round(inc * idealPct / 100);
      var p = pct(actual, inc);
      return '<div class="rule-row"><div><b>' + label + '</b><small>Anjuran ' + idealPct + '% · ' + rp(ideal) + '</small></div>' +
        '<div class="rule-bar">' + progressBar(actual, inc, color) + '<span>' + p + '% · ' + rp(actual) + '</span></div></div>';
    }

    app.innerHTML =
      '<section class="page-head"><div><h1>Laporan ' + monthLabel(m) + '</h1><p>Tren tiga bulan terakhir dan aturan 50/30/20 untuk ' + esc(state.household.name) + '.</p></div>' + monthSelect(m) + '</section>' +
      '<section class="panel"><div class="panel-head"><h2>Pemasukan vs pengeluaran</h2>' +
      '<span class="legend-inline"><i class="sw green"></i> Pemasukan <i class="sw red"></i> Pengeluaran</span></div>' +
      barsSVG(rows) +
      '<div class="report-nums">' + rows.map(function (r) {
        return '<div><b>' + esc(r.label) + '</b><span class="green">' + rp(r.income) + '</span><span class="red">' + rp(r.expense) + '</span><small>Sisa ' + rp(r.income - r.expense) + '</small></div>';
      }).join('') + '</div></section>' +
      '<section class="grid2">' +
      '<div class="panel"><div class="panel-head"><h2>Aturan 50 / 30 / 20</h2></div>' +
      '<p class="muted">Dari pemasukan ' + rp(inc) + ' bulan ini — bandingkan kebiasaan keluarga dengan patokan klasik.</p>' +
      ruleRow('Kebutuhan (50%)', needs, 50, '#2f6fed') +
      ruleRow('Keinginan (30%)', wants, 30, '#e0645a') +
      ruleRow('Tabungan (20%)', savings, 20, '#2fae7d') +
      '<p class="callout">' + (savings >= inc * 0.2
        ? '✓ Tabungan sudah di atas 20% — keluarga ini menabung lebih cepat dari anjuran.'
        : 'Tabungan ' + pct(savings, inc) + '% — masih di bawah anjuran 20%. Coba sisihkan ' + rp(Math.round(inc * 0.2) - savings) + ' lagi bulan ini.') + '</p></div>' +
      '<div class="panel"><div class="panel-head"><h2>Rincian per kategori</h2></div>' +
      '<table class="tx"><tbody>' +
      state.categories.map(function (c) {
        var s = spent[c.id] || 0;
        return '<tr><td><span class="cat-chip" style="background:' + c.color + '1a;color:' + c.color + '">' + c.icon + ' ' + esc(c.name) + '</span></td>' +
          '<td class="num">' + rp(s) + '</td><td class="num muted">' + pct(s, exp) + '%</td></tr>';
      }).join('') +
      '<tr class="total-row"><td><b>Total pengeluaran</b></td><td class="num"><b>' + rp(exp) + '</b></td><td class="num"><b>100%</b></td></tr>' +
      '</tbody></table></div></section>';

    document.getElementById('monthSel').addEventListener('change', function (e) { state.household.month = e.target.value; save(); route(); });
  }

  function viewCalculator() {
    var inc = monthIncome(state.household.month);
    app.innerHTML =
      '<section class="page-head"><div><h1>Kalkulator Anggaran 50/30/20</h1><p>Masukkan pemasukan bulanan keluarga — lihat pembagian idealnya, lalu geser persentasenya sesuai kebutuhanmu.</p></div></section>' +
      '<section class="panel calc"><div class="form-grid">' +
      '<label>Pemasukan bulanan (Rp)<input type="number" id="c-income" min="0" step="100000" value="' + inc + '"></label>' +
      '<label>Kebutuhan %<input type="range" id="c-needs" min="30" max="70" value="50"><output id="o-needs">50%</output></label>' +
      '<label>Keinginan %<input type="range" id="c-wants" min="10" max="50" value="30"><output id="o-wants">30%</output></label>' +
      '<label>Tabungan %<input type="range" id="c-save" min="5" max="40" value="20"><output id="o-save">20%</output></label>' +
      '</div>' +
      '<div class="calc-results" id="calcResults"></div>' +
      '<p class="muted">Geser salah satu slider — dua lainnya menyesuaikan agar totalnya tetap 100%.</p></section>' +
      '<section class="panel"><div class="panel-head"><h2>Contoh: keluarga berpenghasilan ' + rp(inc) + '</h2></div>' +
      '<div class="cards small">' +
      '<div class="stat"><span>Kebutuhan 50%</span><strong>' + rp(inc * 0.5) + '</strong><small>Belanja, tagihan, transport, sekolah</small></div>' +
      '<div class="stat"><span>Keinginan 30%</span><strong>' + rp(inc * 0.3) + '</strong><small>Makan di luar, hiburan, langganan</small></div>' +
      '<div class="stat"><span>Tabungan 20%</span><strong>' + rp(inc * 0.2) + '</strong><small>Dana darurat & tujuan keluarga</small></div></section>' +
      '<p class="callout">Dengan menabung ' + rp(inc * 0.2) + ' setiap bulan, dana darurat ' + rp(30000000) + ' tercapai dalam ' + Math.ceil(30000000 / (inc * 0.2)) + ' bulan.</p></section>';

    var sliders = ['needs', 'wants', 'save'];
    function read() {
      return {
        income: parseInt(document.getElementById('c-income').value, 10) || 0,
        needs: parseInt(document.getElementById('c-needs').value, 10),
        wants: parseInt(document.getElementById('c-wants').value, 10),
        save: parseInt(document.getElementById('c-save').value, 10),
      };
    }
    function renderCalc() {
      var v = read();
      document.getElementById('o-needs').textContent = v.needs + '%';
      document.getElementById('o-wants').textContent = v.wants + '%';
      document.getElementById('o-save').textContent = v.save + '%';
      var total = v.needs + v.wants + v.save;
      document.getElementById('calcResults').innerHTML =
        '<div class="calc-row"><span>🛒 Kebutuhan (' + v.needs + '%)</span><strong>' + rp(v.income * v.needs / 100) + '</strong></div>' +
        '<div class="calc-row"><span>🎬 Keinginan (' + v.wants + '%)</span><strong>' + rp(v.income * v.wants / 100) + '</strong></div>' +
        '<div class="calc-row"><span>💰 Tabungan (' + v.save + '%)</span><strong>' + rp(v.income * v.save / 100) + '</strong></div>' +
        '<div class="calc-row total"><span>Total dialokasikan</span><strong>' + total + '% · ' + rp(v.income * total / 100) + '</strong></div>' +
        (total !== 100 ? '<p class="warn-text">Total ' + total + '% — bukan 100%. Sesuaikan slider sampai pas 100%.</p>' : '<p class="ok-text">✓ Total tepat 100% — anggaran seimbang.</p>');
    }
    // Keep the three sliders summing to 100: moving one takes the difference from the largest other.
    sliders.forEach(function (key) {
      document.getElementById('c-' + key).addEventListener('input', function () {
        var v = read();
        var sum = v.needs + v.wants + v.save;
        if (sum !== 100) {
          var others = sliders.filter(function (k) { return k !== key; });
          var big = v[others[0]] >= v[others[1]] ? others[0] : others[1];
          var adj = v[big] - (sum - 100);
          if (adj >= 5) { document.getElementById('c-' + big).value = adj; }
          else { document.getElementById('c-' + key).value = 100 - v[others[0]] - v[others[1]]; }
        }
        renderCalc();
      });
    });
    document.getElementById('c-income').addEventListener('input', renderCalc);
    renderCalc();
  }

  function viewAbout() {
    app.innerHTML =
      '<section class="page-head"><div><h1>Tentang DompetKeluarga</h1><p>Perencana anggaran rumah tangga yang berjalan sepenuhnya di browser — tanpa akun, tanpa server, tanpa biaya.</p></div></section>' +
      '<section class="panel about"><h2>Kenapa dibuat?</h2>' +
      '<p>Keluarga Wijaya — Budi, Sari, dan Dimas — ingin tahu ke mana perginya Rp23,5 juta setiap bulan. DompetKeluarga menjawabnya dengan satu halaman: pemasukan, pengeluaran, tagihan, dan tujuan menabung, semuanya dengan angka nyata yang bisa diubah.</p>' +
      '<h2>Yang bisa dilakukan di sini</h2><ul class="checklist">' +
      '<li><b>Dasbor</b> — ringkasan bulan, grafik pengeluaran, tagihan yang jatuh tempo.</li>' +
      '<li><b>Transaksi</b> — tambah, cari, saring, dan hapus pemasukan/pengeluaran.</li>' +
      '<li><b>Anggaran</b> — amplop per kategori dengan batas yang bisa diubah.</li>' +
      '<li><b>Tagihan</b> — daftar tagihan rutin, tandai lunas dengan satu klik.</li>' +
      '<li><b>Tujuan</b> — tabungan berjangka dengan hitungan iuran bulanan.</li>' +
      '<li><b>Laporan</b> — tren 3 bulan dan uji aturan 50/30/20.</li>' +
      '<li><b>Kalkulator</b> — bagi pemasukanmu sendiri dengan slider interaktif.</li></ul>' +
      '<h2>Privasi</h2><p>Semua data tersimpan di browsermu sendiri (localStorage). Tidak ada data yang dikirim ke mana pun — situs ini bahkan tidak melakukan satu pun permintaan jaringan.</p>' +
      '<h2>Anggota keluarga</h2><div class="members">' +
      state.household.members.map(function (m) {
        return '<div class="member"><span class="avatar" style="background:' + m.color + '">' + esc(m.name.charAt(0)) + '</span><b>' + esc(m.name) + '</b><small>' + esc(m.role) + '</small></div>';
      }).join('') + '</div>' +
      '<p><button class="btn danger" id="resetBtn">Reset semua data ke contoh awal</button> <span class="muted">Menghapus semua perubahanmu dan mengembalikan data contoh Keluarga Wijaya.</span></p></section>';

    document.getElementById('resetBtn').addEventListener('click', function () {
      localStorage.removeItem(KEY);
      state = JSON.parse(JSON.stringify(window.DK_SEED));
      route();
    });
  }

  // ---------- router ----------
  var routes = {
    '': viewDashboard, '/': viewDashboard,
    '/transaksi': viewTransactions,
    '/anggaran': viewBudgets,
    '/tagihan': viewBills,
    '/tujuan': viewGoals,
    '/laporan': viewReports,
    '/kalkulator': viewCalculator,
    '/tentang': viewAbout,
  };
  function route() {
    var hash = location.hash.replace(/^#/, '') || '/';
    var fn = routes[hash] || viewDashboard;
    document.querySelectorAll('nav a').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('href') === '#' + hash);
    });
    fn();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();
})();
