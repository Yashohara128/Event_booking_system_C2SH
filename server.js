import { Html5QrcodeScanner } from "html5-qrcode";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const app = document.querySelector("#app");

const LOGO_CANDIDATES = [
  "/c2sh-logo.jpg.jpg",
  "/c2sh-logo.jpg",
  "/c2sh-logo.jpeg",
  "/c2sh-logo.png",
];

const CAMPUS_CANDIDATES = [
  "/campus.jpeg.jpeg",
  "/campus.jpeg",
  "/campus.jpg",
  "/campus.png",
];

let themeMode = localStorage.getItem("c2sh_theme_mode") || "dark"; // "dark" | "light"
const urlParams = new URLSearchParams(window.location.search);

let adminToken = sessionStorage.getItem("c2sh_admin_token") || "";
let currentAdmin = JSON.parse(sessionStorage.getItem("c2sh_admin_user") || "null");

let viewMode =
  urlParams.get("admin") === "1"
    ? adminToken
      ? "admin_panel"
      : "admin_auth"
    : "admin_auth"; // "student" | "admin_auth" | "admin_panel"

let authSubTab = "login"; // "login" | "register"
let adminTab = "scan"; // "scan" | "physical"

let generatedTicket = null;
let qrImageData = "";
let slipDataUrl = "";
let scannerInstance = null;
let lastScanned = { code: "", time: 0 };

