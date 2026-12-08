const API_BASE = import.meta.env.VITE_API_URL || '';

const state = {
  darkMode: false,
  view: 'admin', // 'admin' | 'student'
  adminTab: 'register', // 'login' | 'register'
  statusMessage: '',
  statusType: 'info', // 'info' | 'success' | 'error'
  submitting: false,
};

const app = document.querySelector('#app');

function injectStyles() {
  if (document.querySelector('#c2sh-portal-styles')) return;

  const style = document.createElement('style');
  style.id = 'c2sh-portal-styles';
  style.textContent = `
    :root {
      --bg-image: url('https://images.unsplash.com/photo-1562774053-701939374585?auto=format&fit=crop&w=1920&q=80');
      --overlay-bg: rgba(255, 255, 255, 0.28);
      --card-bg: rgba(255, 255, 255, 0.94);
      --card-border: rgba(226, 232, 240, 0.9);
      --text-primary: #1e293b;
      --text-secondary: #475569;
      --text-muted: #64748b;
      --callout-bg: #eef7fc;
      --callout-border: #bae0f5;
      --pill-bg: #e0f2fe;
      --pill-border: #7dd3fc;
      --pill-text: #0284c7;
      --input-bg: #ffffff;
      --input-border: #cbd5e1;
      --input-focus: #0ea5e9;
      --tab-border: #e2e8f0;
      --tab-active-bg: #ecfeff;
      --tab-active-border: #67e8f9;
      --tab-active-text: #0284c7;
      --btn-bg: #05c489;
      --btn-hover: #04a976;
      --btn-text: #ffffff;
      --shadow: 0 24px 60px rgba(15, 23, 42, 0.22);
    }

    html.dark {
      --overlay-bg: rgba(4, 12, 24, 0.65);
      --card-bg: rgba(11, 22, 38, 0.94);
      --card-border: rgba(30, 58, 95, 0.85);
      --text-primary: #f1f5f9;
      --text-secondary: #cbd5e1;
      --text-muted: #94a3b8;
      --callout-bg: rgba(14, 116, 144, 0.16);
      --callout-border: rgba(34, 211, 238, 0.25);
      --pill-bg: rgba(6, 182, 212, 0.15);
      --pill-border: rgba(34, 211, 238, 0.4);
      --pill-text: #38bdf8;
      --input-bg: #0f1f36;
      --input-border: #1e3a5f;
      --input-focus: #22d3ee;
      --tab-border: #1e3a5f;
      --tab-active-bg: rgba(14, 165, 233, 0.15);
      --tab-active-border: #22d3ee;
      --tab-active-text: #38bdf8;
      --btn-bg: #05c489;
      --btn-hover: #04a976;
      --btn-text: #04131c;
      --shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
        'Segoe UI', Roboto, sans-serif;
      color: var(--text-primary);
      min-height: 100vh;
    }

    .page-bg {
      min-height: 100vh;
      background-image: var(--bg-image);
      background-size: cover;
      background-position: center;
      background-attachment: fixed;
    }

    .page-overlay {
      min-height: 100vh;
      background: var(--overlay-bg);
      backdrop-filter: blur(1.5px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 28px 16px;
    }

    .portal-card {
      width: 100%;
      max-width: 780px;
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 22px;
      padding: 28px 32px 24px;
      box-shadow: var(--shadow);
    }

    .top-utility-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 20px;
    }

    .theme-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      border-radius: 999px;
      border: 1px solid var(--input-border);
      background: var(--input-bg);
      color: var(--text-primary);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.15s ease, border-color 0.15s ease;
    }

    .theme-btn:hover {
      border-color: var(--input-focus);
      transform: translateY(-1px);
    }

    .console-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 14px;
      border-radius: 999px;
      background: #e6f7f1;
      border: 1px solid #9be4cb;
      color: #059669;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
    }

    .badge-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #10b981;
    }

    .info-callout {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      background: var(--callout-bg);
      border: 1px solid var(--callout-border);
      border-radius: 14px;
      padding: 18px 20px;
      margin-bottom: 20px;
    }

    .callout-title,
    .info-title {
      font-size: 16px;
      font-weight: 700;
      color: var(--text-primary);
      margin-bottom: 4px;
    }

    .callout-desc,
    .info-subtitle {
      font-size: 13px;
      color: var(--text-secondary);
    }

    .role-pill {
      flex-shrink: 0;
      padding: 6px 12px;
      border-radius: 999px;
      background: var(--pill-bg);
      border: 1px solid var(--pill-border);
      color: var(--pill-text);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
    }

    .auth-tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 22px;
    }

    .tab-btn {
      padding: 13px 16px;
      border-radius: 12px;
      border: 1px solid var(--tab-border);
      background: var(--input-bg);
      color: var(--text-primary);
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .tab-btn.active {
      background: var(--tab-active-bg);
      border-color: var(--tab-active-border);
      color: var(--tab-active-text);
    }

    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 18px 20px;
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .full-span {
      grid-column: 1 / -1;
    }

    label {
      font-size: 13px;
      font-weight: 700;
      color: var(--text-primary);
    }

    input {
      width: 100%;
      padding: 13px 15px;
      border-radius: 11px;
      border: 1px solid var(--input-border);
      background: var(--input-bg);
      color: var(--text-primary);
      font-size: 14px;
      outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    input::placeholder {
      color: var(--text-muted);
    }

    input:focus {
      border-color: var(--input-focus);
      box-shadow: 0 0 0 3px rgba(14, 165, 233, 0.16);
    }

    .primary-btn {
      margin-top: 4px;
      padding: 14px 20px;
      border: none;
      border-radius: 11px;
      background: var(--btn-bg);
      color: var(--btn-text);
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s ease, transform 0.1s ease;
    }

    .primary-btn:hover:not(:disabled) {
      background: var(--btn-hover);
    }

    .primary-btn:active:not(:disabled) {
      transform: scale(0.995);
    }

    .primary-btn:disabled {
      opacity: 0.65;
      cursor: not-allowed;
    }

    .status-banner {
      margin-bottom: 16px;
      padding: 11px 14px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 500;
    }

    .status-banner.hidden {
      display: none;
    }

    .status-info {
      background: #e0f2fe;
      color: #0369a1;
    }

    .status-success {
      background: #dcfce7;
      color: #15803d;
    }

    .status-error {
      background: #fee2e2;
      color: #b91c1c;
    }

    .portal-footer {
      margin-top: 26px;
      padding-top: 16px;
      border-top: 1px solid var(--tab-border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 12.5px;
      color: var(--text-muted);
    }

    .link-btn {
      background: none;
      border: none;
      color: #0284c7;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    html.dark .link-btn {
      color: #38bdf8;
    }

    @media (max-width: 640px) {
      .portal-card {
        padding: 20px 18px;
      }

      .form-grid,
      .auth-tabs {
        grid-template-columns: 1fr;
      }

      .info-callout {
        flex-direction: column;
      }
    }
  `;
  document.head.appendChild(style);
}

