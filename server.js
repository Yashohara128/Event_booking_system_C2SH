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
applyTheme(themeMode);

const urlParams = new URLSearchParams(window.location.search);
let adminToken = sessionStorage.getItem("c2sh_admin_token") || "";
let currentAdmin = JSON.parse(sessionStorage.getItem("c2sh_admin_user") || "null");

let viewMode =
  urlParams.get("admin") === "1"
    ? adminToken
      ? "admin_panel"
      : "admin_auth"
    : "student"; // "student" | "admin_auth" | "admin_panel"

let adminTab = "scan"; // "scan" | "physical"

let generatedTicket = null;
let qrImageData = "";
let slipDataUrl = "";
let scannerInstance = null;
let lastScanned = { code: "", time: 0 };

function injectStyles() {
  if (document.getElementById("c2sh-old-design-styles")) return;
  const style = document.createElement("style");
  style.id = "c2sh-old-design-styles";
  style.textContent = `
    :root {
      --bg-void: #04070d;
      --bg-panel: rgba(10, 16, 29, 0.86);
      --bg-elevated: rgba(15, 23, 42, 0.9);
      --bg-input: #070c17;
      --bg-detail: rgba(4, 7, 13, 0.75);
      --bg-pass: linear-gradient(160deg, rgba(15, 23, 42, 0.95), rgba(7, 12, 23, 0.98));
      --bg-hero: linear-gradient(90deg, rgba(34, 211, 238, 0.07), rgba(16, 185, 129, 0.05));
      --border-subtle: rgba(148, 163, 184, 0.14);
      --border-glow: rgba(34, 211, 238, 0.35);
      --border-hero: rgba(34, 211, 238, 0.45);
      --cyan: #22d3ee;
      --accent-link: #38bdf8;
      --emerald: #10b981;
      --rose: #f43f5e;
      --text-primary: #f8fafc;
      --text-secondary: #94a3b8;
      --text-muted: #64748b;
      --campus-opacity: 0.98;
      --campus-filter: saturate(0.95) contrast(1.05);
      --scrim-gradient: linear-gradient(
        180deg,
        rgba(4, 7, 13, 0.55) 0%,
        rgba(7, 13, 25, 0.65) 55%,
        rgba(4, 7, 13, 0.55) 100%
      );
      --grid-overlay:
        radial-gradient(ellipse 80% 45% at 50% -10%, rgba(34, 211, 238, 0.14), transparent 70%),
        linear-gradient(to right, rgba(34, 211, 238, 0.035) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(34, 211, 238, 0.035) 1px, transparent 1px);
      --card-shadow:
        0 24px 60px rgba(0, 0, 0, 0.65),
        inset 0 1px 0 rgba(255, 255, 255, 0.05);
    }

    body.theme-light {
      --bg-void: #e2e8f0;
      --bg-panel: rgba(255, 255, 255, 0.86);
      --bg-elevated: rgba(248, 250, 252, 0.94);
      --bg-input: #f8fafc;
      --bg-detail: rgba(241, 245, 249, 0.9);
      --bg-pass: linear-gradient(160deg, rgba(255, 255, 255, 0.96), rgba(241, 245, 249, 0.96));
      --bg-hero: linear-gradient(90deg, rgba(2, 132, 199, 0.08), rgba(16, 185, 129, 0.08));
      --border-subtle: rgba(15, 23, 42, 0.14);
      --border-glow: rgba(2, 132, 199, 0.4);
      --border-hero: rgba(2, 132, 199, 0.45);
      --cyan: #0284c7;
      --accent-link: #0369a1;
      --emerald: #059669;
      --rose: #e11d48;
      --text-primary: #0f172a;
      --text-secondary: #334155;
      --text-muted: #64748b;
      --campus-opacity: 0.98;
      --campus-filter: saturate(0.85) contrast(1.02) brightness(1.08);
      --scrim-gradient: linear-gradient(
        180deg,
        rgba(241, 245, 249, 0.68) 0%,
        rgba(226, 232, 240, 0.74) 55%,
        rgba(203, 213, 225, 0.84) 100%
      );
      --grid-overlay:
        radial-gradient(ellipse 80% 45% at 50% -10%, rgba(2, 132, 199, 0.1), transparent 70%),
        linear-gradient(to right, rgba(15, 23, 42, 0.03) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(15, 23, 42, 0.03) 1px, transparent 1px);
      --card-shadow:
        0 20px 50px rgba(15, 23, 42, 0.14),
        inset 0 1px 0 rgba(255, 255, 255, 0.8);
    }

    *, *::before, *::after { box-sizing: border-box; }

    body {
      margin: 0;
      min-height: 100vh;
      font-family: "Inter", system-ui, -apple-system, sans-serif;
      background-color: var(--bg-void);
      color: var(--text-primary);
      position: relative;
      transition: background-color 0.25s ease, color 0.25s ease;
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
      opacity: var(--campus-opacity);
      filter: var(--campus-filter);
      transition: opacity 0.25s ease, filter 0.25s ease;
    }

    .bg-campus-scrim {
      position: fixed;
      inset: 0;
      z-index: 1;
      pointer-events: none;
      background: var(--scrim-gradient);
      transition: background 0.25s ease;
    }

    .bg-grid-layer {
      position: fixed;
      inset: 0;
      z-index: 2;
      pointer-events: none;
      background-image: var(--grid-overlay);
      background-size: 100% 100%, 36px 36px, 36px 36px;
    }

    .font-display { font-family: "Space Grotesk", sans-serif; }
    .font-mono-code { font-family: "JetBrains Mono", monospace; }

    .shell-wrap {
      position: relative;
      z-index: 10;
      min-height: 100vh;
      padding: 36px 16px 48px;
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    .main-card {
      width: 100%;
      max-width: 780px;
      background: var(--bg-panel);
      backdrop-filter: blur(16px);
      border: 1px solid var(--border-subtle);
      border-radius: 20px;
      padding: 28px;
      box-shadow: var(--card-shadow);
      transition: background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
    }

    @media (max-width: 640px) {
      .main-card { padding: 20px; border-radius: 16px; }
    }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      flex-wrap: wrap;
      padding-bottom: 20px;
      border-bottom: 1px solid var(--border-subtle);
    }

    .brand-lockup { display: flex; align-items: center; gap: 14px; }

    .header-logo-img {
      width: 75px;
      height: 75px;
      border-radius: 12px;
      object-fit: cover;
      border: 1px solid var(--border-glow);
      background: var(--bg-input);
      box-shadow: 0 0 24px rgba(34, 211, 238, 0.2);
      display: block;
    }

    .shield-badge {
      width: 48px;
      height: 48px;
      border-radius: 12px;
      background: linear-gradient(135deg, rgba(34, 211, 238, 0.18), rgba(16, 185, 129, 0.14));
      border: 1px solid var(--border-glow);
      display: grid;
      place-items: center;
      color: var(--cyan);
      font-family: "JetBrains Mono", monospace;
      font-weight: 700;
      font-size: 14px;
      box-shadow: 0 0 24px rgba(34, 211, 238, 0.16);
    }

    .header-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }

    .theme-toggle-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid var(--border-subtle);
      background: var(--bg-input);
      color: var(--text-primary);
      font-family: "JetBrains Mono", monospace;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: border-color 0.2s ease, background 0.2s ease, transform 0.15s ease;
    }

    .theme-toggle-btn:hover {
      border-color: var(--cyan);
      background: var(--bg-elevated);
      transform: translateY(-1px);
    }

    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 6px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      font-family: "JetBrains Mono", monospace;
      background: rgba(16, 185, 129, 0.12);
      color: var(--emerald);
      border: 1px solid rgba(16, 185, 129, 0.3);
    }

    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--emerald);
      box-shadow: 0 0 8px var(--emerald);
    }

    .hero-strip {
      margin-top: 20px;
      margin-bottom: 24px;
      padding: 16px 18px;
      border-radius: 14px;
      background: var(--bg-hero);
      border: 1px solid var(--border-hero);
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
    }

    .hero-title { font-size: 13.5px; font-weight: 600; color: var(--text-primary); }
    .hero-subtitle { font-size: 12px; color: var(--text-secondary); margin-top: 2px; }

    .role-badge {
      font-size: 11px;
      color: var(--cyan);
      background: rgba(34, 211, 238, 0.08);
      padding: 5px 10px;
      border-radius: 8px;
      border: 1px solid var(--border-hero);
    }

    .operator-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 12.5px;
      color: var(--text-secondary);
      margin-bottom: 16px;
      padding: 12px 14px;
      border-radius: 10px;
      background: var(--bg-input);
      border: 1px solid var(--border-subtle);
    }

    .form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }

    @media (max-width: 640px) { .form-grid { grid-template-columns: 1fr; } }

    .field-group { display: flex; flex-direction: column; gap: 6px; }
    .field-full { grid-column: 1 / -1; }

    .field-label {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-secondary);
      letter-spacing: 0.02em;
    }

    .input-control {
      width: 100%;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid var(--border-subtle);
      background: var(--bg-input);
      color: var(--text-primary);
      font-size: 14px;
      font-family: inherit;
      transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
    }

    .input-control:focus {
      outline: none;
      border-color: var(--cyan);
      box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.14);
    }

    .upload-zone {
      border: 1px dashed var(--border-glow);
      background: var(--bg-input);
      border-radius: 12px;
      padding: 16px;
      transition: border-color 0.2s ease, background 0.2s ease;
    }

    .upload-zone:hover { border-color: var(--cyan); background: var(--bg-elevated); }
    .file-input-control { font-size: 13px; color: var(--text-secondary); }

    .slip-preview-img {
      display: none;
      max-height: 170px;
      margin-top: 12px;
      border-radius: 10px;
      object-fit: contain;
      border: 1px solid var(--border-subtle);
    }

    .btn-primary {
      width: 100%;
      padding: 13px 18px;
      border-radius: 11px;
      border: none;
      background: linear-gradient(135deg, #22d3ee 0%, #10b981 100%);
      color: #031018;
      font-weight: 700;
      font-size: 14px;
      letter-spacing: 0.02em;
      cursor: pointer;
      transition: transform 0.15s ease, filter 0.2s ease, box-shadow 0.2s ease;
      box-shadow: 0 8px 24px rgba(16, 185, 129, 0.22);
    }

    .btn-primary:hover { filter: brightness(1.06); transform: translateY(-1px); }
    .btn-primary:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

    .btn-logout {
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid rgba(244, 63, 94, 0.4);
      background: rgba(244, 63, 94, 0.12);
      color: var(--rose);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .seg-tabs {
      display: flex;
      gap: 8px;
      padding: 5px;
      border-radius: 12px;
      background: var(--bg-input);
      border: 1px solid var(--border-subtle);
      margin-bottom: 20px;
    }

    .seg-btn {
      flex: 1;
      padding: 10px 12px;
      border-radius: 8px;
      border: none;
      background: transparent;
      color: var(--text-secondary);
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
      transition: all 0.18s ease;
    }

    .seg-btn.active {
      background: rgba(34, 211, 238, 0.16);
      color: var(--cyan);
      box-shadow: inset 0 0 0 1px var(--border-glow);
    }

    .pass-preview {
      margin-top: 24px;
      padding: 24px;
      border-radius: 16px;
      background: var(--bg-pass);
      border: 1px solid rgba(16, 185, 129, 0.38);
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.22);
    }

    .details-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px 16px;
      background: var(--bg-detail);
      border: 1px solid var(--border-subtle);
      border-radius: 12px;
      padding: 16px;
      margin-top: 16px;
    }

    @media (max-width: 640px) { .details-grid { grid-template-columns: 1fr; } }

    .detail-item span {
      display: block;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--text-muted);
    }

    .detail-item strong {
      font-size: 13.5px;
      color: var(--text-primary);
      word-break: break-word;
    }

    .alert-err {
      padding: 12px 14px;
      border-radius: 10px;
      background: rgba(244, 63, 94, 0.12);
      border: 1px solid rgba(244, 63, 94, 0.45);
      color: var(--rose);
      font-size: 13.5px;
      font-weight: 500;
      margin-bottom: 16px;
    }

    .footer-bar {
      margin-top: 28px;
      padding-top: 16px;
      border-top: 1px solid var(--border-subtle);
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 12px;
      color: var(--text-muted);
    }

    .link-subtle {
      background: none;
      border: none;
      padding: 0;
      color: var(--text-muted);
      font-size: 12px;
      cursor: pointer;
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .link-subtle:hover { color: var(--cyan); }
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
          if (fb) fb.style.display = fb.dataset.display || "block";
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

  ctx.fillStyle = "#04070d";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(24, 24, 632, 832);

  ctx.fillStyle = "#0b1220";
  ctx.fillRect(27, 27, 626, 826);

  ctx.fillStyle = "#22d3ee";
  ctx.font = "bold 22px 'JetBrains Mono', monospace";
  ctx.fillText("C²SH // HORIZON CAMPUS", 58, 76);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "500 15px Inter, sans-serif";
  ctx.fillText(`Event Ticket Booking Portal  •  ${generatedTicket.ticketNumber}`, 58, 106);

  const qrImg = new Image();
  qrImg.onload = () => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(195, 136, 290, 290);
    ctx.drawImage(qrImg, 207, 148, 266, 266);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "600 17px Inter, sans-serif";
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

    ctx.fillStyle = "#10b981";
    ctx.font = "bold 13px 'JetBrains Mono', monospace";
    ctx.fillText("AUTO-VERIFIED BY C²SH SECURITY GATE SYSTEM", 58, 804);

    function finalizeDownload() {
      const a = document.createElement("a");
      a.download = `C2SH-${generatedTicket.studentId}-${generatedTicket.ticketNumber}.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
    }

    loadImageWithFallback(
      LOGO_CANDIDATES,
      (logoImg) => {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(556, 46, 66, 66, 12);
        ctx.clip();
        ctx.drawImage(logoImg, 556, 46, 66, 66);
        ctx.restore();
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

  resultEl.innerHTML = `<p class="font-mono-code" style="color:var(--cyan);font-size:13px;">Verifying ticket against C²SH Firestore records...</p>`;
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
      <div style="padding:20px;border-radius:14px;border:1.5px solid ${ok ? "rgba(16,185,129,0.55)" : "rgba(244,63,94,0.55)"};background:${ok ? "rgba(16,185,129,0.1)" : "rgba(244,63,94,0.1)"};">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
          <h3 class="font-display" style="margin:0;font-size:17px;color:${ok ? "var(--emerald)" : "var(--rose)"};">
            ${ok ? "AUTO VERIFIED • ENTRY ALLOWED" : "ACCESS DENIED • " + (data.status || "INVALID")}
          </h3>
          <span class="font-mono-code" style="font-size:12px;padding:4px 10px;border-radius:999px;background:var(--bg-input);border:1px solid var(--border-subtle);color:var(--text-secondary);">
            ${t ? t.ticketNumber : "UNKNOWN"}
          </span>
        </div>
        <p style="margin:0 0 14px 0;font-size:14px;color:var(--text-primary);">${data.message || data.error || "Verification completed."}</p>
        ${
          t
            ? `
          <div class="details-grid" style="margin-top:0;">
            <div class="detail-item"><span>Student Name</span><strong>${t.studentName}</strong></div>
            <div class="detail-item"><span>Student ID</span><strong>${t.studentId}</strong></div>
            <div class="detail-item"><span>Faculty</span><strong>${t.faculty}</strong></div>
            <div class="detail-item"><span>Ticket Type</span><strong style="text-transform:uppercase;">${t.type}</strong></div>
            <div class="detail-item"><span>Student Mail</span><strong>${t.studentMail || "—"}</strong></div>
            <div class="detail-item"><span>Phone No</span><strong>${t.phoneNo || "—"}</strong></div>
            <div class="detail-item field-full"><span>Personal Mail</span><strong>${t.personalMail || "—"}</strong></div>
          </div>
        `
            : ""
        }
      </div>
    `;
  } catch {
    resultEl.innerHTML = `<div class="alert-err">Unable to connect to the server to verify the ticket.</div>`;
  }
}

async function render() {
  await cleanupScanner();
  injectStyles();
  applyTheme(themeMode);

  const isAdminView = viewMode !== "student";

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
    <div class="bg-campus-scrim"></div>
    <div class="bg-grid-layer"></div>

    <div class="shell-wrap">
      <div class="main-card">
        <header class="topbar">
          <div class="brand-lockup">
            <img
              id="header-c2sh-logo"
              alt="C²SH Logo"
              class="header-logo-img"
              data-candidates="${LOGO_CANDIDATES.join(",")}"
              data-fallback="#header-c2sh-fallback"
              data-display="grid"
            />
            <div id="header-c2sh-fallback" class="shield-badge" data-display="grid" style="display:none;">C²SH</div>
            <div>
              <div class="font-mono-code" style="font-size:11px;color:var(--cyan);letter-spacing:0.1em;font-weight:600;">
                HORIZON CAMPUS • COMMUNITY OF CYBERSECURITY
              </div>
              <h1 class="font-display" style="margin:2px 0 0 0;font-size:21px;font-weight:700;">
                Event Ticket Booking & QR Pass System
              </h1>
            </div>
          </div>

          <div class="header-actions">
            <button id="theme-toggle-btn" type="button" class="theme-toggle-btn" title="Switch Dark / Light Mode">
              ${themeMode === "dark" ? "☀ Light Mode" : "🌙 Dark Mode"}
            </button>

            <div class="status-pill">
              <span class="status-dot"></span>
              ${isAdminView ? "Admin Console" : "Auto-QR Active"}
            </div>
            ${
              viewMode === "admin_panel" && adminToken
                ? `<button id="logout-btn" type="button" class="btn-logout">Logout</button>`
                : ""
            }
          </div>
        </header>

        <div class="hero-strip">
          <div>
            <div class="hero-title">
              ${
                isAdminView
                  ? "C²SH Gate Verification & Physical Pass Management"
                  : "Register your student details & bank transfer slip to receive your instant QR pass."
              }
            </div>
            <div class="hero-subtitle">
              ${
                isAdminView
                  ? "Authenticated admin actions automatically lock scanned QR tickets in Firestore."
                  : "Single-use QR verification is handled automatically at the entrance."
              }
            </div>
          </div>
          <span class="font-mono-code role-badge">
            ${isAdminView ? "ROLE: ADMIN" : "PASS: STUDENT"}
          </span>
        </div>

        <div id="msg-box"></div>
        <div id="main-content"></div>

        <footer class="footer-bar">
          <span>Community of Cybersecurity (C²SH) • Horizon Campus</span>
          ${
            viewMode === "student"
              ? `<button id="open-admin-btn" type="button" class="link-subtle">Admin Team Portal</button>`
              : `<button id="back-student-btn" type="button" class="link-subtle" style="color:var(--accent-link);">← Back to Student Pass Form</button>`
          }
        </footer>
      </div>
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

  if (viewMode === "student") {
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
          <input type="email" name="studentMail" class="input-control" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required />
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
            <input id="slip-input" type="file" accept="image/*" required class="file-input-control" />
            <img id="slip-preview" class="slip-preview-img" />
          </div>
        </div>

        <div class="field-full" style="margin-top:4px;">
          <button id="reg-submit" type="submit" class="btn-primary">Generate Entry QR Pass</button>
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
        msgBox.innerHTML = `<div class="alert-err">Please upload a bank transfer slip.</div>`;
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
            <div class="pass-preview">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
                <span class="font-mono-code" style="font-size:12px;color:var(--emerald);font-weight:700;">
                  PASS ISSUED • ${generatedTicket.ticketNumber}
                </span>
                <span style="font-size:12px;color:var(--text-secondary);">C²SH Event Pass</span>
              </div>

              <div style="text-align:center;margin:18px 0;">
                <img src="${qrImageData}" alt="QR Code" style="width:210px;height:210px;background:#fff;padding:10px;border-radius:14px;display:inline-block;" />
              </div>

              <div class="details-grid">
                <div class="detail-item"><span>Student Name</span><strong>${generatedTicket.studentName}</strong></div>
                <div class="detail-item"><span>Student ID</span><strong>${generatedTicket.studentId}</strong></div>
                <div class="detail-item"><span>Faculty</span><strong>${generatedTicket.faculty}</strong></div>
                <div class="detail-item"><span>Phone No</span><strong>${generatedTicket.phoneNo}</strong></div>
                <div class="detail-item"><span>Student Mail</span><strong>${generatedTicket.studentMail}</strong></div>
                <div class="detail-item"><span>Personal Mail</span><strong>${generatedTicket.personalMail}</strong></div>
              </div>

              <button id="download-btn" type="button" class="btn-primary" style="margin-top:18px;">
                Download QR Ticket Card (PNG)
              </button>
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
  } else if (viewMode === "admin_auth") {
    mainContent.innerHTML = `
      <div class="operator-bar" style="margin-bottom:18px;">
        <span>C²SH Gate Team Access</span>
        <span class="font-mono-code" style="color:var(--cyan);font-size:11.5px;">APPROVED TEAM EMAILS ONLY</span>
      </div>

      <form id="admin-login-form" class="form-grid">
        <div class="field-group field-full">
          <label class="field-label">Admin Email</label>
          <input name="email" type="email" class="input-control" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required />
        </div>
        <div class="field-group field-full">
          <label class="field-label">Password</label>
          <input name="password" type="password" class="input-control" placeholder="Enter your password" required />
        </div>
        <div class="field-group field-full" style="margin-top:4px;">
          <button type="submit" class="btn-primary">Login to Scanner Console</button>
        </div>
      </form>
    `;

    document.getElementById("admin-login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      msgBox.innerHTML = "";
      const fd = new FormData(e.target);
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
      }
    });
  } else if (viewMode === "admin_panel") {
    mainContent.innerHTML = `
      <div class="operator-bar">
        <span>Operator: <strong style="color:var(--emerald);">${currentAdmin?.name || "C²SH Admin"}</strong></span>
        <span class="font-mono-code" style="color:var(--cyan);font-size:11.5px;">${currentAdmin?.email || ""}</span>
      </div>

      <div class="seg-tabs">
        <button id="atab-scan" type="button" class="seg-btn ${adminTab === "scan" ? "active" : ""}">Entrance Scanner</button>
        <button id="atab-phys" type="button" class="seg-btn ${adminTab === "physical" ? "active" : ""}">Physical QR Bulk</button>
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
            <label class="field-label">Scan QR Image File</label>
            <div class="upload-zone" style="padding:12px;">
              <input id="qr-file-input" type="file" accept="image/*" class="file-input-control" style="font-size:12.5px;width:100%;" />
            </div>
          </div>

          <div class="field-group">
            <label class="field-label">Manual Ticket Code Lookup</label>
            <div style="display:flex;gap:8px;">
              <input id="manual-code-input" class="input-control" placeholder="Paste TKT-... code" />
              <button id="manual-verify-btn" type="button" class="btn-primary" style="width:auto;padding:0 16px;">Verify</button>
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
          document.getElementById("scan-result").innerHTML = `<div class="alert-err">Unable to read QR code from the selected image.</div>`;
        } finally {
          tempScanner.clear().catch(() => {});
        }
      });

      initScanner();
    } else {
      sub.innerHTML = `
        <form id="phys-form" class="form-grid">
          <div class="field-group field-full">
            <label class="field-label">Number of Physical Ticket QRs to Generate (1 – 1000)</label>
            <input id="phys-count" type="number" min="1" max="1000" value="25" class="input-control" required />
          </div>
          <div class="field-group field-full" style="margin-top:4px;">
            <button id="phys-btn" type="submit" class="btn-primary">Generate & Download ZIP</button>
          </div>
        </form>
      `;

      document.getElementById("phys-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        msgBox.innerHTML = "";
        const count = Number(document.getElementById("phys-count").value);
        const btn = document.getElementById("phys-btn");
        btn.disabled = true;
        btn.textContent = "Generating ZIP Archive...";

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
            msgBox.innerHTML = `<div class="alert-err">${err.error || "Failed to generate ZIP archive."}</div>`;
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
          msgBox.innerHTML = `<div class="alert-err">Error downloading ZIP archive.</div>`;
        } finally {
          btn.disabled = false;
          btn.textContent = "Generate & Download ZIP";
        }
      });
    }
  }
}

render();