function injectStyles() {
  if (document.getElementById("c2sh-exact-styles")) return;
  const style = document.createElement("style");
  style.id = "c2sh-exact-styles";
  style.textContent = `
    :root {
      --bg-void: #040811;
      --bg-card: rgba(8, 17, 30, 0.94);
      --bg-input: #0a1424;
      --bg-callout: rgba(8, 51, 68, 0.34);
      --border-callout: rgba(34, 211, 238, 0.28);
      --bg-pill: rgba(8, 51, 68, 0.55);
      --border-pill: rgba(34, 211, 238, 0.35);
      --text-pill: #38bdf8;
      --border-subtle: rgba(148, 163, 184, 0.16);
      --tab-active-bg: rgba(8, 51, 68, 0.55);
      --tab-active-border: rgba(34, 211, 238, 0.5);
      --tab-active-text: #38bdf8;
      --cyan: #22d3ee;
      --emerald: #05c489;
      --emerald-hover: #04a976;
      --rose: #f43f5e;
      --text-primary: #f8fafc;
      --text-secondary: #94a3b8;
      --text-muted: #64748b;
      --scrim: linear-gradient(180deg, rgba(4, 8, 17, 0.72), rgba(4, 8, 17, 0.84));
      --grid-bg:
        linear-gradient(to right, rgba(34, 211, 238, 0.03) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(34, 211, 238, 0.03) 1px, transparent 1px);
      --card-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
    }

    body.theme-light {
      --bg-void: #dbeafe;
      --bg-card: rgba(255, 255, 255, 0.95);
      --bg-input: #ffffff;
      --bg-callout: #eef7fc;
      --border-callout: #bae0f5;
      --bg-pill: #e0f2fe;
      --border-pill: #7dd3fc;
      --text-pill: #0284c7;
      --border-subtle: #cbd5e1;
      --tab-active-bg: #ecfeff;
      --tab-active-border: #67e8f9;
      --tab-active-text: #0284c7;
      --cyan: #0284c7;
      --emerald: #05c489;
      --emerald-hover: #04a976;
      --rose: #e11d48;
      --text-primary: #0f172a;
      --text-secondary: #475569;
      --text-muted: #64748b;
      --scrim: linear-gradient(180deg, rgba(255, 255, 255, 0.22), rgba(255, 255, 255, 0.34));
      --grid-bg: none;
      --card-shadow: 0 24px 60px rgba(15, 23, 42, 0.2);
    }

    *, *::before, *::after { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background-color: var(--bg-void);
      color: var(--text-primary);
    }

    .bg-campus-layer {
      position: fixed;
      inset: 0;
      z-index: 0;
      pointer-events: none;
      overflow: hidden;
    }

    .bg-campus-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }

    .bg-scrim-layer {
      position: fixed;
      inset: 0;
      z-index: 1;
      pointer-events: none;
      background: var(--scrim);
    }

    .bg-grid-layer {
      position: fixed;
      inset: 0;
      z-index: 2;
      pointer-events: none;
      background-image: var(--grid-bg);
      background-size: 36px 36px;
    }

    .page-shell {
      position: relative;
      z-index: 10;
      min-height: 100vh;
      padding: 32px 16px;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .portal-card {
      width: 100%;
      max-width: 780px;
      background: var(--bg-card);
      border: 1px solid var(--border-subtle);
      border-radius: 22px;
      padding: 28px 32px 24px;
      box-shadow: var(--card-shadow);
      backdrop-filter: blur(12px);
    }

    @media (max-width: 640px) {
      .portal-card { padding: 20px 18px; border-radius: 18px; }
    }

    .top-utility {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 18px;
    }

    .theme-btn {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 7px 14px;
      border-radius: 999px;
      border: 1px solid var(--border-subtle);
      background: var(--bg-input);
      color: var(--text-primary);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }

    .console-badge {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 6px 13px;
      border-radius: 999px;
      background: rgba(5, 196, 137, 0.14);
      border: 1px solid rgba(5, 196, 137, 0.35);
      color: #10b981;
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

    .brand-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
      margin-bottom: 18px;
    }

    .brand-left {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .logo-box {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      border: 1px solid var(--border-callout);
      background: var(--bg-callout);
      color: var(--cyan);
      display: grid;
      place-items: center;
      font-weight: 700;
      font-size: 13px;
      object-fit: cover;
    }

    .brand-kicker {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.08em;
      color: var(--cyan);
      text-transform: uppercase;
    }

    .brand-title {
      margin: 2px 0 0 0;
      font-size: 21px;
      font-weight: 700;
      color: var(--text-primary);
    }

    .callout-box {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 14px;
      background: var(--bg-callout);
      border: 1px solid var(--border-callout);
      border-radius: 14px;
      padding: 16px 20px;
      margin-bottom: 20px;
    }

    .callout-title {
      margin: 0 0 4px 0;
      font-size: 15.5px;
      font-weight: 700;
      color: var(--text-primary);
    }

    .callout-sub {
      margin: 0;
      font-size: 13px;
      color: var(--text-secondary);
    }

    .role-pill {
      flex-shrink: 0;
      padding: 5px 11px;
      border-radius: 999px;
      background: var(--bg-pill);
      border: 1px solid var(--border-pill);
      color: var(--text-pill);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.05em;
    }

    .tabs-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin-bottom: 20px;
    }

    .tab-btn {
      padding: 12px 16px;
      border-radius: 12px;
      border: 1px solid var(--border-subtle);
      background: var(--bg-input);
      color: var(--text-primary);
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
    }

    .tab-btn.active {
      background: var(--tab-active-bg);
      border-color: var(--tab-active-border);
      color: var(--tab-active-text);
    }

    .form-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px 18px;
    }

    @media (max-width: 640px) {
      .form-grid, .tabs-grid { grid-template-columns: 1fr; }
      .callout-box { flex-direction: column; }
    }

    .field-group {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }

    .field-full {
      grid-column: 1 / -1;
    }

    .field-label {
      font-size: 13px;
      font-weight: 700;
      color: var(--text-primary);
    }

    .input-control {
      width: 100%;
      padding: 12px 14px;
      border-radius: 11px;
      border: 1px solid var(--border-subtle);
      background: var(--bg-input);
      color: var(--text-primary);
      font-size: 14px;
      outline: none;
    }

    .input-control:focus {
      border-color: var(--cyan);
    }

    .btn-emerald {
      width: 100%;
      padding: 13px 18px;
      border-radius: 11px;
      border: none;
      background: var(--emerald);
      color: #ffffff;
      font-size: 14.5px;
      font-weight: 700;
      cursor: pointer;
    }

    .btn-emerald:hover:not(:disabled) {
      background: var(--emerald-hover);
    }

    .btn-emerald:disabled {
      opacity: 0.65;
      cursor: not-allowed;
    }

    .btn-logout {
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid rgba(244, 63, 94, 0.45);
      background: rgba(244, 63, 94, 0.12);
      color: var(--rose);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .alert-err {
      padding: 12px 14px;
      border-radius: 10px;
      background: rgba(244, 63, 94, 0.14);
      border: 1px solid rgba(244, 63, 94, 0.45);
      color: var(--rose);
      font-size: 13px;
      font-weight: 500;
      margin-bottom: 16px;
    }

    .upload-zone {
      border: 1px dashed var(--border-subtle);
      background: var(--bg-input);
      border-radius: 11px;
      padding: 14px;
    }

    .slip-preview-img {
      display: none;
      max-height: 160px;
      margin-top: 10px;
      border-radius: 8px;
      object-fit: contain;
    }

    .pass-card {
      margin-top: 20px;
      padding: 20px;
      border-radius: 14px;
      background: var(--bg-input);
      border: 1px solid rgba(5, 196, 137, 0.4);
    }

    .details-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px 14px;
      margin-top: 14px;
    }

    @media (max-width: 640px) {
      .details-grid { grid-template-columns: 1fr; }
    }

    .detail-item span {
      display: block;
      font-size: 11px;
      color: var(--text-muted);
      text-transform: uppercase;
    }

    .detail-item strong {
      font-size: 13.5px;
      color: var(--text-primary);
    }

    .portal-footer {
      margin-top: 24px;
      padding-top: 14px;
      border-top: 1px solid var(--border-subtle);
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
      padding: 0;
      color: var(--cyan);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  `;
  document.head.appendChild(style);
}

