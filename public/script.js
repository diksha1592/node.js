(() => {
  'use strict';

  const STORAGE_KEY = 'rollcall_pulse_v1';
  const STATUSES = ['present', 'late', 'excused', 'absent'];
  const STATUS_LABELS = {
    present: 'Present',
    late: 'Late',
    excused: 'Excused',
    absent: 'Absent',
    unmarked: 'Pending',
  };

  const AVATAR_GRADIENTS = [
    'linear-gradient(135deg, #14b8a6, #0ea5e9)',
    'linear-gradient(135deg, #6366f1, #ec4899)',
    'linear-gradient(135deg, #f59e0b, #ef4444)',
    'linear-gradient(135deg, #10b981, #3b82f6)',
    'linear-gradient(135deg, #8b5cf6, #06b6d4)',
    'linear-gradient(135deg, #f97316, #eab308)',
  ];

  // --- Utilities ---
  function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDays(isoDate, delta) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d + delta);
    return toISODate(dt);
  }

  function formatReadableDate(isoDate) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid(prefix) {
    return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
  }

  // --- Audio Feedback ---
  let audioCtx = null;
  function playCue(type) {
    if (!state.settings.sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const freqMap = {
        present: 620,
        late: 470,
        excused: 530,
        absent: 310,
        complete: 780,
      };
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqMap[type] || 500, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.045, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.11);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.12);
    } catch {
      // Ignore audio errors when blocked by autoplay policies
    }
  }

  // --- Seed Data ---
  function createSeedState() {
    const today = toISODate(new Date());

    const csStudents = [
      { id: 'st_1', name: 'Aarav Mehta', roll: 'CS-101', seat: 'A1', email: 'aarav.m@campus.edu', colorIdx: 0, note: 'Strong lab participation.' },
      { id: 'st_2', name: 'Maya Lin', roll: 'CS-102', seat: 'A2', email: 'maya.l@campus.edu', colorIdx: 1, note: '' },
      { id: 'st_3', name: 'Noah Vance', roll: 'CS-103', seat: 'A3', email: 'noah.v@campus.edu', colorIdx: 2, note: 'Morning commute delays reported.' },
      { id: 'st_4', name: 'Sofia Alvarez', roll: 'CS-104', seat: 'A4', email: 'sofia.a@campus.edu', colorIdx: 3, note: '' },
      { id: 'st_5', name: 'Ethan Brooks', roll: 'CS-105', seat: 'B1', email: 'ethan.b@campus.edu', colorIdx: 4, note: 'Check in on missed lab sessions.' },
      { id: 'st_6', name: 'Priya Nair', roll: 'CS-106', seat: 'B2', email: 'priya.n@campus.edu', colorIdx: 5, note: 'Peer mentor for Section B.' },
      { id: 'st_7', name: 'Lucas Weber', roll: 'CS-107', seat: 'B3', email: 'lucas.w@campus.edu', colorIdx: 0, note: '' },
      { id: 'st_8', name: 'Zara Khan', roll: 'CS-108', seat: 'B4', email: 'zara.k@campus.edu', colorIdx: 1, note: '' },
      { id: 'st_9', name: 'Daniel Cho', roll: 'CS-109', seat: 'C1', email: 'daniel.c@campus.edu', colorIdx: 2, note: 'Medical excuse submitted last week.' },
      { id: 'st_10', name: 'Hannah Cole', roll: 'CS-110', seat: 'C2', email: 'hannah.c@campus.edu', colorIdx: 3, note: '' },
      { id: 'st_11', name: 'Mateo Silva', roll: 'CS-111', seat: 'C3', email: 'mateo.s@campus.edu', colorIdx: 4, note: 'Needs attendance check-in.' },
      { id: 'st_12', name: 'Chloe Bennett', roll: 'CS-112', seat: 'C4', email: 'chloe.b@campus.edu', colorIdx: 5, note: '' },
    ];

    const aiStudents = [
      { id: 'st_a1', name: 'Rohan Iyer', roll: 'AI-201', seat: 'A1', email: 'rohan.i@campus.edu', colorIdx: 3, note: '' },
      { id: 'st_a2', name: 'Elena Rostova', roll: 'AI-202', seat: 'A2', email: 'elena.r@campus.edu', colorIdx: 1, note: '' },
      { id: 'st_a3', name: 'Caleb Foster', roll: 'AI-203', seat: 'A3', email: 'caleb.f@campus.edu', colorIdx: 2, note: '' },
      { id: 'st_a4', name: 'Nadia Okafor', roll: 'AI-204', seat: 'B1', email: 'nadia.o@campus.edu', colorIdx: 0, note: '' },
      { id: 'st_a5', name: 'Liam Murphy', roll: 'AI-205', seat: 'B2', email: 'liam.m@campus.edu', colorIdx: 4, note: '' },
      { id: 'st_a6', name: 'Yuki Tanaka', roll: 'AI-206', seat: 'B3', email: 'yuki.t@campus.edu', colorIdx: 5, note: '' },
    ];

    const records = {
      cs301: {},
      ai204: {},
    };

    const csPatterns = {
      st_1: ['present', 'present', 'present', 'present', 'present', 'present', 'present', 'present', 'present'],
      st_2: ['present', 'present', 'late', 'present', 'present', 'present', 'present', 'present', 'present'],
      st_3: ['present', 'late', 'absent', 'present', 'late', 'present', 'absent', 'late', 'present'],
      st_4: ['present', 'present', 'present', 'excused', 'present', 'present', 'present', 'present', 'present'],
      st_5: ['absent', 'present', 'absent', 'absent', 'late', 'absent', 'present', 'absent', 'absent'],
      st_6: ['present', 'present', 'present', 'present', 'present', 'present', 'present', 'present', 'present'],
      st_7: ['present', 'present', 'late', 'present', 'present', 'excused', 'present', 'present', 'present'],
      st_8: ['present', 'present', 'present', 'present', 'late', 'present', 'present', 'present', 'present'],
      st_9: ['excused', 'excused', 'present', 'present', 'present', 'present', 'late', 'present', 'present'],
      st_10: ['present', 'present', 'present', 'present', 'present', 'present', 'present', 'late', 'present'],
      st_11: ['absent', 'late', 'absent', 'present', 'absent', 'absent', 'late', 'absent', 'present'],
      st_12: ['present', 'present', 'present', 'present', 'present', 'present', 'present', 'present', 'present'],
    };

    for (let offset = 9; offset >= 1; offset--) {
      const dateStr = addDays(today, -offset);
      const idx = 9 - offset;
      records.cs301[dateStr] = {};
      csStudents.forEach((st) => {
        records.cs301[dateStr][st.id] = csPatterns[st.id][idx];
      });
    }

    records.cs301[today] = {
      st_1: 'present',
      st_2: 'present',
      st_3: 'late',
      st_4: 'present',
    };

    for (let offset = 5; offset >= 1; offset--) {
      const dateStr = addDays(today, -offset);
      records.ai204[dateStr] = {};
      aiStudents.forEach((st, idx) => {
        records.ai204[dateStr][st.id] = (idx + offset) % 6 === 0 ? 'absent' : 'present';
      });
    }

    return {
      activeCourseId: 'cs301',
      activeDate: today,
      courses: [
        {
          id: 'cs301',
          code: 'CS-301',
          title: 'Data Structures & Algorithms',
          room: 'Room 402B',
          threshold: 75,
          students: csStudents,
        },
        {
          id: 'ai204',
          code: 'AI-204',
          title: 'Applied Neural Systems',
          room: 'Lab 210',
          threshold: 75,
          students: aiStudents,
        },
      ],
      records,
      settings: {
        theme: 'dark',
        sound: true,
      },
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createSeedState();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.courses) || !parsed.courses.length) {
        return createSeedState();
      }
      return parsed;
    } catch {
      return createSeedState();
    }
  }

  let state = loadState();
  let activeMode = 'roster';
  let activeFilter = 'all';
  let searchQuery = '';
  let seatBrush = 'cycle';
  let speedIndex = 0;
  let speedPendingOnly = false;
  let openDossierId = null;
  const undoStack = [];

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function pushUndo() {
    undoStack.push(JSON.stringify(state.records));
    if (undoStack.length > 30) undoStack.shift();
    document.getElementById('undo-btn').disabled = undoStack.length === 0;
  }

  function performUndo() {
    if (!undoStack.length) return;
    state.records = JSON.parse(undoStack.pop());
    document.getElementById('undo-btn').disabled = undoStack.length === 0;
    saveState();
    renderAll();
    showToast('Last attendance change undone');
  }

  // --- Helpers ---
  function getCourse() {
    return state.courses.find((c) => c.id === state.activeCourseId) || state.courses[0];
  }

  function getDayMap(courseId = state.activeCourseId, date = state.activeDate) {
    if (!state.records[courseId]) state.records[courseId] = {};
    if (!state.records[courseId][date]) state.records[courseId][date] = {};
    return state.records[courseId][date];
  }

  function getStudentStatus(studentId, date = state.activeDate, courseId = state.activeCourseId) {
    return state.records[courseId]?.[date]?.[studentId] || 'unmarked';
  }

  function setStudentStatus(studentId, status, { recordUndo = true, silent = false } = {}) {
    if (recordUndo) pushUndo();
    const dayMap = getDayMap();
    if (status === 'unmarked') {
      delete dayMap[studentId];
    } else {
      dayMap[studentId] = status;
    }
    saveState();
    if (!silent) playCue(status);
    renderAll();
  }

  function computeStudentStats(studentId, course = getCourse()) {
    const courseRecords = state.records[course.id] || {};
    const dates = Object.keys(courseRecords).sort();
    let present = 0;
    let late = 0;
    let excused = 0;
    let absent = 0;

    dates.forEach((d) => {
      const s = courseRecords[d]?.[studentId];
      if (s === 'present') present++;
      else if (s === 'late') late++;
      else if (s === 'excused') excused++;
      else if (s === 'absent') absent++;
    });

    const total = present + late + excused + absent;
    const attended = present + late + excused;
    const rate = total > 0 ? Math.round((attended / total) * 100) : 100;

    let streak = 0;
    for (let i = dates.length - 1; i >= 0; i--) {
      const s = courseRecords[dates[i]]?.[studentId];
      if (!s) continue;
      if (s === 'present' || s === 'late') streak++;
      else break;
    }

    return { present, late, excused, absent, total, rate, streak };
  }

  function getFilteredStudents() {
    const course = getCourse();
    const q = searchQuery.trim().toLowerCase();
    return course.students.filter((st) => {
      const status = getStudentStatus(st.id);
      const stats = computeStudentStats(st.id, course);
      const isRisk = stats.total > 0 && stats.rate < course.threshold;

      if (q) {
        const hay = `${st.name} ${st.roll} ${st.seat || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (activeFilter === 'risk') return isRisk;
      if (activeFilter !== 'all' && status !== activeFilter) return false;
      return true;
    });
  }

  // --- Toast ---
  function showToast(message) {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2600);
  }

  // --- Render Functions ---
  function renderHeader() {
    const course = getCourse();
    document.getElementById('course-subtitle').textContent = `${course.code} · ${course.title} (${course.room})`;

    const select = document.getElementById('course-select');
    select.innerHTML = state.courses
      .map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === course.id ? 'selected' : ''}>${escapeHtml(c.code)} — ${escapeHtml(c.title)}</option>`)
      .join('');

    document.getElementById('date-input').value = state.activeDate;
    document.getElementById('session-date-label').textContent = `${formatReadableDate(state.activeDate)} · ${course.code}`;

    document.documentElement.setAttribute('data-theme', state.settings.theme);
    const isDark = state.settings.theme === 'dark';
    document.getElementById('theme-icon-sun').classList.toggle('hidden', !isDark);
    document.getElementById('theme-icon-moon').classList.toggle('hidden', isDark);

    document.getElementById('sound-icon-on').classList.toggle('hidden', !state.settings.sound);
    document.getElementById('sound-icon-off').classList.toggle('hidden', state.settings.sound);
    document.getElementById('sound-btn').setAttribute('aria-pressed', String(state.settings.sound));
    document.getElementById('undo-btn').disabled = undoStack.length === 0;
  }

  function renderWeekStrip() {
    const course = getCourse();
    const strip = document.getElementById('week-strip');
    const totalStudents = course.students.length;
    const pills = [];

    for (let offset = -5; offset <= 1; offset++) {
      const dateStr = addDays(state.activeDate, offset);
      const [y, m, d] = dateStr.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const label = dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' });

      const dayMap = state.records[course.id]?.[dateStr] || {};
      const markedCount = course.students.filter((st) => dayMap[st.id]).length;
      let dotClass = '';
      if (totalStudents > 0 && markedCount === totalStudents) dotClass = 'complete';
      else if (markedCount > 0) dotClass = 'partial';

      pills.push(`
        <button class="day-pill ${dateStr === state.activeDate ? 'active' : ''}" data-date="${dateStr}" type="button">
          <span class="mini-dot ${dotClass}"></span>
          <span>${escapeHtml(label)}</span>
        </button>
      `);
    }

    strip.innerHTML = pills.join('');
    strip.querySelectorAll('.day-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeDate = btn.dataset.date;
        speedIndex = 0;
        saveState();
        renderAll();
      });
    });
  }

  function renderTelemetry() {
    const course = getCourse();
    const students = course.students;
    const total = students.length;
    const counts = { present: 0, late: 0, excused: 0, absent: 0, unmarked: 0 };

    students.forEach((st) => {
      const s = getStudentStatus(st.id);
      counts[s]++;
    });

    const marked = total - counts.unmarked;
    const attended = counts.present + counts.late + counts.excused;
    const rate = marked > 0 ? Math.round((attended / marked) * 100) : 0;

    const circumference = 251.33;
    const offset = circumference - (rate / 100) * circumference;
    const ringEl = document.getElementById('ring-progress');
    ringEl.style.strokeDashoffset = String(offset);
    ringEl.style.stroke = rate >= course.threshold || marked === 0 ? 'var(--accent)' : 'var(--absent)';

    document.getElementById('metric-rate').textContent = `${rate}%`;
    document.getElementById('metric-marked-count').textContent = `${marked} / ${total} Marked`;

    const pillEl = document.getElementById('metric-session-pill');
    if (total > 0 && marked === total) {
      pillEl.textContent = 'Roll Call Complete';
      pillEl.className = 'session-badge complete';
    } else if (marked > 0) {
      pillEl.textContent = `${counts.unmarked} Pending`;
      pillEl.className = 'session-badge inprogress';
    } else {
      pillEl.textContent = 'Awaiting Roll Call';
      pillEl.className = 'session-badge pending';
    }

    document.getElementById('metric-total-students').textContent = `${total} Students`;
    STATUSES.concat(['unmarked']).forEach((k) => {
      document.getElementById(`count-${k}`).textContent = counts[k];
      const pct = total > 0 ? (counts[k] / total) * 100 : 0;
      document.getElementById(`seg-${k}`).style.width = `${pct}%`;
    });

    renderTrendChart(course);

    document.getElementById('radar-threshold-label').textContent = `< ${course.threshold}% Alert`;
    const riskStudents = students
      .map((st) => ({ st, stats: computeStudentStats(st.id, course) }))
      .filter(({ stats }) => stats.total > 0 && stats.rate < course.threshold)
      .sort((a, b) => a.stats.rate - b.stats.rate);

    const radarNum = document.getElementById('radar-count');
    radarNum.textContent = String(riskStudents.length);
    radarNum.classList.toggle('clear', riskStudents.length === 0);

    const chipsEl = document.getElementById('radar-chips');
    if (riskStudents.length === 0) {
      chipsEl.innerHTML = `<span class="muted-tag">All students above ${course.threshold}%</span>`;
    } else {
      chipsEl.innerHTML = riskStudents
        .slice(0, 3)
        .map(({ st, stats }) => `<button class="risk-mini-chip" data-dossier="${escapeHtml(st.id)}" type="button">${escapeHtml(st.name.split(' ')[0])} · ${stats.rate}%</button>`)
        .join('');
      chipsEl.querySelectorAll('[data-dossier]').forEach((btn) => {
        btn.addEventListener('click', () => openDossier(btn.dataset.dossier));
      });
    }
  }

  function renderTrendChart(course) {
    const svg = document.getElementById('trend-svg');
    const tooltip = document.getElementById('trend-tooltip');
    const days = [];
    for (let offset = 6; offset >= 0; offset--) {
      const dateStr = addDays(state.activeDate, -offset);
      const dayMap = state.records[course.id]?.[dateStr] || {};
      let marked = 0;
      let attended = 0;
      course.students.forEach((st) => {
        const s = dayMap[st.id];
        if (s) {
          marked++;
          if (s === 'present' || s === 'late' || s === 'excused') attended++;
        }
      });
      const rate = marked > 0 ? Math.round((attended / marked) * 100) : null;
      const [y, m, d] = dateStr.split('-').map(Number);
      const shortDay = new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short' });
      days.push({ dateStr, shortDay, rate });
    }

    const validRates = days.filter((d) => d.rate !== null).map((d) => d.rate);
    const avg = validRates.length
      ? Math.round(validRates.reduce((a, b) => a + b, 0) / validRates.length)
      : null;
    document.getElementById('trend-avg').textContent = avg !== null ? `Avg ${avg}%` : 'Avg --%';

    const barW = 24;
    const gap = 16;
    const baseY = 66;
    const maxH = 54;

    svg.innerHTML = days
      .map((d, idx) => {
        const x = 8 + idx * (barW + gap);
        const h = d.rate !== null ? Math.max(6, Math.round((d.rate / 100) * maxH)) : 6;
        const y = baseY - h;
        const fill = d.rate === null
          ? 'rgba(148,163,184,0.22)'
          : d.rate >= course.threshold
            ? 'var(--accent)'
            : 'var(--absent)';
        const activeStroke = d.dateStr === state.activeDate ? 'stroke="var(--text)" stroke-width="1.5"' : '';
        return `
          <g class="trend-bar-group" data-label="${escapeHtml(d.shortDay)} · ${d.rate !== null ? d.rate + '%' : 'No data'}" style="cursor:pointer">
            <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="5" fill="${fill}" ${activeStroke}></rect>
            <text x="${x + barW / 2}" y="82" text-anchor="middle" fill="var(--text-dim)" font-size="9.5" font-weight="600">${escapeHtml(d.shortDay.slice(0, 2))}</text>
          </g>
        `;
      })
      .join('');

    svg.querySelectorAll('.trend-bar-group').forEach((g) => {
      g.addEventListener('mouseenter', () => {
        tooltip.textContent = g.getAttribute('data-label');
        tooltip.classList.remove('hidden');
      });
      g.addEventListener('mouseleave', () => {
        tooltip.classList.add('hidden');
      });
    });
  }

  function renderRoster() {
    const course = getCourse();
    const listEl = document.getElementById('roster-list');
    const emptyEl = document.getElementById('roster-empty');
    const filtered = getFilteredStudents();

    if (!filtered.length) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    listEl.innerHTML = filtered
      .map((st) => {
        const status = getStudentStatus(st.id);
        const stats = computeStudentStats(st.id, course);
        const isRisk = stats.total > 0 && stats.rate < course.threshold;
        const pctClass = isRisk ? 'risk' : stats.rate >= 90 ? 'good' : '';
        const grad = AVATAR_GRADIENTS[st.colorIdx % AVATAR_GRADIENTS.length];

        return `
          <article class="student-card status-${status}">
            <div class="student-top">
              <div class="student-identity" data-dossier="${escapeHtml(st.id)}" title="Open student dossier">
                <div class="avatar" style="background: ${grad}">${escapeHtml(getInitials(st.name))}</div>
                <div class="student-meta">
                  <div class="student-name">${escapeHtml(st.name)}</div>
                  <div class="student-sub">
                    <span>${escapeHtml(st.roll)}</span>
                    ${st.seat ? `<span>· Seat ${escapeHtml(st.seat)}</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="student-badges">
                ${stats.streak >= 3 ? `<span class="streak-badge" title="Consecutive days attended">🔥 ${stats.streak}d</span>` : ''}
                <span class="pct-badge ${pctClass}" title="Cumulative attendance">${stats.total > 0 ? `${stats.rate}%` : 'New'}</span>
              </div>
            </div>
            <div class="status-pills" role="group" aria-label="Attendance status for ${escapeHtml(st.name)}">
              ${STATUSES.map((s) => `
                <button class="status-btn ${s} ${status === s ? 'active' : ''}" data-student="${escapeHtml(st.id)}" data-status="${s}" type="button">
                  ${STATUS_LABELS[s]}
                </button>
              `).join('')}
            </div>
          </article>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-dossier]').forEach((el) => {
      el.addEventListener('click', () => openDossier(el.dataset.dossier));
    });

    listEl.querySelectorAll('.status-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stId = btn.dataset.student;
        const nextStatus = btn.dataset.status;
        const current = getStudentStatus(stId);
        setStudentStatus(stId, current === nextStatus ? 'unmarked' : nextStatus);
      });
    });
  }

  function getSpeedQueue() {
    const course = getCourse();
    const q = searchQuery.trim().toLowerCase();
    return course.students.filter((st) => {
      if (q && !`${st.name} ${st.roll}`.toLowerCase().includes(q)) return false;
      if (speedPendingOnly && getStudentStatus(st.id) !== 'unmarked') return false;
      return true;
    });
  }

  function renderSpeedDeck(flashStatus = '') {
    const course = getCourse();
    const queue = getSpeedQueue();
    const cardEl = document.getElementById('speed-card');
    const counterEl = document.getElementById('speed-counter');
    const fillEl = document.getElementById('speed-progress-fill');

    if (!queue.length) {
      counterEl.textContent = 'All caught up';
      fillEl.style.width = '100%';
      cardEl.className = 'speed-card';
      cardEl.innerHTML = `
        <div class="empty-icon">🎉</div>
        <h3 class="speed-name">Roll Call Complete!</h3>
        <p class="muted-copy">${speedPendingOnly ? 'Every student in this session has been marked.' : 'No students match your current search.'}</p>
        ${speedPendingOnly ? '<button id="speed-show-all-btn" class="btn-secondary" type="button">Review All Students</button>' : ''}
      `;
      const reviewBtn = document.getElementById('speed-show-all-btn');
      if (reviewBtn) {
        reviewBtn.addEventListener('click', () => {
          speedPendingOnly = false;
          document.getElementById('speed-pending-only').checked = false;
          speedIndex = 0;
          renderSpeedDeck();
        });
      }
      return;
    }

    if (speedIndex >= queue.length) speedIndex = 0;
    if (speedIndex < 0) speedIndex = queue.length - 1;

    const st = queue[speedIndex];
    const status = getStudentStatus(st.id);
    const stats = computeStudentStats(st.id, course);
    const grad = AVATAR_GRADIENTS[st.colorIdx % AVATAR_GRADIENTS.length];
    const pct = Math.round(((speedIndex + 1) / queue.length) * 100);

    counterEl.textContent = `Student ${speedIndex + 1} of ${queue.length}`;
    fillEl.style.width = `${pct}%`;

    cardEl.className = `speed-card ${flashStatus ? `flash-${flashStatus}` : ''}`;
    cardEl.innerHTML = `
      <div class="avatar speed-avatar" style="background: ${grad}">${escapeHtml(getInitials(st.name))}</div>
      <h3 class="speed-name">${escapeHtml(st.name)}</h3>
      <div class="speed-meta">${escapeHtml(st.roll)}${st.seat ? ` · Seat ${escapeHtml(st.seat)}` : ''}</div>
      <div class="speed-stats-row">
        <span class="speed-stat-chip">Current: <strong>${STATUS_LABELS[status]}</strong></span>
        <span class="speed-stat-chip">Overall: <strong>${stats.total > 0 ? `${stats.rate}%` : 'New'}</strong></span>
        <span class="speed-stat-chip">Streak: <strong>${stats.streak}d</strong></span>
      </div>
    `;
  }

  function advanceSpeed(status) {
    const queue = getSpeedQueue();
    if (!queue.length) return;
    const currentStudent = queue[speedIndex];
    setStudentStatus(currentStudent.id, status, { silent: false });
    if (!speedPendingOnly) {
      speedIndex = (speedIndex + 1) % queue.length;
    } else {
      const remaining = getSpeedQueue();
      if (!remaining.length) {
        playCue('complete');
      }
      if (speedIndex >= remaining.length) speedIndex = 0;
    }
    renderSpeedDeck(status);
  }

  function renderSeatMap() {
    const grid = document.getElementById('seatmap-grid');
    const filtered = getFilteredStudents();

    if (!filtered.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column: 1 / -1"><h3>No seats match your filter</h3><p>Adjust your search or status filter above.</p></div>';
      return;
    }

    const sorted = [...filtered].sort((a, b) => (a.seat || 'ZZZ').localeCompare(b.seat || 'ZZZ'));
    grid.innerHTML = sorted
      .map((st, idx) => {
        const status = getStudentStatus(st.id);
        const seatLabel = st.seat || `S${idx + 1}`;
        return `
          <div class="desk-tile ${status}" data-seat-student="${escapeHtml(st.id)}" tabindex="0" role="button" aria-label="Seat ${escapeHtml(seatLabel)}: ${escapeHtml(st.name)}, currently ${STATUS_LABELS[status]}">
            <div class="desk-top">
              <span class="desk-code">${escapeHtml(seatLabel)}</span>
              <button class="desk-info-btn" data-seat-info="${escapeHtml(st.id)}" type="button" title="View dossier">i</button>
            </div>
            <div class="desk-name">${escapeHtml(st.name)}</div>
            <div class="desk-status-tag">${STATUS_LABELS[status]}</div>
          </div>
        `;
      })
      .join('');

    grid.querySelectorAll('.desk-tile').forEach((tile) => {
      tile.addEventListener('click', (e) => {
        if (e.target.closest('[data-seat-info]')) return;
        const stId = tile.dataset.seatStudent;
        const current = getStudentStatus(stId);
        let next = seatBrush;
        if (seatBrush === 'cycle') {
          const order = ['unmarked', 'present', 'late', 'excused', 'absent'];
          next = order[(order.indexOf(current) + 1) % order.length];
        } else if (current === seatBrush) {
          next = 'unmarked';
        }
        setStudentStatus(stId, next);
      });
    });

    grid.querySelectorAll('[data-seat-info]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDossier(btn.dataset.seatInfo);
      });
    });
  }

  function renderModeVisibility() {
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      const active = tab.dataset.mode === activeMode;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    document.getElementById('view-roster').classList.toggle('hidden', activeMode !== 'roster');
    document.getElementById('view-speed').classList.toggle('hidden', activeMode !== 'speed');
    document.getElementById('view-seatmap').classList.toggle('hidden', activeMode !== 'seatmap');
    document.getElementById('filter-bar').classList.toggle('hidden', activeMode === 'speed');

    if (activeMode === 'roster') renderRoster();
    else if (activeMode === 'speed') renderSpeedDeck();
    else if (activeMode === 'seatmap') renderSeatMap();
  }

  function renderAll() {
    renderHeader();
    renderWeekStrip();
    renderTelemetry();
    renderModeVisibility();
    if (openDossierId) renderDossierBody(openDossierId);
  }

  // --- Dossier Drawer ---
  function openDossier(studentId) {
    const course = getCourse();
    const st = course.students.find((s) => s.id === studentId);
    if (!st) return;
    openDossierId = studentId;

    const av = document.getElementById('dossier-avatar');
    av.style.background = AVATAR_GRADIENTS[st.colorIdx % AVATAR_GRADIENTS.length];
    av.textContent = getInitials(st.name);
    document.getElementById('dossier-name').textContent = st.name;
    document.getElementById('dossier-meta').textContent = `${st.roll}${st.seat ? ` · Seat ${st.seat}` : ''}${st.email ? ` · ${st.email}` : ''}`;

    renderDossierBody(studentId);
    document.getElementById('dossier-drawer').classList.remove('hidden');
  }

  function renderDossierBody(studentId) {
    const course = getCourse();
    const st = course.students.find((s) => s.id === studentId);
    if (!st) return;

    const stats = computeStudentStats(studentId, course);
    const body = document.getElementById('dossier-body');

    const cells = [];
    for (let offset = 13; offset >= 0; offset--) {
      const dateStr = addDays(state.activeDate, -offset);
      const status = getStudentStatus(studentId, dateStr, course.id);
      const dayNum = dateStr.split('-')[2];
      cells.push(`<div class="heat-cell ${status}" title="${dateStr}: ${STATUS_LABELS[status]}">${dayNum}</div>`);
    }

    body.innerHTML = `
      <div class="dossier-kpis">
        <div class="dossier-kpi">
          <strong>${stats.total > 0 ? `${stats.rate}%` : '--'}</strong>
          <span>Attendance</span>
        </div>
        <div class="dossier-kpi">
          <strong>${stats.streak}d</strong>
          <span>Active Streak</span>
        </div>
        <div class="dossier-kpi">
          <strong>${stats.absent}</strong>
          <span>Absences</span>
        </div>
      </div>

      <div>
        <div class="card-header-row" style="margin-bottom:8px">
          <span class="metric-eyebrow">14-Day Attendance Heatmap</span>
          <span class="muted-tag">${stats.present}P · ${stats.late}L · ${stats.excused}E · ${stats.absent}A</span>
        </div>
        <div class="heatmap-grid">${cells.join('')}</div>
      </div>

      <div class="form-row">
        <label for="dossier-note-input">Instructor Notes</label>
        <textarea id="dossier-note-input" class="dossier-notes" placeholder="Add follow-up notes, excused reasons, or lab feedback...">${escapeHtml(st.note || '')}</textarea>
      </div>

      <button id="dossier-save-note" class="btn-primary" type="button">Save Note</button>
      <hr class="divider">
      <button id="dossier-remove-student" class="btn-danger-full" type="button">Remove Student from ${escapeHtml(course.code)}</button>
    `;

    document.getElementById('dossier-save-note').addEventListener('click', () => {
      st.note = document.getElementById('dossier-note-input').value.trim();
      saveState();
      showToast(`Saved note for ${st.name}`);
    });

    document.getElementById('dossier-remove-student').addEventListener('click', () => {
      if (!confirm(`Remove ${st.name} from ${course.code}?`)) return;
      course.students = course.students.filter((s) => s.id !== studentId);
      closeDossier();
      saveState();
      renderAll();
      showToast(`Removed ${st.name}`);
    });
  }

  function closeDossier() {
    openDossierId = null;
    document.getElementById('dossier-drawer').classList.add('hidden');
  }

  // --- CSV & JSON Export ---
  function exportCSV() {
    const course = getCourse();
    const headers = ['Roll ID', 'Name', 'Seat', 'Date', 'Status', 'Cumulative %', 'Streak (Days)', 'Notes'];
    const rows = course.students.map((st) => {
      const status = STATUS_LABELS[getStudentStatus(st.id)];
      const stats = computeStudentStats(st.id, course);
      return [
        st.roll,
        st.name,
        st.seat || '',
        state.activeDate,
        status,
        stats.total > 0 ? `${stats.rate}%` : 'N/A',
        String(stats.streak),
        st.note || '',
      ];
    });

    const csv = [headers, ...rows]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${course.code.toLowerCase()}-attendance-${state.activeDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${course.code} CSV for ${state.activeDate}`);
  }

  function exportJSON() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rollcall-pulse-backup-${toISODate(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Downloaded JSON backup');
  }

  // --- Event Listeners ---
  function bindEvents() {
    document.getElementById('course-select').addEventListener('change', (e) => {
      state.activeCourseId = e.target.value;
      speedIndex = 0;
      saveState();
      renderAll();
    });

    document.getElementById('date-input').addEventListener('change', (e) => {
      if (e.target.value) {
        state.activeDate = e.target.value;
        speedIndex = 0;
        saveState();
        renderAll();
      }
    });

    document.getElementById('prev-day-btn').addEventListener('click', () => {
      state.activeDate = addDays(state.activeDate, -1);
      speedIndex = 0;
      saveState();
      renderAll();
    });

    document.getElementById('next-day-btn').addEventListener('click', () => {
      state.activeDate = addDays(state.activeDate, 1);
      speedIndex = 0;
      saveState();
      renderAll();
    });

    document.getElementById('today-btn').addEventListener('click', () => {
      state.activeDate = toISODate(new Date());
      speedIndex = 0;
      saveState();
      renderAll();
    });

    document.getElementById('undo-btn').addEventListener('click', performUndo);

    document.getElementById('sound-btn').addEventListener('click', () => {
      state.settings.sound = !state.settings.sound;
      saveState();
      renderHeader();
      if (state.settings.sound) playCue('present');
    });

    document.getElementById('theme-btn').addEventListener('click', () => {
      state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
      saveState();
      renderHeader();
    });

    document.getElementById('export-csv-btn').addEventListener('click', exportCSV);

    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        activeMode = tab.dataset.mode;
        renderModeVisibility();
      });
    });

    document.getElementById('search-input').addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderModeVisibility();
    });

    document.querySelectorAll('.filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        activeFilter = pill.dataset.filter;
        document.querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', p === pill));
        renderModeVisibility();
      });
    });

    document.getElementById('filter-risk-shortcut').addEventListener('click', () => {
      activeMode = 'roster';
      activeFilter = 'risk';
      document.querySelectorAll('.filter-pill').forEach((p) => p.classList.toggle('active', p.dataset.filter === 'risk'));
      renderModeVisibility();
    });

    document.getElementById('mark-remaining-btn').addEventListener('click', () => {
      const course = getCourse();
      const pending = course.students.filter((st) => getStudentStatus(st.id) === 'unmarked');
      if (!pending.length) {
        showToast('No pending students left for this date');
        return;
      }
      pushUndo();
      const dayMap = getDayMap();
      pending.forEach((st) => {
        dayMap[st.id] = 'present';
      });
      saveState();
      playCue('complete');
      renderAll();
      showToast(`Marked ${pending.length} pending student(s) Present`);
    });

    document.getElementById('clear-today-btn').addEventListener('click', () => {
      const dayMap = getDayMap();
      if (!Object.keys(dayMap).length) return;
      pushUndo();
      state.records[state.activeCourseId][state.activeDate] = {};
      saveState();
      renderAll();
      showToast('Cleared attendance for selected date');
    });

    document.querySelectorAll('[data-speed-status]').forEach((btn) => {
      btn.addEventListener('click', () => advanceSpeed(btn.dataset.speedStatus));
    });

    document.getElementById('speed-prev-btn').addEventListener('click', () => {
      const queue = getSpeedQueue();
      if (!queue.length) return;
      speedIndex = (speedIndex - 1 + queue.length) % queue.length;
      renderSpeedDeck();
    });

    document.getElementById('speed-skip-btn').addEventListener('click', () => {
      const queue = getSpeedQueue();
      if (!queue.length) return;
      speedIndex = (speedIndex + 1) % queue.length;
      renderSpeedDeck();
    });

    document.getElementById('speed-pending-only').addEventListener('change', (e) => {
      speedPendingOnly = e.target.checked;
      speedIndex = 0;
      renderSpeedDeck();
    });

    document.querySelectorAll('.brush-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        seatBrush = btn.dataset.brush;
        document.querySelectorAll('.brush-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    document.getElementById('add-student-btn').addEventListener('click', () => {
      document.getElementById('student-form').reset();
      document.getElementById('student-modal').classList.remove('hidden');
      document.getElementById('st-name').focus();
    });

    document.getElementById('add-course-btn').addEventListener('click', () => {
      document.getElementById('course-form').reset();
      document.getElementById('cr-threshold').value = '75';
      document.getElementById('course-modal').classList.remove('hidden');
      document.getElementById('cr-code').focus();
    });

    document.getElementById('data-menu-btn').addEventListener('click', () => {
      document.getElementById('data-modal').classList.remove('hidden');
    });

    document.querySelectorAll('.close-modal').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.close).classList.add('hidden');
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });

    document.getElementById('close-dossier-btn').addEventListener('click', closeDossier);
    document.getElementById('dossier-drawer').addEventListener('click', (e) => {
      if (e.target.id === 'dossier-drawer') closeDossier();
    });

    document.getElementById('student-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const course = getCourse();
      const name = document.getElementById('st-name').value.trim();
      const roll = document.getElementById('st-roll').value.trim();
      const seatInput = document.getElementById('st-seat').value.trim().toUpperCase();
      const email = document.getElementById('st-email').value.trim();
      if (!name || !roll) return;

      const autoSeat = `R${Math.floor(course.students.length / 4) + 1}-${(course.students.length % 4) + 1}`;
      course.students.push({
        id: uid('st'),
        name,
        roll,
        seat: seatInput || autoSeat,
        email,
        colorIdx: course.students.length % AVATAR_GRADIENTS.length,
        note: '',
      });

      document.getElementById('student-modal').classList.add('hidden');
      saveState();
      renderAll();
      showToast(`Added ${name} to ${course.code}`);
    });

    document.getElementById('course-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const code = document.getElementById('cr-code').value.trim().toUpperCase();
      const room = document.getElementById('cr-room').value.trim();
      const title = document.getElementById('cr-title').value.trim();
      const threshold = Math.min(95, Math.max(40, Number(document.getElementById('cr-threshold').value) || 75));
      if (!code || !title) return;

      const id = uid('cr');
      state.courses.push({ id, code, title, room, threshold, students: [] });
      state.records[id] = {};
      state.activeCourseId = id;
      document.getElementById('course-modal').classList.add('hidden');
      saveState();
      renderAll();
      showToast(`Created course ${code}`);
    });

    document.getElementById('export-json-btn').addEventListener('click', exportJSON);
    document.getElementById('import-json-input').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || !Array.isArray(parsed.courses) || !parsed.courses.length) {
            throw new Error('Invalid backup format');
          }
          state = parsed;
          undoStack.length = 0;
          saveState();
          document.getElementById('data-modal').classList.add('hidden');
          renderAll();
          showToast('Imported attendance backup');
        } catch {
          showToast('Could not import file: invalid JSON backup');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    document.getElementById('reset-demo-btn').addEventListener('click', () => {
      state = createSeedState();
      undoStack.length = 0;
      saveState();
      document.getElementById('data-modal').classList.add('hidden');
      renderAll();
      showToast('Demo attendance data restored');
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
        closeDossier();
        return;
      }

      const tag = document.activeElement?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const modalOpen = Array.from(document.querySelectorAll('.modal-backdrop')).some((m) => !m.classList.contains('hidden'));
      if (isTyping || modalOpen || openDossierId || activeMode !== 'speed') return;

      const key = e.key.toLowerCase();
      if (key === 'p') { e.preventDefault(); advanceSpeed('present'); }
      else if (key === 'l') { e.preventDefault(); advanceSpeed('late'); }
      else if (key === 'e') { e.preventDefault(); advanceSpeed('excused'); }
      else if (key === 'a') { e.preventDefault(); advanceSpeed('absent'); }
      else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        const queue = getSpeedQueue();
        if (queue.length) {
          speedIndex = (speedIndex + 1) % queue.length;
          renderSpeedDeck();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const queue = getSpeedQueue();
        if (queue.length) {
          speedIndex = (speedIndex - 1 + queue.length) % queue.length;
          renderSpeedDeck();
        }
      }
    });
  }

  bindEvents();
  renderAll();
})();