function applyTheme() {
  document.documentElement.classList.toggle('dark', state.darkMode);
}

function setStatus(message, type = 'info') {
  state.statusMessage = message;
  state.statusType = type;
  renderStatusBanner();
}

function renderStatusBanner() {
  const banner = document.querySelector('#status-banner');
  if (!banner) return;

  if (!state.statusMessage) {
    banner.className = 'status-banner hidden';
    banner.textContent = '';
    return;
  }

  banner.className = `status-banner status-${state.statusType}`;
  banner.textContent = state.statusMessage;
}

function renderAdminForm() {
  if (state.adminTab === 'login') {
    return `
      <form id="admin-login-form" class="form-grid" novalidate>
        <div class="field-group full-span">
          <label for="login-email">Admin Email</label>
          <input
            id="login-email"
            name="email"
            type="email"
            placeholder="member@c2sh.lk"
            required
          />
        </div>

        <div class="field-group full-span">
          <label for="login-password">Password</label>
          <input
            id="login-password"
            name="password"
            type="password"
            placeholder="Enter your password"
            required
          />
        </div>

        <button
          type="submit"
          class="primary-btn full-span"
          ${state.submitting ? 'disabled' : ''}
        >
          ${state.submitting ? 'Signing In...' : 'Login to Admin Console'}
        </button>
      </form>
    `;
  }

  return `
    <form id="admin-register-form" class="form-grid" novalidate>
      <div class="field-group">
        <label for="reg-name">Full Name</label>
        <input
          id="reg-name"
          name="fullName"
          type="text"
          placeholder="Member Name"
          required
        />
      </div>

      <div class="field-group">
        <label for="reg-email">Admin Email</label>
        <input
          id="reg-email"
          name="email"
          type="email"
          placeholder="member@c2sh.lk"
          required
        />
      </div>

      <div class="field-group">
        <label for="reg-password">Password</label>
        <input
          id="reg-password"
          name="password"
          type="password"
          minlength="6"
          placeholder="Min 6 characters"
          required
        />
      </div>

      <div class="field-group">
        <label for="reg-invite">C²SH Club Invite Code</label>
        <input
          id="reg-invite"
          name="inviteCode"
          type="text"
          placeholder="C2SH-XXX-XXX"
          required
        />
      </div>

      <button
        type="submit"
        class="primary-btn full-span"
        ${state.submitting ? 'disabled' : ''}
      >
        ${state.submitting ? 'Creating Account...' : 'Register Admin Account'}
      </button>
    </form>
  `;
}