function applyTheme(mode) {
  document.body.classList.toggle("theme-light", mode === "light");
}

function toggleTheme() {
  themeMode = themeMode === "dark" ? "light" : "dark";
  localStorage.setItem("c2sh_theme_mode", themeMode);
  applyTheme(themeMode);
  const btn = document.getElementById("theme-toggle-btn");
  if (btn) {
    btn.textContent = themeMode === "dark" ? "☀ Light Mode" : "🌙 Dark Mode";
  }
}

function loadImageWithFallback(candidates, onSuccess, onFail) {
  let idx = 0;
  function tryNext() {
    if (idx >= candidates.length) {
      if (onFail) onFail();
      return;
    }
    const img = new Image();
    img.onload = () => onSuccess(img, candidates[idx]);
    img.onerror = () => {
      idx += 1;
      tryNext();
    };
    img.src = candidates[idx];
  }
  tryNext();
}

function attachFallbackToDomImages() {
  document.querySelectorAll("img[data-candidates]").forEach((imgEl) => {
    const raw = imgEl.getAttribute("data-candidates") || "";
    const candidates = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!candidates.length) return;

    let idx = 0;
    imgEl.src = candidates[0];

    imgEl.onerror = () => {
      idx += 1;
      if (idx < candidates.length) {
        imgEl.src = candidates[idx];
      } else {
        const fallbackSelector = imgEl.getAttribute("data-fallback");
        imgEl.style.display = "none";
        if (fallbackSelector) {
          const fb = document.querySelector(fallbackSelector);
          if (fb) fb.style.display = fb.dataset.display || "grid";
        }
      }
    };
  });
}

