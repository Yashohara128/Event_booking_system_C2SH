import "./style.css";
import { Html5QrcodeScanner } from "html5-qrcode";
import logoUrl from "./assets/c2sh-logo.jpg";
import campusUrl from "./assets/campus.jpeg";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const app = document.querySelector("#app");
const LOGO_CANDIDATES = [logoUrl];
const CAMPUS_CANDIDATES = [campusUrl];

const PAYMENT_DETAILS = {
  bankName: "People's Bank",
  accountNumber: "003200150114024",
  accountName: "R K D V RAJAPAKSHA",
  branch: "Kandy Branch",
  amount: "Rs. 100.00",
};

const ICONS = {
  card: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  shield: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  bank: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/></svg>',
};

let themeMode = localStorage.getItem("c2sh_theme_mode") || "dark";
applyTheme(themeMode);
const urlParams = new URLSearchParams(window.location.search);
let adminToken = sessionStorage.getItem("c2sh_admin_token") || "";
let currentAdmin = JSON.parse(sessionStorage.getItem("c2sh_admin_user") || "null");
let viewMode = urlParams.get("admin") === "1" ? (adminToken ? "admin_panel" : "admin_auth") : "student";
let authSubTab = "register";
let resetStep = "request";
let resetAdminEmail = "";
let adminTab = "scan";
let generatedTicket = null;
let qrImageData = "";
let slipDataUrl = "";
let slipFileName = "";
let slipMimeType = "";
let scannerInstance = null;
let lastScanned = { code: "", time: 0 };
let pendingList = [];
let scannerLocked = false;
let paymentMode = "online";