function renderStudentForm() {
  return `
    <div class="info-callout">
      <div>
        <div class="info-title">C²SH Event Pass Registration</div>
        <div class="info-subtitle">
          Submit your details to generate your event pass and QR code.
        </div>
      </div>
      <span class="role-pill">STUDENT PASS</span>
    </div>

    <form id="student-pass-form" class="form-grid" novalidate>
      <div class="field-group">
        <label for="student-name">Full Name</label>
        <input
          id="student-name"
          name="fullName"
          type="text"
          placeholder="Your full name"
          required
        />
      </div>

      <div class="field-group">
        <label for="student-email">Campus / Personal Email</label>
        <input
          id="student-email"
          name="email"
          type="email"
          placeholder="student@horizoncampus.edu.lk"
          required
        />
      </div>

      <div class="field-group">
        <label for="student-nic">NIC / Student ID</label>
        <input
          id="student-nic"
          name="nic"
          type="text"
          placeholder="200XXXXXXXXX"
          required
        />
      </div>

      <div class="field-group">
        <label for="student-batch">Faculty / Batch</label>
        <input
          id="student-batch"
          name="batch"
          type="text"
          placeholder="e.g. IT / Batch 11"
          required
        />
      </div>

      <button
        type="submit"
        class="primary-btn full-span"
        ${state.submitting ? 'disabled' : ''}
      >
        ${state.submitting ? 'Submitting...' : 'Generate Pass'}
      </button>
    </form>
  `;
}

function render() {
  injectStyles();
  applyTheme();

  app.innerHTML = `
    <div class="page-bg">
      <div class="page-overlay">
        <main class="portal-card">
          <header class="portal-header">
            <div class="top-utility-row">
              <button
                type="button"
                id="theme-toggle-btn"
                class="theme-btn"
                aria-label="Toggle color theme"
              >
                <span class="theme-icon">${state.darkMode ? '☀️' : '🌗'}</span>
                <span>${state.darkMode ? 'Light Mode' : 'Dark Mode'}</span>
              </button>

              <span class="console-badge">
                <span class="badge-dot"></span>
                ${state.view === 'admin' ? 'ADMIN CONSOLE' : 'PASS PORTAL'}
              </span>
            </div>
          </header>

          <div id="status-banner" class="status-banner hidden"></div>

          ${
            state.view === 'admin'
              ? `
                <section class="info-callout">
                  <div>
                    <h1 class="callout-title">
                      C²SH Gate Verification &amp; Physical Pass Management
                    </h1>
                    <p class="callout-desc">
                      Authenticated admin actions automatically lock scanned QR tickets in Firestore.
                    </p>
                  </div>
                  <span class="role-pill">ROLE: ADMIN</span>
                </section>

                <div class="auth-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    id="tab-login"
                    aria-selected="${state.adminTab === 'login'}"
                    class="tab-btn ${state.adminTab === 'login' ? 'active' : ''}"
                  >
                    Admin Login
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="tab-register"
                    aria-selected="${state.adminTab === 'register'}"
                    class="tab-btn ${state.adminTab === 'register' ? 'active' : ''}"
                  >
                    Create Admin Account
                  </button>
                </div>

                ${renderAdminForm()}
              `
              : renderStudentForm()
          }

          <footer class="portal-footer">
            <span>Community of Cybersecurity (C²SH) • Horizon Campus</span>
            ${
              state.view === 'admin'
                ? `<button type="button" id="switch-to-student" class="link-btn">← Back to Student Pass Form</button>`
                : `<button type="button" id="switch-to-admin" class="link-btn">Admin Console →</button>`
            }
          </footer>
        </main>
      </div>
    </div>
  `;

  renderStatusBanner();
  bindEvents();
}