function compressImageToDataUrl(file, maxWidth = 800, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function downloadTicketCard() {
  if (!generatedTicket || !qrImageData) return;

  const canvas = document.createElement("canvas");
  canvas.width = 680;
  canvas.height = 880;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#040811";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 24, 632, 832);

  ctx.fillStyle = "#22d3ee";
  ctx.font = "bold 22px monospace";
  ctx.fillText("C²SH // HORIZON CAMPUS", 58, 76);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "15px sans-serif";
  ctx.fillText(`Event Ticket Pass • ${generatedTicket.ticketNumber}`, 58, 106);

  const qrImg = new Image();
  qrImg.onload = () => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(195, 136, 290, 290);
    ctx.drawImage(qrImg, 207, 148, 266, 266);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 17px sans-serif";
    const lines = [
      `Student Name  : ${generatedTicket.studentName}`,
      `Student ID    : ${generatedTicket.studentId}`,
      `Faculty       : ${generatedTicket.faculty}`,
      `Student Mail  : ${generatedTicket.studentMail}`,
      `Phone No      : ${generatedTicket.phoneNo}`,
      `Personal Mail : ${generatedTicket.personalMail}`,
    ];

    let y = 474;
    for (const line of lines) {
      ctx.fillText(line, 58, y);
      y += 44;
    }

    ctx.fillStyle = "#05c489";
    ctx.font = "bold 13px monospace";
    ctx.fillText("VERIFIED BY C²SH SECURITY GATE SYSTEM", 58, 804);

    function finalizeDownload() {
      const a = document.createElement("a");
      a.download = `C2SH-${generatedTicket.studentId}-${generatedTicket.ticketNumber}.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
    }

    loadImageWithFallback(
      LOGO_CANDIDATES,
      (logoImg) => {
        ctx.drawImage(logoImg, 556, 46, 66, 66);
        finalizeDownload();
      },
      finalizeDownload
    );
  };
  qrImg.src = qrImageData;
}

async function cleanupScanner() {
  if (scannerInstance) {
    try {
      await scannerInstance.clear();
    } catch {}
    scannerInstance = null;
  }
}

function initScanner() {
  const readerEl = document.getElementById("qr-reader");
  const resultEl = document.getElementById("scan-result");
  if (!readerEl || !resultEl) return;

  scannerInstance = new Html5QrcodeScanner(
    "qr-reader",
    { fps: 10, qrbox: { width: 250, height: 250 } },
    false
  );

  scannerInstance.render(
    async (decodedText) => {
      const now = Date.now();
      if (lastScanned.code === decodedText && now - lastScanned.time < 2500) {
        return;
      }
      lastScanned = { code: decodedText, time: now };
      await verifyCode(decodedText);
    },
    () => {}
  );
}

async function verifyCode(code) {
  const resultEl = document.getElementById("scan-result");
  if (!code || !code.trim() || !resultEl) return;

  resultEl.innerHTML = `<p style="color:var(--cyan);font-size:13px;">Verifying ticket against C²SH Firestore records...</p>`;
  try {
    const res = await fetch(`${API_BASE}/api/tickets/scan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-token": adminToken,
      },
      body: JSON.stringify({ ticketCode: code.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.status) {
      resultEl.innerHTML = `<div class="alert-err">${data.error || "Failed to verify the ticket."}</div>`;
      return;
    }

    const ok = data.status === "VERIFIED";
    const t = data.ticket;

    resultEl.innerHTML = `
      <div style="padding:18px;border-radius:14px;border:1.5px solid ${ok ? "rgba(5,196,137,0.55)" : "rgba(244,63,94,0.55)"};background:${ok ? "rgba(5,196,137,0.1)" : "rgba(244,63,94,0.1)"};">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
          <h3 style="margin:0;font-size:16px;color:${ok ? "#05c489" : "var(--rose)"};">
            ${ok ? "AUTO VERIFIED • ENTRY ALLOWED" : "ACCESS DENIED • " + (data.status || "INVALID")}
          </h3>
          <span style="font-size:12px;padding:4px 10px;border-radius:999px;background:var(--bg-input);border:1px solid var(--border-subtle);">
            ${t ? t.ticketNumber : "UNKNOWN"}
          </span>
        </div>
        <p style="margin:0 0 12px 0;font-size:13.5px;">${data.message || data.error || "Verification completed."}</p>
        ${
          t
            ? `
          <div class="details-grid">
            <div class="detail-item"><span>Student Name</span><strong>${t.studentName}</strong></div>
            <div class="detail-item"><span>Student ID</span><strong>${t.studentId}</strong></div>
            <div class="detail-item"><span>Faculty</span><strong>${t.faculty}</strong></div>
            <div class="detail-item"><span>Ticket Type</span><strong>${t.type}</strong></div>
            <div class="detail-item"><span>Student Mail</span><strong>${t.studentMail || "—"}</strong></div>
            <div class="detail-item"><span>Phone No</span><strong>${t.phoneNo || "—"}</strong></div>
          </div>
        `
            : ""
        }
      </div>
    `;
  } catch {
    resultEl.innerHTML = `<div class="alert-err">Unable to connect to the backend server.</div>`;
  }
}

async function render() {
  await cleanupScanner();
  injectStyles();
  applyTheme(themeMode);

  const isAdminView = viewMode !== "student";
  const showBrandHeader = themeMode === "dark" || viewMode === "admin_panel" || viewMode === "student";

  app.innerHTML = `
    <div id="campus-bg-wrap" class="bg-campus-layer">
      <img
        alt="Horizon Campus"
        class="bg-campus-img"
        data-candidates="${CAMPUS_CANDIDATES.join(",")}"
        data-fallback="#campus-bg-wrap"
        data-display="block"
      />
    </div>
    <div class="bg-scrim-layer"></div>
    <div class="bg-grid-layer"></div>

    <div class="page-shell">
      <main class="portal-card">
        <div class="top-utility">
          <button id="theme-toggle-btn" type="button" class="theme-btn">
            <span>${themeMode === "dark" ? "☀" : "🌗"}</span>
            <span>${themeMode === "dark" ? "Light Mode" : "Dark Mode"}</span>
          </button>

          <div style="display:flex;align-items:center;gap:8px;">
            <span class="console-badge">
              <span class="badge-dot"></span>
              ${isAdminView ? "ADMIN CONSOLE" : "STUDENT PASS"}
            </span>
            ${
              viewMode === "admin_panel" && adminToken
                ? `<button id="logout-btn" type="button" class="btn-logout">Logout</button>`
                : ""
            }
          </div>
        </div>

        ${
          showBrandHeader
            ? `
          <div class="brand-row">
            <div class="brand-left">
              <img
                alt="C²SH Logo"
                class="logo-box"
                data-candidates="${LOGO_CANDIDATES.join(",")}"
                data-fallback="#c2sh-logo-text"
                data-display="grid"
              />
              <div id="c2sh-logo-text" class="logo-box" style="display:none;">C²SH</div>
              <div>
                <div class="brand-kicker">HORIZON CAMPUS • COMMUNITY OF CYBERSECURITY</div>
                <h1 class="brand-title">Event Ticket Booking &amp; QR Pass System</h1>
              </div>
            </div>
          </div>
        `
            : ""
        }

        <section class="callout-box">
          <div>
            <h2 class="callout-title">
              ${
                isAdminView
                  ? "C²SH Gate Verification &amp; Physical Pass Management"
                  : "C²SH Event Pass Registration"
              }
            </h2>
            <p class="callout-sub">
              ${
                isAdminView
                  ? "Authenticated admin actions automatically lock scanned QR tickets in Firestore."
                  : "Register your student details and bank transfer slip to receive your instant QR pass."
              }
            </p>
          </div>
          <span class="role-pill">${isAdminView ? "ROLE: ADMIN" : "PASS: STUDENT"}</span>
        </section>

        <div id="msg-box"></div>
        <div id="main-content"></div>

        <footer class="portal-footer">
          <span>Community of Cybersecurity (C²SH) • Horizon Campus</span>
          ${
            isAdminView
              ? `<button id="back-student-btn" type="button" class="link-btn">← Back to Student Pass Form</button>`
              : `<button id="open-admin-btn" type="button" class="link-btn">Admin Console →</button>`
          }
        </footer>
      </main>
    </div>
  `;

  attachFallbackToDomImages();
  document.getElementById("theme-toggle-btn")?.addEventListener("click", toggleTheme);

  const msgBox = document.getElementById("msg-box");
  const mainContent = document.getElementById("main-content");

  document.getElementById("open-admin-btn")?.addEventListener("click", () => {
    viewMode = adminToken ? "admin_panel" : "admin_auth";
    render();
  });

  document.getElementById("back-student-btn")?.addEventListener("click", () => {
    viewMode = "student";
    render();
  });

  document.getElementById("logout-btn")?.addEventListener("click", () => {
    adminToken = "";
    currentAdmin = null;
    sessionStorage.removeItem("c2sh_admin_token");
    sessionStorage.removeItem("c2sh_admin_user");
    viewMode = "admin_auth";
    render();
  });

  // ADMIN LOGIN & CREATE ADMIN ACCOUNT
  if (viewMode === "admin_auth") {
    mainContent.innerHTML = `
      <div class="tabs-grid">
        <button id="auth-tab-login" type="button" class="tab-btn ${authSubTab === "login" ? "active" : ""}">Admin Login</button>
        <button id="auth-tab-register" type="button" class="tab-btn ${authSubTab === "register" ? "active" : ""}">Create Admin Account</button>
      </div>
      <div id="auth-form-box"></div>
    `;

    document.getElementById("auth-tab-login").onclick = () => {
      authSubTab = "login";
      render();
    };
    document.getElementById("auth-tab-register").onclick = () => {
      authSubTab = "register";
      render();
    };

    const formBox = document.getElementById("auth-form-box");

    if (authSubTab === "login") {
      formBox.innerHTML = `
        <form id="admin-login-form" class="form-grid">
          <div class="field-group field-full">
            <label class="field-label">Admin Email</label>
            <input name="email" type="email" class="input-control" placeholder="admin@c2sh.lk" required />
          </div>
          <div class="field-group field-full">
            <label class="field-label">Password</label>
            <input name="password" type="password" class="input-control" placeholder="Enter your password" required />
          </div>
          <div class="field-group field-full" style="margin-top:4px;">
            <button id="login-submit" type="submit" class="btn-emerald">Login to Admin Console</button>
          </div>
        </form>
      `;

      document.getElementById("admin-login-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        msgBox.innerHTML = "";
        const fd = new FormData(e.target);
        const btn = document.getElementById("login-submit");
        btn.disabled = true;
        btn.textContent = "Signing In...";

        try {
          const res = await fetch(`${API_BASE}/api/admin/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: fd.get("email"),
              password: fd.get("password"),
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            msgBox.innerHTML = `<div class="alert-err">${data.error || "Invalid admin credentials."}</div>`;
            return;
          }
          adminToken = data.token;
          currentAdmin = data.admin;
          sessionStorage.setItem("c2sh_admin_token", adminToken);
          sessionStorage.setItem("c2sh_admin_user", JSON.stringify(currentAdmin));
          viewMode = "admin_panel";
          render();
        } catch {
          msgBox.innerHTML = `<div class="alert-err">Unable to connect to the server while logging in.</div>`;
        } finally {
          btn.disabled = false;
          btn.textContent = "Login to Admin Console";
        }
      });
    } else {
      formBox.innerHTML = `
        <form id="admin-reg-form" class="form-grid">
          <div class="field-group">
            <label class="field-label">Full Name</label>
            <input name="name" class="input-control" placeholder="Member Name" required />
          </div>
          <div class="field-group">
            <label class="field-label">Admin Email</label>
            <input name="email" type="email" class="input-control" placeholder="member@c2sh.lk" required />
          </div>
          <div class="field-group">
            <label class="field-label">Password</label>
            <input name="password" type="password" class="input-control" placeholder="Min 6 characters" minlength="6" required />
          </div>
          <div class="field-group">
            <label class="field-label">C²SH Club Invite Code</label>
            <input name="inviteCode" class="input-control" placeholder="C2SH-XXX-XXX" required />
          </div>
          <div class="field-group field-full" style="margin-top:4px;">
            <button id="reg-admin-submit" type="submit" class="btn-emerald">Register Admin Account</button>
          </div>
        </form>
      `;

      document.getElementById("admin-reg-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        msgBox.innerHTML = "";
        const fd = new FormData(e.target);
        const btn = document.getElementById("reg-admin-submit");
        btn.disabled = true;
        btn.textContent = "Registering Account...";

        try {
          const res = await fetch(`${API_BASE}/api/admin/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: fd.get("name"),
              email: fd.get("email"),
              password: fd.get("password"),
              inviteCode: fd.get("inviteCode"),
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            msgBox.innerHTML = `<div class="alert-err">${data.error || "Failed to register admin account."}</div>`;
            return;
          }
          adminToken = data.token;
          currentAdmin = data.admin;
          sessionStorage.setItem("c2sh_admin_token", adminToken);
          sessionStorage.setItem("c2sh_admin_user", JSON.stringify(currentAdmin));
          viewMode = "admin_panel";
          render();
        } catch {
          msgBox.innerHTML = `<div class="alert-err">Unable to connect to the server while creating account.</div>`;
        } finally {
          btn.disabled = false;
          btn.textContent = "Register Admin Account";
        }
      });
    }
  }

  // ADMIN PANEL
  else if (viewMode === "admin_panel") {
    mainContent.innerHTML = `
      <div class="tabs-grid">
        <button id="atab-scan" type="button" class="tab-btn ${adminTab === "scan" ? "active" : ""}">Entrance Scanner</button>
        <button id="atab-phys" type="button" class="tab-btn ${adminTab === "physical" ? "active" : ""}">Physical QR Bulk</button>
      </div>
      <div id="admin-subcontent"></div>
    `;

    document.getElementById("atab-scan").onclick = () => {
      adminTab = "scan";
      render();
    };
    document.getElementById("atab-phys").onclick = () => {
      adminTab = "physical";
      render();
    };

    const sub = document.getElementById("admin-subcontent");

    if (adminTab === "scan") {
      sub.innerHTML = `
        <div class="form-grid" style="margin-bottom:16px;">
          <div class="field-group">
            <label class="field-label">Upload QR Image File</label>
            <div class="upload-zone">
              <input id="qr-file-input" type="file" accept="image/*" style="font-size:12.5px;width:100%;" />
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">Manual Ticket Code Lookup</label>
            <div style="display:flex;gap:8px;">
              <input id="manual-code-input" class="input-control" placeholder="Paste TKT-... code" />
              <button id="manual-verify-btn" type="button" class="btn-emerald" style="width:auto;padding:0 16px;">Verify</button>
            </div>
          </div>
        </div>
        <div id="qr-reader" style="margin-bottom:16px;"></div>
        <div id="scan-result"></div>
      `;

      document.getElementById("manual-verify-btn").onclick = () => {
        verifyCode(document.getElementById("manual-code-input").value);
      };

      document.getElementById("qr-file-input").addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const { Html5Qrcode } = await import("html5-qrcode");
        const tempScanner = new Html5Qrcode("qr-reader");
        try {
          const decodedText = await tempScanner.scanFile(file, true);
          await verifyCode(decodedText);
        } catch {
          document.getElementById("scan-result").innerHTML = `<div class="alert-err">Unable to read QR code from this image.</div>`;
        } finally {
          tempScanner.clear().catch(() => {});
        }
      });

      initScanner();
    } else {
      sub.innerHTML = `
        <form id="phys-form" class="form-grid">
          <div class="field-group field-full">
            <label class="field-label">How many Physical Ticket QRs to generate? (1 – 1000)</label>
            <input id="phys-count" type="number" min="1" max="1000" value="25" class="input-control" required />
          </div>
          <div class="field-group field-full" style="margin-top:4px;">
            <button id="phys-btn" type="submit" class="btn-emerald">Generate &amp; Download ZIP</button>
          </div>
        </form>
      `;

      document.getElementById("phys-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        msgBox.innerHTML = "";
        const count = Number(document.getElementById("phys-count").value);
        const btn = document.getElementById("phys-btn");
        btn.disabled = true;
        btn.textContent = "Generating ZIP...";

        try {
          const res = await fetch(`${API_BASE}/api/tickets/physical-bulk`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-admin-token": adminToken,
            },
            body: JSON.stringify({ count }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            msgBox.innerHTML = `<div class="alert-err">${err.error || "Failed to generate ZIP file."}</div>`;
            return;
          }
          const blob = await res.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `c2sh-physical-qr-${count}.zip`;
          a.click();
          window.URL.revokeObjectURL(url);
        } catch {
          msgBox.innerHTML = `<div class="alert-err">Error downloading ZIP file.</div>`;
        } finally {
          btn.disabled = false;
          btn.textContent = "Generate & Download ZIP";
        }
      });
    }
  }

  // STUDENT PASS FORM
  else if (viewMode === "student") {
    mainContent.innerHTML = `
      <form id="reg-form" class="form-grid">
        <div class="field-group">
          <label class="field-label">Student Name</label>
          <input name="studentName" class="input-control" placeholder="Full Name" required />
        </div>
        <div class="field-group">
          <label class="field-label">Student ID</label>
          <input name="studentId" class="input-control" placeholder="e.g. ITBNM-XXXX-XXXX" required />
        </div>
        <div class="field-group field-full">
          <label class="field-label">Faculty</label>
          <input name="faculty" class="input-control" placeholder="e.g. Faculty of Computing" required />
        </div>
        <div class="field-group">
          <label class="field-label">Student Mail</label>
          <input type="email" name="studentMail" class="input-control" placeholder="id@horizoncampus.edu.lk" required />
        </div>
        <div class="field-group">
          <label class="field-label">Phone No</label>
          <input name="phoneNo" class="input-control" placeholder="0771234567" required />
        </div>
        <div class="field-group field-full">
          <label class="field-label">Personal Mail</label>
          <input type="email" name="personalMail" class="input-control" placeholder="name@gmail.com" required />
        </div>
        <div class="field-group field-full">
          <label class="field-label">Bank Transfer Slip</label>
          <div class="upload-zone">
            <input id="slip-input" type="file" accept="image/*" required style="font-size:13px;" />
            <img id="slip-preview" class="slip-preview-img" />
          </div>
        </div>
        <div class="field-group field-full" style="margin-top:4px;">
          <button id="reg-submit" type="submit" class="btn-emerald">Generate Entry QR Pass</button>
        </div>
      </form>
      <div id="ticket-output"></div>
    `;

    document.getElementById("slip-input").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      slipDataUrl = await compressImageToDataUrl(file);
      const preview = document.getElementById("slip-preview");
      preview.src = slipDataUrl;
      preview.style.display = "block";
    });

    document.getElementById("reg-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      msgBox.innerHTML = "";
      const fd = new FormData(e.target);
      const payload = {
        studentName: fd.get("studentName"),
        faculty: fd.get("faculty"),
        studentId: fd.get("studentId"),
        studentMail: fd.get("studentMail"),
        phoneNo: fd.get("phoneNo"),
        personalMail: fd.get("personalMail"),
        slipUrl: slipDataUrl,
      };

      if (!payload.slipUrl) {
        msgBox.innerHTML = `<div class="alert-err">Please upload a bank transfer slip photo.</div>`;
        return;
      }

      const submitBtn = document.getElementById("reg-submit");
      submitBtn.disabled = true;
      submitBtn.textContent = "Generating Secure QR Pass...";

      try {
        const res = await fetch(`${API_BASE}/api/tickets/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          msgBox.innerHTML = `<div class="alert-err">${data.error || "Failed to generate pass."}</div>`;
        } else {
          generatedTicket = data.ticket;
          qrImageData = data.qrImage;

          document.getElementById("ticket-output").innerHTML = `
            <div class="pass-card">
              <div style="font-size:12px;color:#05c489;font-weight:700;">PASS ISSUED • ${generatedTicket.ticketNumber}</div>
              <div style="text-align:center;margin:16px 0;">
                <img src="${qrImageData}" alt="QR Code" style="width:200px;height:200px;background:#fff;padding:10px;border-radius:12px;" />
              </div>
              <div class="details-grid">
                <div class="detail-item"><span>Student Name</span><strong>${generatedTicket.studentName}</strong></div>
                <div class="detail-item"><span>Student ID</span><strong>${generatedTicket.studentId}</strong></div>
                <div class="detail-item"><span>Faculty</span><strong>${generatedTicket.faculty}</strong></div>
                <div class="detail-item"><span>Phone No</span><strong>${generatedTicket.phoneNo}</strong></div>
                <div class="detail-item"><span>Student Mail</span><strong>${generatedTicket.studentMail}</strong></div>
                <div class="detail-item"><span>Personal Mail</span><strong>${generatedTicket.personalMail}</strong></div>
              </div>
              <button id="download-btn" type="button" class="btn-emerald" style="margin-top:16px;">Download QR Ticket Card (PNG)</button>
            </div>
          `;
          document.getElementById("download-btn").onclick = downloadTicketCard;
        }
      } catch {
        msgBox.innerHTML = `<div class="alert-err">Unable to connect to the backend server.</div>`;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Generate Entry QR Pass";
      }
    });
  }
}

render();