let seasonalInterval = null;
function getCurrentSeason() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  if (month === 12) return "christmas";
  if (month === 1 && day <= 2) return "newyear";
  if (month === 10) return "halloween";
  if (month === 2 && day >= 10 && day <= 15) return "valentine";
  if (month === 4) return "sinhala-new-year";
  return "none";
}
function createFallingDot(layer, color, minSize, maxSize, minDuration, maxDuration) {
  if (layer.children.length > 60) return;
  const el = document.createElement("div");
  el.className = "season-flake";
  el.style.left = Math.random() * 100 + "vw";
  el.style.width = (minSize + Math.random() * (maxSize - minSize)) + "px";
  el.style.height = el.style.width;
  el.style.background = color;
  el.style.borderRadius = "50%";
  el.style.opacity = "0.7";
  el.style.animationDuration = (minDuration + Math.random() * (maxDuration - minDuration)) + "s";
  layer.appendChild(el);
  setTimeout(() => el.remove(), 11000);
}
function startSeasonalEffect() {
  const old = document.getElementById("seasonal-layer");
  if (old) old.remove();
  if (seasonalInterval) clearInterval(seasonalInterval);
  const season = getCurrentSeason();
  if (season === "none") return;
  const layer = document.createElement("div");
  layer.id = "seasonal-layer";
  document.body.appendChild(layer);
  if (season === "christmas") {
    seasonalInterval = setInterval(() => { createFallingDot(layer, "#ffffff", 4, 10, 6, 12); }, 450);
  }
  if (season === "newyear") {
    seasonalInterval = setInterval(() => {
      const colors = ["#ff004c", "#ffd700", "#00e5ff", "#7cff00", "#ff8c00"];
      const x = Math.random() * 90 + 5; const y = Math.random() * 40 + 5;
      for (let i = 0; i < 14; i++) {
        const p = document.createElement("div"); p.className = "season-firework";
        p.style.left = x + "vw"; p.style.top = y + "vh";
        p.style.background = colors[Math.floor(Math.random() * colors.length)];
        p.style.setProperty("--tx", (Math.random() * 120 - 60) + "px");
        p.style.setProperty("--ty", (Math.random() * 120 - 60) + "px");
        layer.appendChild(p); setTimeout(() => p.remove(), 1300);
      }
    }, 1500);
  }
  if (season === "halloween") {
    seasonalInterval = setInterval(() => { createFallingDot(layer, "#f59e0b", 5, 10, 6, 11); }, 600);
  }
  if (season === "valentine") {
    seasonalInterval = setInterval(() => { createFallingDot(layer, "#f43f5e", 5, 9, 6, 10); }, 600);
  }
  if (season === "sinhala-new-year") {
    seasonalInterval = setInterval(() => { createFallingDot(layer, "#fbbf24", 5, 9, 6, 10); }, 600);
  }
}
function applyTheme(mode) { document.body.classList.toggle("theme-light", mode === "light"); }
function toggleTheme() {
  themeMode = themeMode === "dark" ? "light" : "dark";
  localStorage.setItem("c2sh_theme_mode", themeMode); applyTheme(themeMode);
  const btn = document.getElementById("theme-toggle-btn");
  if (btn) btn.textContent = themeMode === "dark" ? "Light Mode" : "Dark Mode";
}
function loadImageWithFallback(candidates, onSuccess, onFail) {
  let idx = 0;
  function tryNext() {
    if (idx >= candidates.length) { if (onFail) onFail(); return; }
    const img = new Image(); img.crossOrigin = "anonymous";
    img.onload = () => onSuccess(img, candidates[idx]);
    img.onerror = () => { idx += 1; tryNext(); };
    img.src = candidates[idx];
  }
  tryNext();
}
function attachFallbackToDomImages() {
  document.querySelectorAll("img[data-candidates]").forEach((imgEl) => {
    const raw = imgEl.getAttribute("data-candidates") || "";
    const candidates = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!candidates.length) return;
    let idx = 0; imgEl.src = candidates[0];
    imgEl.onerror = () => {
      idx += 1;
      if (idx < candidates.length) imgEl.src = candidates[idx];
      else {
        const fallbackSelector = imgEl.getAttribute("data-fallback");
        imgEl.style.display = "none";
        if (fallbackSelector) { const fb = document.querySelector(fallbackSelector); if (fb) fb.style.display = fb.dataset.display || "grid"; }
      }
    };
  });
}
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result); reader.onerror = reject; reader.readAsDataURL(file);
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
        canvas.width = img.width * scale; canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d"); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject; img.src = e.target.result;
    };
    reader.onerror = reject; reader.readAsDataURL(file);
  });
}
async function handleSlipFileSelection(file) {
  if (!file) return { dataUrl: "", mimeType: "image/jpeg", fileName: "" };
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (isPdf) { const dataUrl = await readFileAsDataUrl(file); return { dataUrl, mimeType: "application/pdf", fileName: file.name }; }
  const dataUrl = await compressImageToDataUrl(file);
  return { dataUrl, mimeType: "image/jpeg", fileName: file.name };
}
async function copyTicketNo(ticketNumber, btnEl) {
  try { await navigator.clipboard.writeText(ticketNumber); } catch {
    const ta = document.createElement("textarea"); ta.value = ticketNumber; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove();
  }
  if (btnEl) { const old = btnEl.innerHTML; btnEl.innerHTML = "Copied!"; setTimeout(() => { btnEl.innerHTML = old; }, 2000); }
  const checkInput = document.getElementById("check-ticket-input");
  if (checkInput) checkInput.value = ticketNumber;
}
function downloadTicketCard() {
  if (!generatedTicket || !qrImageData) return;
  const canvas = document.createElement("canvas"); canvas.width = 680; canvas.height = 880;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#04070d"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 2.5; ctx.strokeRect(24, 24, 632, 832);
  ctx.fillStyle = "#0b1220"; ctx.fillRect(27, 27, 626, 826);
  ctx.fillStyle = "#22d3ee"; ctx.font = "bold 22px 'JetBrains Mono', monospace"; ctx.fillText("C²SH // HORIZON CAMPUS", 58, 76);
  ctx.fillStyle = "#94a3b8"; ctx.font = "500 15px Inter, sans-serif";
  ctx.fillText(`Event Ticket Booking Portal  •  ${generatedTicket.ticketNumber}`, 58, 106);
  const qrImg = new Image();
  qrImg.onload = () => {
    ctx.fillStyle = "#ffffff"; ctx.fillRect(195, 136, 290, 290); ctx.drawImage(qrImg, 207, 148, 266, 266);
    ctx.fillStyle = "#f8fafc"; ctx.font = "600 17px Inter, sans-serif";
    const lines = [`Student Name  : ${generatedTicket.studentName}`, `Student ID    : ${generatedTicket.studentId}`, `Faculty       : ${generatedTicket.faculty}`, `Student Mail  : ${generatedTicket.studentMail}`, `Phone No      : ${generatedTicket.phoneNo}`, `Personal Mail : ${generatedTicket.personalMail}`];
    let y = 474; for (const line of lines) { ctx.fillText(line, 58, y); y += 44; }
    ctx.fillStyle = "#10b981"; ctx.font = "bold 13px 'JetBrains Mono', monospace"; ctx.fillText("AUTO-VERIFIED BY C²SH SECURITY GATE SYSTEM", 58, 804);
    function finalizeDownload() {
      const a = document.createElement("a"); a.download = `C2SH-${generatedTicket.studentId}-${generatedTicket.ticketNumber}.png`; a.href = canvas.toDataURL("image/png"); a.click();
    }
    loadImageWithFallback(LOGO_CANDIDATES, (logoImg) => {
      ctx.save(); ctx.beginPath(); ctx.roundRect(556, 46, 66, 66, 12); ctx.clip(); ctx.drawImage(logoImg, 556, 46, 66, 66); ctx.restore(); finalizeDownload();
    }, finalizeDownload);
  };
  qrImg.src = qrImageData;
}
async function cleanupScanner() { if (scannerInstance) { try { await scannerInstance.clear(); } catch {} scannerInstance = null; } }
function initScanner() {
  const readerEl = document.getElementById("qr-reader"); const resultEl = document.getElementById("scan-result");
  if (!readerEl || !resultEl) return; if (scannerInstance) return; scannerLocked = false;
  scannerInstance = new Html5QrcodeScanner("qr-reader", { fps: 10, qrbox: { width: 250, height: 250 } }, false);
  scannerInstance.render(async (decodedText) => {
    if (scannerLocked) return; const now = Date.now();
    if (lastScanned.code === decodedText && now - lastScanned.time < 5000) return;
    lastScanned = { code: decodedText, time: now }; await verifyCode(decodedText);
  }, () => {});
}
async function verifyCode(code) {
  const resultEl = document.getElementById("scan-result");
  if (!code || !code.trim() || !resultEl) return; if (scannerLocked) return;
  resultEl.innerHTML = `<p class="font-mono-code" style="color:var(--cyan);font-size:13px;">Verifying ticket...</p>`;
  try {
    const res = await fetch(`${API_BASE}/api/tickets/scan`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ ticketCode: code.trim() }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !data.status) { resultEl.innerHTML = `<div class="alert-err">${data.error || "Failed to verify."}</div>`; return; }
    const ok = data.status === "VERIFIED"; const t = data.ticket;
    if (ok) { scannerLocked = true; await cleanupScanner(); } else { scannerLocked = true; setTimeout(() => { scannerLocked = false; }, 5000); }
    resultEl.innerHTML = `
      <div style="padding:20px;border-radius:14px;border:1.5px solid ${ok ? "rgba(16,185,129,0.55)" : "rgba(244,63,94,0.55)"};background:${ok ? "rgba(16,185,129,0.1)" : "rgba(244,63,94,0.1)"};">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
          <h3 class="font-display" style="margin:0;font-size:17px;color:${ok ? "var(--emerald)" : "var(--rose)"};">${ok ? "ENTRY ALLOWED • VERIFIED" : "ACCESS DENIED • " + (data.status || "INVALID")}</h3>
          <span class="font-mono-code" style="font-size:12px;padding:4px 10px;border-radius:999px;background:var(--bg-input);border:1px solid var(--border-subtle);color:var(--text-secondary);">${t ? t.ticketNumber : "UNKNOWN"}</span>
        </div>
        <p style="margin:0 0 14px 0;font-size:14px;color:var(--text-primary);">${data.message || data.error || "Verification completed."}</p>
        ${t ? `<div class="details-grid"><div class="detail-item"><span>Student Name</span><strong>${t.studentName}</strong></div><div class="detail-item"><span>Student ID</span><strong>${t.studentId}</strong></div><div class="detail-item"><span>Faculty</span><strong>${t.faculty}</strong></div><div class="detail-item"><span>Ticket Type</span><strong style="text-transform:uppercase;">${t.type}</strong></div><div class="detail-item"><span>Student Mail</span><strong>${t.studentMail || "—"}</strong></div><div class="detail-item"><span>Phone No</span><strong>${t.phoneNo || "—"}</strong></div><div class="detail-item field-full"><span>Personal Mail</span><strong>${t.personalMail || "—"}</strong></div></div>` : ""}
        <button id="scan-next-btn" type="button" class="btn-primary" style="margin-top:16px;">Scan Next Ticket</button>
      </div>`;
    document.getElementById("scan-next-btn")?.addEventListener("click", async () => { resultEl.innerHTML = ""; lastScanned = { code: "", time: 0 }; scannerLocked = false; await cleanupScanner(); initScanner(); });
  } catch { scannerLocked = false; resultEl.innerHTML = `<div class="alert-err">Unable to connect to server.</div>`; }
}
async function loadPending() {
  const listEl = document.getElementById("pending-list"); if (!listEl) return;
  listEl.innerHTML = `<p>Loading pending slips...</p>`;
  try {
    const res = await fetch(`${API_BASE}/api/admin/pending`, { headers: { "x-admin-token": adminToken } });
    const data = await res.json().catch(() => []); pendingList = Array.isArray(data) ? data : [];
    if (!pendingList.length) { listEl.innerHTML = `<p>No pending slips. All clear!</p>`; return; }
    listEl.innerHTML = pendingList.map((t) => `
      <div style="border:1.5px solid var(--border-subtle);padding:16px;border-radius:14px;margin-bottom:14px;background:var(--bg-input);">
        <p style="margin:0;overflow-wrap:anywhere;"><b>${t.studentName}</b> - ${t.studentId} - ${t.faculty}</p>
        <p style="font-size:13px;color:var(--text-secondary);margin:4px 0;overflow-wrap:anywhere;">Ticket: ${t.ticketNumber} | Phone: ${t.phoneNo} | Mail: ${t.studentMail} | Slip: ${t.slipFileName || ""}</p>
        ${t.slipMimeType === "application/pdf" ? `<a href="${t.slipUrl}" target="_blank" style="color:var(--cyan);">Open Slip PDF</a>` : `<img src="${t.slipUrl}" style="width:100%;max-width:420px;border-radius:10px;margin-top:8px;border:1px solid var(--border-subtle);" />`}
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
          <button data-approve="${t.ticketNumber}" type="button" class="btn-primary" style="background:#16a34a;width:auto;padding:10px 16px;">Approve</button>
          <button data-reject="${t.ticketNumber}" type="button" class="btn-primary" style="background:#dc2626;width:auto;padding:10px 16px;">Reject</button>
        </div>
      </div>`).join("");
    listEl.querySelectorAll("[data-approve]").forEach((btn) => { btn.onclick = () => approveTicket(btn.getAttribute("data-approve")); });
    listEl.querySelectorAll("[data-reject]").forEach((btn) => { btn.onclick = () => rejectTicket(btn.getAttribute("data-reject")); });
  } catch { listEl.innerHTML = `<div class="alert-err">Failed to load pending slips.</div>`; }
}
async function approveTicket(ticketNumber) {
  const res = await fetch(`${API_BASE}/api/admin/approve`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ ticketNumber }) });
  if (res.ok) { document.getElementById("msg-box").innerHTML = `<div class="alert-ok">Approved ${ticketNumber}</div>`; loadPending(); loadAdminStats(); }
  else document.getElementById("msg-box").innerHTML = `<div class="alert-err">Approve failed.</div>`;
}
async function rejectTicket(ticketNumber) {
  const reason = prompt("Reject reason?", "Invalid slip") || "Invalid slip";
  const res = await fetch(`${API_BASE}/api/admin/reject`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ ticketNumber, reason }) });
  if (res.ok) { document.getElementById("msg-box").innerHTML = `<div class="alert-ok">Rejected ${ticketNumber}</div>`; loadPending(); loadAdminStats(); }
  else document.getElementById("msg-box").innerHTML = `<div class="alert-err">Reject failed.</div>`;
}
async function loadAdminStats() {
  const statsEl = document.getElementById("admin-stats-box"); if (!statsEl) return;
  try {
    const res = await fetch(`${API_BASE}/api/admin/stats`, { headers: { "x-admin-token": adminToken } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { statsEl.innerHTML = `<span style="color:var(--text-secondary);">Stats load failed</span>`; return; }
    statsEl.innerHTML = `<span>Total: <b>${data.tickets || 0}</b></span><span>Pending: <b>${data.pending || 0}</b></span><span>Approved: <b>${data.approved || 0}</b></span><span>Verified: <b>${data.verified || 0}</b></span><span>Physical: <b>${data.physical || 0}</b></span><span>Physical IDs: <b>${data.physicalIds || 0}</b></span>`;
  } catch { statsEl.innerHTML = `<span>Stats unavailable</span>`; }
}
async function handleResetDatabase() {
  const msgBox = document.getElementById("msg-box");
  const first = confirm("WARNING! All Tickets + Slips + Physical QRs will be deleted! Continue?"); if (!first) return;
  const typed = prompt('To confirm, type "RESET":'); if (typed !== "RESET") { alert("Reset Cancelled."); return; }
  const btn = document.getElementById("reset-db-btn"); if (btn) { btn.disabled = true; btn.textContent = "Deleting..."; }
  try {
    const res = await fetch(`${API_BASE}/api/admin/reset-database`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ confirmText: "RESET" }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error || "Reset failed"}</div>`; return; }
    msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; loadAdminStats(); if (adminTab === "pending") loadPending();
  } catch { msgBox.innerHTML = `<div class="alert-err">Reset failed.</div>`; }
  finally { if (btn) { btn.disabled = false; btn.textContent = "Reset Database"; } }
}
async function checkStudentStatus(ticketNumber) {
  const out = document.getElementById("ticket-output"); if (!out) return;
  out.innerHTML = `<p>Checking status for ${ticketNumber}...</p>`;
  try {
    const res = await fetch(`${API_BASE}/api/tickets/${ticketNumber.trim().toUpperCase()}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { out.innerHTML = `<div class="alert-err">Ticket not found.</div>`; return; }
    if (data.status === "APPROVED" || data.qrImage) {
      generatedTicket = data; qrImageData = data.qrImage;
      out.innerHTML = `
        <div class="pass-preview">
          <span class="font-mono-code" style="font-size:12px;color:var(--emerald);font-weight:700;">PASS APPROVED • ${data.ticketNumber}</span>
          <div style="text-align:center;margin:18px 0;"><img src="${qrImageData}" alt="QR Code" style="width:210px;height:210px;background:#fff;padding:10px;border-radius:14px;display:inline-block;" /></div>
          <div class="details-grid">
            <div class="detail-item"><span>Student Name</span><strong>${data.studentName}</strong></div>
            <div class="detail-item"><span>Student ID</span><strong>${data.studentId}</strong></div>
            <div class="detail-item"><span>Faculty</span><strong>${data.faculty}</strong></div>
            <div class="detail-item"><span>Phone No</span><strong>${data.phoneNo || ""}</strong></div>
            <div class="detail-item"><span>Student Mail</span><strong>${data.studentMail || ""}</strong></div>
            <div class="detail-item"><span>Personal Mail</span><strong>${data.personalMail || ""}</strong></div>
          </div>
          <button id="download-btn" type="button" class="btn-primary" style="margin-top:18px;">Download QR Ticket Card (PNG)</button>
        </div>`;
      document.getElementById("download-btn").onclick = downloadTicketCard;
    } else if (data.status === "REJECTED") {
      out.innerHTML = `<div class="alert-err">Slip Rejected: ${data.rejectReason || "Invalid slip"}. Please upload correct slip again.</div>`;
    } else {
      out.innerHTML = `
        <div style="padding:20px;border-radius:14px;border:1.5px solid rgba(245,158,11,0.5);background:rgba(245,158,11,0.1);text-align:center;">
          <h3>Slip Under Review</h3>
          <p>Ticket: <b>${ticketNumber}</b> <button id="copy-ticket-btn-2" type="button" style="margin-left:6px;padding:4px 10px;border-radius:8px;background:#22d3ee;color:#000;font-weight:700;border:none;cursor:pointer;">Copy</button></p>
          <p>Admin will verify your payslip manually.</p>
          <button id="check-again-btn" type="button" class="btn-primary" style="margin-top:12px;">Check Status Again</button>
        </div>`;
      document.getElementById("check-again-btn").onclick = () => checkStudentStatus(ticketNumber);
      document.getElementById("copy-ticket-btn-2").onclick = (e) => copyTicketNo(ticketNumber, e.target);
    }
  } catch { out.innerHTML = `<div class="alert-err">Unable to check status.</div>`; }
}

async function render() {
  await cleanupScanner(); applyTheme(themeMode);
  const isAdminView = viewMode !== "student";
  app.innerHTML = `
    <div id="campus-bg-wrap" class="bg-campus-layer"><img alt="Horizon Campus" class="bg-campus-img" data-candidates="${CAMPUS_CANDIDATES.join(",")}" data-fallback="#campus-bg-wrap" data-display="block" /></div>
    <div class="bg-campus-scrim"></div><div class="bg-grid-layer"></div>
    <div class="shell-wrap"><div class="main-card">
      <header class="topbar">
        <div class="brand-lockup">
          <img id="header-c2sh-logo" alt="C²SH Logo" class="header-logo-img" data-candidates="${LOGO_CANDIDATES.join(",")}" data-fallback="#header-c2sh-fallback" data-display="grid" />
          <div id="header-c2sh-fallback" class="shield-badge" data-display="grid" style="display:none;">C²SH</div>
          <div><div class="font-mono-code" style="font-size:11px;color:var(--cyan);letter-spacing:0.1em;font-weight:600;">HORIZON CAMPUS • COMMUNITY OF CYBERSECURITY</div>
          <h1 class="font-display" style="margin:2px 0 0 0;font-size:21px;font-weight:700;">Event Ticket Booking & QR Pass System</h1></div>
        </div>
        <div class="header-actions">
          <button id="theme-toggle-btn" type="button" class="theme-toggle-btn">${themeMode === "dark" ? "Light Mode" : "Dark Mode"}</button>
          <div class="status-pill"><span class="status-dot"></span>${isAdminView ? "Admin Console" : "Manual Verify Active"}</div>
          ${viewMode === "admin_panel" && adminToken ? `<button id="logout-btn" type="button" class="btn-logout">Logout</button>` : ""}
        </div>
      </header>
      <div class="hero-strip"><div><div class="hero-title">${isAdminView ? "C²SH Gate Verification & Physical Pass Management" : "Register your student details & bank transfer slip. Admin will verify & approve your QR pass."}</div>
      <div class="hero-subtitle">${isAdminView ? "Authenticated admin actions automatically lock scanned QR tickets in Firestore." : "Your slip will be manually verified by Admin. QR appears only after approval."}</div></div>
      <span class="font-mono-code role-badge">${isAdminView ? "ROLE: ADMIN" : "PASS: STUDENT"}</span></div>
      <div id="msg-box"></div><div id="main-content"></div>
      <footer class="footer-bar"><span>Community of Cybersecurity (C²SH) • Horizon Campus</span>
      ${viewMode === "student" ? `<button id="open-admin-btn" type="button" class="link-subtle">Admin Team Portal</button>` : `<button id="back-student-btn" type="button" class="link-subtle" style="color:var(--accent-link);">Back to Student Pass Form</button>`}</footer>
    </div></div>`;
  attachFallbackToDomImages();
  document.getElementById("theme-toggle-btn")?.addEventListener("click", toggleTheme);
  const msgBox = document.getElementById("msg-box"); const mainContent = document.getElementById("main-content");
  document.getElementById("open-admin-btn")?.addEventListener("click", () => { viewMode = adminToken ? "admin_panel" : "admin_auth"; render(); });
  document.getElementById("back-student-btn")?.addEventListener("click", () => { viewMode = "student"; render(); });
  document.getElementById("logout-btn")?.addEventListener("click", () => { adminToken = ""; currentAdmin = null; sessionStorage.removeItem("c2sh_admin_token"); sessionStorage.removeItem("c2sh_admin_user"); viewMode = "admin_auth"; render(); });

  if (viewMode === "student") {
    const isPhysical = paymentMode === "physical";
    mainContent.innerHTML = `
      <div class="pay-box">
        <div class="pay-box-header">
          <span class="pay-box-header-title">${ICONS.card} PAYMENT DETAILS</span>
          <span class="pay-box-header-price">TICKET: ${PAYMENT_DETAILS.amount}</span>
        </div>
        <div class="pay-grid">
          <div class="pay-card"><div class="pay-card-label">${ICONS.bank} Bank Name</div><div class="pay-card-value">${PAYMENT_DETAILS.bankName}</div></div>
          <div class="pay-card"><div class="pay-card-label">Branch</div><div class="pay-card-value">${PAYMENT_DETAILS.branch}</div></div>
          <div class="pay-card"><div class="pay-card-label">Account Name</div><div class="pay-card-value">${PAYMENT_DETAILS.accountName}</div></div>
          <div class="pay-card pay-card-highlight"><div class="pay-card-label" style="color:var(--cyan);">Account Number</div><div class="pay-acc-row"><span class="pay-acc-no">${PAYMENT_DETAILS.accountNumber}</span><button id="copy-acc-btn" type="button" style="background:#22d3ee;color:#000;border:none;padding:6px 12px;border-radius:8px;font-weight:800;cursor:pointer;font-size:12px;white-space:nowrap;display:inline-flex;align-items:center;gap:6px;">${ICONS.copy} Copy</button></div></div>
        </div>
        <div class="pay-note">Transfer <b class="pay-amount">${PAYMENT_DETAILS.amount}</b> to above account & upload slip below. Use <b>Student ID</b> as remark.</div>
      </div>

      <div class="seg-tabs" style="margin-bottom:14px;">
        <button id="pay-online-btn" type="button" class="seg-btn ${paymentMode === "online" ? "active" : ""}">Online Payment</button>
        <button id="pay-physical-btn" type="button" class="seg-btn ${paymentMode === "physical" ? "active" : ""}">Physical / Cash Payment</button>
      </div>

      ${isPhysical ? `
        <div style="padding:20px;border:1.5px solid var(--border-hero);border-radius:14px;background:var(--bg-input);">
          <h3 style="margin:0 0 6px 0;font-size:16px;display:flex;align-items:center;gap:8px;">${ICONS.shield} Physical Ticket</h3>
          <p style="font-size:13px;color:var(--text-secondary);margin:0 0 14px 0;line-height:1.5;">Enter the Physical ID given by Admin. Your details are already saved. QR will generate instantly.</p>
          <label class="field-label">Physical Ticket ID</label>
          <input id="physical-id-input" class="input-control" placeholder="e.g. PHYS-ABC123" style="text-transform:uppercase;margin-top:6px;" />
          <button id="phys-generate-btn" type="button" class="btn-primary" style="margin-top:14px;">Generate QR Ticket</button>
          <div id="phys-output" style="margin-top:16px;"></div>
        </div>
      ` : `
        <div style="margin-bottom:16px;padding:14px;border:1.5px solid var(--border-subtle);border-radius:12px;background:var(--bg-input);">
          <p style="margin:0 0 8px 0;font-weight:600;">Already submitted slip? Check your QR status</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;"><input id="check-ticket-input" class="input-control" placeholder="Enter Ticket No - e.g. TKT-XXXXXXXX" style="flex:1;min-width:180px;" /><button id="check-ticket-btn" type="button" class="btn-primary" style="width:auto;padding:0 16px;">Check Status</button></div>
          <p style="font-size:12px;color:var(--text-secondary);margin:8px 0 0 0;">Enter your Ticket No given after submit.</p>
        </div>
        <form id="reg-form" class="form-grid">
          <div class="field-group"><label class="field-label">Student Name</label><input name="studentName" class="input-control" placeholder="Full Name" required /></div>
          <div class="field-group"><label class="field-label">Student ID</label><input name="studentId" class="input-control" placeholder="e.g. ITBNM-XXXX-XXXX" required /></div>
          <div class="field-group field-full"><label class="field-label">Faculty</label><input name="faculty" class="input-control" placeholder="e.g. Faculty of Computing" required /></div>
          <div class="field-group"><label class="field-label">Student Mail</label><input type="email" name="studentMail" class="input-control" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required /></div>
          <div class="field-group"><label class="field-label">Phone No</label><input name="phoneNo" class="input-control" placeholder="0771234567" required /></div>
          <div class="field-group field-full"><label class="field-label">Personal Mail</label><input type="email" name="personalMail" class="input-control" placeholder="name@gmail.com" required /></div>
          <div id="slip-upload-box" class="field-group field-full">
            <label class="field-label">Bank Transfer Slip (JPG, JPEG, PNG, PDF)</label>
            <div class="upload-zone"><input id="slip-input" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" class="file-input-control" /><img id="slip-preview" class="slip-preview-img" /><div id="slip-file-info" class="font-mono-code" style="display:none;margin-top:8px;font-size:12px;color:var(--emerald);"></div></div>
          </div>
          <div class="field-full" style="margin-top:4px;"><button id="reg-submit" type="submit" class="btn-primary">Submit Slip for Verification</button></div>
        </form>
        <div id="ticket-output"></div>
      `}
    `;
    document.getElementById("copy-acc-btn").onclick = (e) => copyTicketNo(PAYMENT_DETAILS.accountNumber, e.currentTarget);
    document.getElementById("pay-online-btn").onclick = () => { paymentMode = "online"; render(); };
    document.getElementById("pay-physical-btn").onclick = () => { paymentMode = "physical"; render(); };

    document.getElementById("phys-generate-btn")?.addEventListener("click", async () => {
      const physicalId = document.getElementById("physical-id-input").value.trim().toUpperCase();
      const out = document.getElementById("phys-output");
      const btn = document.getElementById("phys-generate-btn");
      if (!physicalId) { msgBox.innerHTML = `<div class="alert-err">Enter Physical ID given by Admin.</div>`; return; }
      btn.disabled = true; btn.textContent = "Verifying...";
      out.innerHTML = `<p>Verifying Physical ID...</p>`;
      try {
        const res = await fetch(`${API_BASE}/api/tickets/register-physical`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ physicalId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { out.innerHTML = `<div class="alert-err">${data.error || "Failed."}</div>`; }
        else {
          generatedTicket = data.ticket; qrImageData = data.qrImage;
          out.innerHTML = `
            <div class="pass-preview" style="margin-top:0;">
              <span class="font-mono-code" style="font-size:12px;color:var(--emerald);font-weight:700;">PHYSICAL PASS APPROVED • ${generatedTicket.ticketNumber}</span>
              <div style="text-align:center;margin:18px 0;"><img src="${qrImageData}" style="width:210px;height:210px;background:#fff;padding:10px;border-radius:14px;display:inline-block;" /></div>
              <div class="details-grid">
                <div class="detail-item"><span>Student Name</span><strong>${generatedTicket.studentName}</strong></div>
                <div class="detail-item"><span>Student ID</span><strong>${generatedTicket.studentId}</strong></div>
                <div class="detail-item"><span>Faculty</span><strong>${generatedTicket.faculty}</strong></div>
                <div class="detail-item"><span>Physical ID</span><strong>${generatedTicket.physicalId}</strong></div>
              </div>
              <button id="download-btn" type="button" class="btn-primary" style="margin-top:18px;">Download QR Ticket Card (PNG)</button>
            </div>`;
          document.getElementById("download-btn").onclick = downloadTicketCard;
        }
      } catch { out.innerHTML = `<div class="alert-err">Unable to connect to backend.</div>`; }
      finally { btn.disabled = false; btn.textContent = "Generate QR Ticket"; }
    });

    document.getElementById("check-ticket-btn")?.addEventListener("click", () => {
      const code = document.getElementById("check-ticket-input").value.trim();
      if (!code) { msgBox.innerHTML = `<div class="alert-err">Enter Ticket No first.</div>`; return; }
      checkStudentStatus(code);
    });
    document.getElementById("slip-input")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      const res = await handleSlipFileSelection(file); slipDataUrl = res.dataUrl; slipMimeType = res.mimeType; slipFileName = res.fileName;
      const preview = document.getElementById("slip-preview"); const fileInfo = document.getElementById("slip-file-info");
      if (slipMimeType === "application/pdf") { preview.style.display = "none"; fileInfo.textContent = `PDF Slip Selected: ${slipFileName}`; fileInfo.style.display = "block"; }
      else { fileInfo.style.display = "none"; preview.src = slipDataUrl; preview.style.display = "block"; }
    });
    document.getElementById("reg-form")?.addEventListener("submit", async (e) => {
      e.preventDefault(); msgBox.innerHTML = "";
      const fd = new FormData(e.target);
      const basePayload = { studentName: fd.get("studentName"), faculty: fd.get("faculty"), studentId: fd.get("studentId"), studentMail: fd.get("studentMail"), phoneNo: fd.get("phoneNo"), personalMail: fd.get("personalMail") };
      if (!slipDataUrl) { msgBox.innerHTML = `<div class="alert-err">Please upload a bank transfer slip.</div>`; return; }
      const submitBtn = document.getElementById("reg-submit"); submitBtn.disabled = true; submitBtn.textContent = "Submitting...";
      try {
        const res = await fetch(`${API_BASE}/api/tickets/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...basePayload, slipUrl: slipDataUrl, slipMimeType, slipFileName }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error || "Failed to submit slip."}</div>`; }
        else {
          generatedTicket = data.ticket; qrImageData = "";
          document.getElementById("ticket-output").innerHTML = `
            <div style="padding:20px;border-radius:14px;border:1.5px solid rgba(245,158,11,0.5);background:rgba(245,158,11,0.1);text-align:center;">
              <h3 style="margin:0;">Slip Under Review</h3>
              <p style="margin:8px 0;">Ticket No: <b>${generatedTicket.ticketNumber}</b> <button id="copy-ticket-btn" type="button" style="margin-left:6px;padding:4px 10px;border-radius:8px;background:#22d3ee;color:#000;font-weight:700;border:none;cursor:pointer;">Copy</button></p>
              <p style="margin:0;font-size:14px;">Admin will verify your payslip manually.</p>
              <button id="check-status-btn" type="button" class="btn-primary" style="margin-top:14px;">Check Status</button>
            </div>`;
          document.getElementById("check-status-btn").onclick = () => checkStudentStatus(generatedTicket.ticketNumber);
          document.getElementById("copy-ticket-btn").onclick = (ev) => copyTicketNo(generatedTicket.ticketNumber, ev.currentTarget);
          document.getElementById("check-ticket-input").value = generatedTicket.ticketNumber;
        }
      } catch { msgBox.innerHTML = `<div class="alert-err">Unable to connect to backend.</div>`; }
      finally { submitBtn.disabled = false; submitBtn.textContent = "Submit Slip for Verification"; }
    });
  } else if (viewMode === "admin_auth") {
    mainContent.innerHTML = `
      <div class="operator-bar" style="margin-bottom:14px;"><span>C²SH Gate Team Access</span><span class="font-mono-code" style="color:var(--cyan);font-size:11.5px;">REGISTER FIRST • APPROVED TEAM EMAILS</span></div>
      <div class="seg-tabs"><button id="atab-register" type="button" class="seg-btn ${authSubTab === "register" ? "active" : ""}">Register Account</button><button id="atab-login" type="button" class="seg-btn ${authSubTab === "login" ? "active" : ""}">Login</button><button id="atab-reset" type="button" class="seg-btn ${authSubTab === "reset" ? "active" : ""}">Reset Password</button></div>
      <div id="auth-subcontent"></div>`;
    document.getElementById("atab-register").onclick = () => { authSubTab = "register"; render(); };
    document.getElementById("atab-login").onclick = () => { authSubTab = "login"; render(); };
    document.getElementById("atab-reset").onclick = () => { authSubTab = "reset"; resetStep = "request"; render(); };
    const authSub = document.getElementById("auth-subcontent");
    if (authSubTab === "register") {
      authSub.innerHTML = `<form id="admin-register-form" class="form-grid"><div class="field-group field-full"><label class="field-label">Full Name</label><input name="name" class="input-control" placeholder="Full Name" required /></div><div class="field-group field-full"><label class="field-label">Admin Email (Campus Mail)</label><input name="email" type="email" class="input-control" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required /></div><div class="field-group field-full"><label class="field-label">Private Gmail (For Password Reset Code)</label><input name="privateMail" type="email" class="input-control" placeholder="name@gmail.com" required /><p style="font-size:12px;color:var(--text-secondary);margin:4px 0 0 0;line-height:1.5;">Reset code will be sent to this Private Gmail. Campus Mail blocks outside emails.</p></div><div class="field-group field-full"><label class="field-label">Create Password</label><input name="password" type="password" class="input-control" placeholder="Min 6 chars" minlength="6" required /></div><div class="field-group field-full"><button type="submit" class="btn-primary">Create Admin Account</button></div></form>`;
      document.getElementById("admin-register-form").addEventListener("submit", async (e) => {
        e.preventDefault(); msgBox.innerHTML = ""; const fd = new FormData(e.target);
        try { const res = await fetch(`${API_BASE}/api/admin/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: fd.get("name"), email: fd.get("email"), privateMail: fd.get("privateMail"), password: fd.get("password") }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error || "Failed"}</div>`; return; } msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; authSubTab = "login"; render(); } catch { msgBox.innerHTML = `<div class="alert-err">Unable to connect.</div>`; }
      });
    } else if (authSubTab === "login") {
      authSub.innerHTML = `<form id="admin-login-form" class="form-grid"><div class="field-group field-full"><label class="field-label">Admin Email (Campus Mail)</label><input name="email" type="email" class="input-control" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required /></div><div class="field-group field-full"><label class="field-label">Password</label><input name="password" type="password" class="input-control" placeholder="Enter password" required /></div><div class="field-group field-full"><button type="submit" class="btn-primary">Login</button></div></form>`;
      document.getElementById("admin-login-form").addEventListener("submit", async (e) => {
        e.preventDefault(); msgBox.innerHTML = ""; const fd = new FormData(e.target);
        try { const res = await fetch(`${API_BASE}/api/admin/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: fd.get("email"), password: fd.get("password") }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error || "Invalid"}</div>`; return; } adminToken = data.token; currentAdmin = data.admin; sessionStorage.setItem("c2sh_admin_token", adminToken); sessionStorage.setItem("c2sh_admin_user", JSON.stringify(currentAdmin)); viewMode = "admin_panel"; render(); } catch { msgBox.innerHTML = `<div class="alert-err">Unable to connect.</div>`; }
      });
    } else {
      if (resetStep === "request") {
        authSub.innerHTML = `<form id="forgot-password-form" class="form-grid"><div class="field-group field-full"><label class="field-label">Enter Your Campus Mail</label><input name="email" type="email" class="input-control" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required /><p style="font-size:12px;color:var(--text-secondary);margin:8px 0 0 0;line-height:1.6;">This is only to identify your account.<br><b style="color:var(--text-primary);">Reset code will be sent to your Private Gmail</b> saved during registration, not to Campus Mail. Campus Mail blocks outside emails.</p></div><div class="field-group field-full"><button type="submit" class="btn-primary">Send Reset Code to Private Gmail</button></div></form>`;
        document.getElementById("forgot-password-form").addEventListener("submit", async (e) => {
          e.preventDefault(); msgBox.innerHTML = ""; const fd = new FormData(e.target); const email = String(fd.get("email") || "").trim();
          try { const res = await fetch(`${API_BASE}/api/admin/forgot-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error}</div>`; return; } resetAdminEmail = email; resetStep = "verify"; msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; render(); } catch { msgBox.innerHTML = `<div class="alert-err">Unable to connect.</div>`; }
        });
      } else {
        authSub.innerHTML = `<form id="reset-password-form" class="form-grid"><p style="font-size:13px;line-height:1.6;">Code sent for: <strong style="color:var(--emerald);">${resetAdminEmail}</strong><br><span style="color:var(--text-secondary);font-size:12px;">Check your Private Gmail (not Campus Mail) for the 6-digit code. Check Spam folder too.</span></p><div class="field-group field-full"><label class="field-label">Admin Email (Campus Mail)</label><input name="email" type="email" class="input-control" required /></div><div class="field-group field-full"><label class="field-label">6-Digit Code (From Private Gmail)</label><input name="code" class="input-control" maxlength="6" required /></div><div class="field-group field-full"><label class="field-label">New Password</label><input name="newPassword" type="password" class="input-control" minlength="6" required /></div><div class="field-group field-full"><button type="submit" class="btn-primary">Update Password</button></div></form>`;
        document.getElementById("reset-password-form").addEventListener("submit", async (e) => {
          e.preventDefault(); msgBox.innerHTML = ""; const fd = new FormData(e.target);
          try { const res = await fetch(`${API_BASE}/api/admin/reset-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: fd.get("email"), code: fd.get("code"), newPassword: fd.get("newPassword") }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error}</div>`; return; } resetStep = "request"; authSubTab = "login"; msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; render(); } catch { msgBox.innerHTML = `<div class="alert-err">Unable to connect.</div>`; }
        });
      }
    }
  } else if (viewMode === "admin_panel") {
    mainContent.innerHTML = `
      <div class="operator-bar"><span>Operator: <strong style="color:var(--emerald);">${currentAdmin?.name || "C²SH Admin"}</strong></span><span class="font-mono-code" style="color:var(--cyan);font-size:11.5px;">${currentAdmin?.email || ""}</span></div>
      ${!currentAdmin?.hasRecoveryMail ? `<div style="margin:12px 0;padding:14px;border:1.5px solid rgba(245,158,11,0.6);border-radius:12px;background:rgba(245,158,11,0.1);"><p style="margin:0 0 8px 0;font-weight:700;">Recovery Gmail Not Set!</p><div style="display:flex;gap:8px;flex-wrap:wrap;"><input id="recovery-mail-input" class="input-control" placeholder="name@gmail.com" style="flex:1;min-width:180px;" /><button id="save-recovery-btn" type="button" class="btn-primary" style="width:auto;padding:0 16px;">Save</button></div></div>` : `<p style="font-size:12px;">Recovery Gmail: ${currentAdmin.privateMail}</p>`}
      <div id="admin-stats-box" style="display:flex;gap:14px;flex-wrap:wrap;padding:12px 14px;border:1.5px solid var(--border-subtle);border-radius:12px;background:var(--bg-input);font-size:13px;margin:12px 0;"><span>Loading stats...</span></div>
      <div class="seg-tabs">
        <button id="atab-scan" type="button" class="seg-btn ${adminTab === "scan" ? "active" : ""}">Entrance Scanner</button>
        <button id="atab-pending" type="button" class="seg-btn ${adminTab === "pending" ? "active" : ""}">Pending Slips</button>
        <button id="atab-phys-reg" type="button" class="seg-btn ${adminTab === "phys-reg" ? "active" : ""}">Physical Register</button>
        <button id="atab-phys" type="button" class="seg-btn ${adminTab === "physical" ? "active" : ""}">Physical QR Bulk</button>
        <button id="atab-danger" type="button" class="seg-btn ${adminTab === "danger" ? "active" : ""}" style="color:#fda4af;">Danger Zone</button>
      </div>
      <div id="admin-subcontent"></div>`;
    document.getElementById("save-recovery-btn")?.addEventListener("click", async () => {
      const pm = document.getElementById("recovery-mail-input").value.trim(); if (!pm) return alert("Enter Gmail");
      const res = await fetch(`${API_BASE}/api/admin/set-recovery-mail`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ privateMail: pm }) });
      const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error}</div>`; return; }
      currentAdmin.hasRecoveryMail = true; currentAdmin.privateMail = pm; sessionStorage.setItem("c2sh_admin_user", JSON.stringify(currentAdmin)); msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; render();
    });
    document.getElementById("atab-scan").onclick = () => { adminTab = "scan"; render(); };
    document.getElementById("atab-pending").onclick = () => { adminTab = "pending"; render(); };
    document.getElementById("atab-phys-reg").onclick = () => { adminTab = "phys-reg"; render(); };
    document.getElementById("atab-phys").onclick = () => { adminTab = "physical"; render(); };
    document.getElementById("atab-danger").onclick = () => { adminTab = "danger"; render(); };
    loadAdminStats();
    const sub = document.getElementById("admin-subcontent");
    if (adminTab === "scan") {
      sub.innerHTML = `
        <div class="form-grid" style="margin-bottom:16px;">
          <div class="field-group"><label class="field-label">Scan QR Image File</label><div class="upload-zone" style="padding:12px;"><input id="qr-file-input" type="file" accept="image/*" class="file-input-control" style="width:100%;" /></div></div>
          <div class="field-group"><label class="field-label">Manual Ticket Code Lookup</label><div style="display:flex;gap:8px;"><input id="manual-code-input" class="input-control" placeholder="Paste TKT-... code" /><button id="manual-verify-btn" type="button" class="btn-primary" style="width:auto;padding:0 16px;">Verify</button></div></div>
        </div>
        <div id="qr-reader" style="margin-bottom:16px;"></div><div id="scan-result"></div>`;
      document.getElementById("manual-verify-btn").onclick = () => { verifyCode(document.getElementById("manual-code-input").value); };
      document.getElementById("qr-file-input").addEventListener("change", async (e) => {
        const file = e.target.files?.[0]; if (!file) return;
        const { Html5Qrcode } = await import("html5-qrcode"); const tempScanner = new Html5Qrcode("qr-reader");
        try { const decodedText = await tempScanner.scanFile(file, true); await verifyCode(decodedText); } catch { document.getElementById("scan-result").innerHTML = `<div class="alert-err">Unable to read QR.</div>`; } finally { tempScanner.clear().catch(() => {}); }
      });
      initScanner();
    } else if (adminTab === "pending") {
      sub.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;"><h3 style="margin:0;">Pending Slips</h3><button id="refresh-pending-btn" type="button" class="btn-primary" style="width:auto;padding:8px 14px;">Refresh</button></div><div id="pending-list"></div>`;
      document.getElementById("refresh-pending-btn").onclick = loadPending; loadPending();
    } else if (adminTab === "phys-reg") {
      sub.innerHTML = `
        <div style="padding:16px;border:1.5px solid rgba(34,211,238,0.4);border-radius:14px;background:rgba(34,211,238,0.05);margin-bottom:16px;">
          <h3 style="margin:0 0 4px 0;">Physical Register - Cash Payer</h3>
          <p style="font-size:13px;color:var(--text-secondary);margin:0 0 14px 0;">Collect cash from student, enter details and generate ID. Give this ID to the student.</p>
          <form id="phys-reg-form" class="form-grid">
            <div class="field-group"><label class="field-label">Student Name</label><input name="studentName" class="input-control" placeholder="Full Name" required /></div>
            <div class="field-group"><label class="field-label">Student ID</label><input name="studentId" class="input-control" placeholder="ITBNM-XXXX-XXXX" required /></div>
            <div class="field-group field-full"><label class="field-label">Faculty</label><input name="faculty" class="input-control" placeholder="Faculty of Computing" required /></div>
            <div class="field-group"><label class="field-label">Student Mail</label><input name="studentMail" type="email" class="input-control" placeholder="ITBNM-...@horizoncampus.edu.lk" required /></div>
            <div class="field-group"><label class="field-label">Phone No</label><input name="phoneNo" class="input-control" placeholder="0771234567" required /></div>
            <div class="field-group field-full"><label class="field-label">Personal Mail</label><input name="personalMail" type="email" class="input-control" placeholder="name@gmail.com" required /></div>
            <div class="field-group field-full"><button type="submit" class="btn-primary">Generate Physical ID</button></div>
          </form>
          <div id="phys-id-result"></div>
        </div>
        <h3 style="margin:0 0 10px 0;">Recent Physical IDs</h3>
        <div id="phys-id-list"><p>Loading...</p></div>`;
      document.getElementById("phys-reg-form").addEventListener("submit", async (e) => {
        e.preventDefault(); const fd = new FormData(e.target);
        const payload = { studentName: fd.get("studentName"), studentId: fd.get("studentId"), faculty: fd.get("faculty"), studentMail: fd.get("studentMail"), phoneNo: fd.get("phoneNo"), personalMail: fd.get("personalMail") };
        try {
          const res = await fetch(`${API_BASE}/api/admin/physical-register`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify(payload) });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error}</div>`; return; }
          document.getElementById("phys-id-result").innerHTML = `<div style="padding:16px;border-radius:12px;background:rgba(16,185,129,0.12);border:1.5px solid rgba(16,185,129,0.5);text-align:center;"><p style="margin:0;">Physical ID for <b>${payload.studentName}</b></p><h2 style="margin:8px 0;letter-spacing:2px;overflow-wrap:anywhere;">${data.physicalId}</h2><button id="copy-phys-id-btn" type="button" style="padding:8px 16px;border-radius:8px;background:#22d3ee;color:#000;font-weight:800;border:none;cursor:pointer;">Copy ID</button><p style="font-size:12px;margin:8px 0 0 0;">Give this ID to the student. Student must select Physical Payment and enter this ID to get QR.</p></div>`;
          document.getElementById("copy-phys-id-btn").onclick = (ev) => copyTicketNo(data.physicalId, ev.currentTarget);
          e.target.reset(); loadPhysicalIds(); loadAdminStats();
        } catch { msgBox.innerHTML = `<div class="alert-err">Failed to generate.</div>`; }
      });
      async function loadPhysicalIds() {
        const listEl = document.getElementById("phys-id-list"); if (!listEl) return;
        try {
          const res = await fetch(`${API_BASE}/api/admin/physical-ids`, { headers: { "x-admin-token": adminToken } });
          const list = await res.json().catch(() => []);
          if (!list.length) { listEl.innerHTML = `<p>No Physical IDs yet.</p>`; return; }
          listEl.innerHTML = list.slice(0, 20).map((p) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--border-subtle);border-radius:10px;margin-bottom:8px;background:var(--bg-input);"><span style="overflow-wrap:anywhere;"><b>${p.physicalId}</b> - ${p.studentName} (${p.studentId})</span><span style="font-size:12px;padding:4px 10px;border-radius:999px;background:${p.used ? "rgba(16,185,129,0.2)" : "rgba(245,158,11,0.2)"};white-space:nowrap;">${p.used ? "USED" : "ISSUED"}</span></div>`).join("");
        } catch { listEl.innerHTML = `<p>Failed to load.</p>`; }
      }
      loadPhysicalIds();
    } else if (adminTab === "physical") {
      sub.innerHTML = `<form id="phys-form" class="form-grid"><div class="field-group field-full"><label class="field-label">Number of Physical Ticket QRs (1 – 1000)</label><input id="phys-count" type="number" min="1" max="1000" value="25" class="input-control" required /></div><div class="field-group field-full"><button id="phys-btn" type="submit" class="btn-primary">Generate & Download ZIP</button></div></form>`;
      document.getElementById("phys-form").addEventListener("submit", async (e) => {
        e.preventDefault(); msgBox.innerHTML = ""; const count = Number(document.getElementById("phys-count").value); const btn = document.getElementById("phys-btn"); btn.disabled = true; btn.textContent = "Generating...";
        try {
          const res = await fetch(`${API_BASE}/api/tickets/physical-bulk`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ count }) });
          if (!res.ok) { const err = await res.json().catch(() => ({})); msgBox.innerHTML = `<div class="alert-err">${err.error}</div>`; return; }
          const blob = await res.blob(); const url = window.URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `c2sh-physical-qr-${count}.zip`; a.click(); window.URL.revokeObjectURL(url); loadAdminStats();
        } catch { msgBox.innerHTML = `<div class="alert-err">Error downloading ZIP.</div>`; } finally { btn.disabled = false; btn.textContent = "Generate & Download ZIP"; }
      });
    } else if (adminTab === "danger") {
      sub.innerHTML = `<div style="margin:12px 0;padding:20px;border:1.5px solid rgba(244,63,94,0.6);border-radius:14px;background:rgba(244,63,94,0.08);"><h3 style="margin:0 0 6px 0;color:#fda4af;">Danger Zone</h3><p style="font-size:14px;">All Tickets + Physical QRs + Physical IDs will be deleted.</p><button id="reset-db-btn" type="button" class="btn-primary" style="background:#dc2626;width:auto;padding:12px 20px;">Reset Database</button></div>`;
      document.getElementById("reset-db-btn").onclick = handleResetDatabase;
    }
  }
}
startSeasonalEffect();
render();