function bindEvents() {
  document.querySelector('#theme-toggle-btn')?.addEventListener('click', () => {
    state.darkMode = !state.darkMode;
    state.statusMessage = '';
    render();
  });

  document.querySelector('#tab-login')?.addEventListener('click', () => {
    state.adminTab = 'login';
    state.statusMessage = '';
    render();
  });

  document.querySelector('#tab-register')?.addEventListener('click', () => {
    state.adminTab = 'register';
    state.statusMessage = '';
    render();
  });

  document.querySelector('#switch-to-student')?.addEventListener('click', () => {
    state.view = 'student';
    state.statusMessage = '';
    render();
  });

  document.querySelector('#switch-to-admin')?.addEventListener('click', () => {
    state.view = 'admin';
    state.statusMessage = '';
    render();
  });

  document
    .querySelector('#admin-register-form')
    ?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(e.currentTarget);
      const payload = {
        fullName: String(formData.get('fullName') || '').trim(),
        email: String(formData.get('email') || '').trim(),
        password: String(formData.get('password') || ''),
        inviteCode: String(formData.get('inviteCode') || '').trim(),
      };

      if (!payload.fullName || !payload.email || payload.password.length < 6 || !payload.inviteCode) {
        setStatus(
          'Please fill in all fields (Password must be at least 6 characters).',
          'error'
        );
        return;
      }

      state.submitting = true;
      render();

      try {
        const res = await fetch(`${API_BASE}/api/admin/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.message || 'Failed to register admin account.');
        }

        state.submitting = false;
        state.adminTab = 'login';
        render();
        setStatus('Admin account created successfully. Please log in.', 'success');
      } catch (err) {
        state.submitting = false;
        render();
        setStatus(err.message || 'Unable to connect to server.', 'error');
      }
    });

  document
    .querySelector('#admin-login-form')
    ?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(e.currentTarget);
      const payload = {
        email: String(formData.get('email') || '').trim(),
        password: String(formData.get('password') || ''),
      };

      if (!payload.email || !payload.password) {
        setStatus('Please enter both Admin Email and Password.', 'error');
        return;
      }

      state.submitting = true;
      render();

      try {
        const res = await fetch(`${API_BASE}/api/admin/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.message || 'Invalid credentials.');
        }

        if (data.token) {
          localStorage.setItem('c2sh_admin_token', data.token);
        }

        state.submitting = false;
        render();
        setStatus('Authenticated successfully.', 'success');
      } catch (err) {
        state.submitting = false;
        render();
        setStatus(err.message || 'Unable to log in.', 'error');
      }
    });

  document
    .querySelector('#student-pass-form')
    ?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(e.currentTarget);
      const payload = {
        fullName: String(formData.get('fullName') || '').trim(),
        email: String(formData.get('email') || '').trim(),
        nic: String(formData.get('nic') || '').trim(),
        batch: String(formData.get('batch') || '').trim(),
      };

      if (!payload.fullName || !payload.email || !payload.nic || !payload.batch) {
        setStatus('Please complete all student pass fields.', 'error');
        return;
      }

      state.submitting = true;
      render();

      try {
        const res = await fetch(`${API_BASE}/api/passes/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data.message || 'Pass registration failed.');
        }

        state.submitting = false;
        render();
        setStatus('Pass request submitted successfully!', 'success');
      } catch (err) {
        state.submitting = false;
        render();
        setStatus(err.message || 'Unable to submit pass request.', 'error');
      }
    });
}

render();
