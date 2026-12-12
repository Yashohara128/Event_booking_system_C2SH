import "./style.css";
import { Html5QrcodeScanner } from "html5-qrcode";
import logoUrl from "./assets/c2sh-logo.jpg";
import campusUrl from "./assets/campus.jpeg";
import flyerUrl from "./assets/movie-flyer.jpg";
const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const app = document.querySelector("#app");
const LOGO_CANDIDATES = [logoUrl];
const CAMPUS_CANDIDATES = [campusUrl];
const PAYMENT_DETAILS = { bankName: "People's Bank", accountNumber: "003200150114024", accountName: "R K D V RAJAPAKSHA", branch: "Kandy Branch", amount: "Rs. 100.00" };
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
let authSubTab = "login";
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
// --- MOVIE FLYER POPUP - EVERY LOAD ---
function showFlyerPopup() {
  document.getElementById("flyer-popup")?.remove();
  document.getElementById("flyer-popup-style")?.remove();
  const style = document.createElement("style");
  style.id = "flyer-popup-style";
  style.textContent = `
    #flyer-popup { animation: flyerFadeIn 0.35s ease forwards; }
    #flyer-popup-box { animation: flyerZoomIn 0.55s cubic-bezier(0.22, 1.2, 0.36, 1) forwards; transform: scale(0.9); opacity: 0; }
    @keyframes flyerFadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes flyerZoomIn { from { transform: scale(0.9) translateY(16px); opacity: 0; } to { transform: scale(1) translateY(0); opacity: 1; } }
    @media (max-width: 768px) {
      #flyer-popup { padding: 10px !important; align-items: center !important; }
      #flyer-popup-box { max-width: 94vw !important; max-height: 88vh !important; }
      #flyer-popup-img { max-height: 78vh !important; }
    }
  `;
  document.head.appendChild(style);
  const popup = document.createElement("div");
  popup.id = "flyer-popup";
  popup.style.cssText = "position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,0.88);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto;";
  popup.innerHTML = `
    <div id="flyer-popup-box" style="position:relative;max-width:480px;width:100%;max-height:90vh;border-radius:14px;overflow:hidden;background:#000;border:1px solid rgba(255,255,255,0.2);box-shadow:0 20px 60px rgba(0,0,0,0.6);display:flex;flex-direction:column;">
      <div style="position:relative;flex:1;overflow:hidden;display:flex;align-items:center;justify-content:center;background:#000;">
        <img id="flyer-popup-img" src="${flyerUrl}" alt="Movie Flyer" style="width:100%;max-height:82vh;object-fit:contain;display:block;" />
        <button id="flyer-close-btn" type="button" title="Close" style="position:absolute;top:8px;right:8px;background:rgba(0,0,0,0.7);color:#fff;border:1px solid rgba(255,255,255,0.4);width:28px;height:28px;border-radius:50%;font-size:16px;cursor:pointer;line-height:1;display:grid;place-items:center;backdrop-filter:blur(4px);">×</button>
      </div>
      <div style="padding:12px 14px;background:#0b1220;border-top:1px solid rgba(255,255,255,0.1);display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;">
        <span style="font-size:12px;color:#94a3b8;">C2SH Movie Night - Limited Seats</span>
        <button id="flyer-book-btn" type="button" style="background:#22d3ee;color:#000;font-weight:800;border:none;padding:9px 18px;border-radius:999px;cursor:pointer;font-size:13px;">Book Ticket</button>
      </div>
    </div>`;
  document.body.appendChild(popup);
  function closeFlyer() {
    popup.style.transition = "opacity 0.25s ease";
    popup.style.opacity = "0";
    setTimeout(() => { popup.remove(); document.getElementById("flyer-popup-style")?.remove(); }, 250);
  }
  document.getElementById("flyer-close-btn").onclick = (e) => { e.stopPropagation(); closeFlyer(); };
  document.getElementById("flyer-book-btn").onclick = (e) => { e.stopPropagation(); closeFlyer(); setTimeout(() => document.getElementById("reg-form")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300); };
  popup.addEventListener("click", (e) => { if (e.target === popup) closeFlyer(); });
  const escHandler = (e) => { if (e.key === "Escape") { closeFlyer(); document.removeEventListener("keydown", escHandler); } };
  document.addEventListener("keydown", escHandler);
}
function getCurrentSeason() { const now = new Date(); const month = now.getMonth() + 1; const day = now.getDate(); if (month === 12) return "christmas"; if (month === 1 && day <= 2) return "newyear"; if (month === 10) return "halloween"; if (month === 2 && day >= 10 && day <= 15) return "valentine"; if (month === 4) return "sinhala-new-year"; return "none"; }
function createFallingDot(layer, color, minSize, maxSize, minDuration, maxDuration) { if (layer.children.length > 60) return; const el = document.createElement("div"); el.className = "season-flake"; el.style.left = Math.random() * 100 + "vw"; el.style.width = (minSize + Math.random() * (maxSize - minSize)) + "px"; el.style.height = el.style.width; el.style.background = color; el.style.borderRadius = "50%"; el.style.opacity = "0.7"; el.style.animationDuration = (minDuration + Math.random() * (maxDuration - minDuration)) + "s"; layer.appendChild(el); setTimeout(() => el.remove(), 11000); }
function startSeasonalEffect() { const old = document.getElementById("seasonal-layer"); if (old) old.remove(); if (seasonalInterval) clearInterval(seasonalInterval); const season = getCurrentSeason(); if (season === "none") return; const layer = document.createElement("div"); layer.id = "seasonal-layer"; document.body.appendChild(layer); if (season === "christmas") seasonalInterval = setInterval(() => { createFallingDot(layer, "#ffffff", 4, 10, 6, 12); }, 450); if (season === "newyear") seasonalInterval = setInterval(() => { const colors = ["#ff004c", "#ffd700", "#00e5ff", "#7cff00", "#ff8c00"]; const x = Math.random() * 90 + 5; const y = Math.random() * 40 + 5; for (let i = 0; i < 14; i++) { const p = document.createElement("div"); p.className = "season-firework"; p.style.left = x + "vw"; p.style.top = y + "vh"; p.style.background = colors[Math.floor(Math.random() * colors.length)]; p.style.setProperty("--tx", (Math.random() * 120 - 60) + "px"); p.style.setProperty("--ty", (Math.random() * 120 - 60) + "px"); layer.appendChild(p); setTimeout(() => p.remove(), 1300); } }, 1500); if (season === "halloween") seasonalInterval = setInterval(() => { createFallingDot(layer, "#f59e0b", 5, 10, 6, 11); }, 600); if (season === "valentine") seasonalInterval = setInterval(() => { createFallingDot(layer, "#f43f5e", 5, 9, 6, 10); }, 600); if (season === "sinhala-new-year") seasonalInterval = setInterval(() => { createFallingDot(layer, "#fbbf24", 5, 9, 6, 10); }, 600); }
function applyTheme(mode) { document.body.classList.toggle("theme-light", mode === "light"); }
function toggleTheme() { themeMode = themeMode === "dark" ? "light" : "dark"; localStorage.setItem("c2sh_theme_mode", themeMode); applyTheme(themeMode); const btn = document.getElementById("theme-toggle-btn"); if (btn) btn.textContent = themeMode === "dark" ? "Light Mode" : "Dark Mode"; }
function loadImageWithFallback(candidates, onSuccess, onFail) { let idx = 0; function tryNext() { if (idx >= candidates.length) { if (onFail) onFail(); return; } const img = new Image(); img.crossOrigin = "anonymous"; img.onload = () => onSuccess(img, candidates[idx]); img.onerror = () => { idx += 1; tryNext(); }; img.src = candidates[idx]; } tryNext(); }
function attachFallbackToDomImages() { document.querySelectorAll("img[data-candidates]").forEach((imgEl) => { const raw = imgEl.getAttribute("data-candidates") || ""; const candidates = raw.split(",").map((s) => s.trim()).filter(Boolean); if (!candidates.length) return; let idx = 0; imgEl.src = candidates[0]; imgEl.onerror = () => { idx += 1; if (idx < candidates.length) imgEl.src = candidates[idx]; else { const fallbackSelector = imgEl.getAttribute("data-fallback"); imgEl.style.display = "none"; if (fallbackSelector) { const fb = document.querySelector(fallbackSelector); if (fb) fb.style.display = fb.dataset.display || "grid"; } } }; }); }
function readFileAsDataUrl(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = (e) => resolve(e.target.result); reader.onerror = reject; reader.readAsDataURL(file); }); }
function compressImageToDataUrl(file, maxWidth = 800, quality = 0.65) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = (e) => { const img = new Image(); img.onload = () => { const canvas = document.createElement("canvas"); const scale = Math.min(1, maxWidth / img.width); canvas.width = img.width * scale; canvas.height = img.height * scale; const ctx = canvas.getContext("2d"); ctx.drawImage(img, 0, 0, canvas.width, canvas.height); resolve(canvas.toDataURL("image/jpeg", quality)); }; img.onerror = reject; img.src = e.target.result; }; reader.onerror = reject; reader.readAsDataURL(file); }); }
async function handleSlipFileSelection(file) { if (!file) return { dataUrl: "", mimeType: "image/jpeg", fileName: "" }; const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"); if (isPdf) { const dataUrl = await readFileAsDataUrl(file); return { dataUrl, mimeType: "application/pdf", fileName: file.name }; } const dataUrl = await compressImageToDataUrl(file); return { dataUrl, mimeType: "image/jpeg", fileName: file.name }; }
async function copyTicketNo(ticketNumber, btnEl) { try { await navigator.clipboard.writeText(ticketNumber); } catch { const ta = document.createElement("textarea"); ta.value = ticketNumber; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); } if (btnEl) { const old = btnEl.innerHTML; btnEl.innerHTML = "Copied!"; setTimeout(() => { btnEl.innerHTML = old; }, 2000); } const checkInput = document.getElementById("check-ticket-input"); if (checkInput) checkInput.value = ticketNumber; }
function downloadTicketCard() {
  if (!generatedTicket || !qrImageData) return;
  const canvas = document.createElement("canvas");
  canvas.width = 760; canvas.height = 1120;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#020A0A"; ctx.fillRect(0, 0, 760, 1120);
  ctx.strokeStyle = "rgba(0,255,170,0.07)"; ctx.lineWidth = 1;
  for (let x = 0; x < 760; x += 38) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1120); ctx.stroke(); }
  for (let y = 0; y < 1120; y += 38) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(760, y); ctx.stroke(); }
  ctx.fillStyle = "rgba(0,255,170,0.08)"; ctx.font = "700 13px 'JetBrains Mono', monospace";
  const binChars = "01";
  for (let i = 0; i < 40; i++) {
    const bx = Math.random() * 720 + 10;
    const by = Math.random() * 1080 + 10;
    let s = "";
    for (let j = 0; j < 8; j++) s += binChars[Math.floor(Math.random() * 2)];
    ctx.fillText(s, bx, by);
  }
  ctx.strokeStyle = "rgba(34,211,238,0.35)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(620, 0); ctx.lineTo(620, 60); ctx.lineTo(680, 60); ctx.lineTo(680, 120); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 1000); ctx.lineTo(80, 1000); ctx.lineTo(80, 1060); ctx.lineTo(140, 1060); ctx.stroke();
  ctx.fillStyle = "#22D3EE";
  [[680,120],[140,1060]].forEach(([x,y]) => { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI*2); ctx.stroke(); });
  ctx.strokeStyle = "#00FFAA"; ctx.lineWidth = 3; ctx.strokeRect(14, 14, 732, 1092);
  ctx.strokeStyle = "rgba(34,211,238,0.3)"; ctx.lineWidth = 1; ctx.strokeRect(24, 24, 712, 1072);
  ctx.fillStyle = "rgba(0,255,170,0.08)"; ctx.fillRect(24, 24, 712, 104);
  ctx.fillStyle = "#00FFAA"; ctx.font = "900 32px 'JetBrains Mono', monospace";
  ctx.fillText("C²SH", 46, 78);
  ctx.fillStyle = "#FFFFFF"; ctx.font = "800 15px Inter, sans-serif";
  ctx.fillText("HORIZON CAMPUS", 126, 62);
  ctx.fillStyle = "#00FFAA"; ctx.font = "700 11px 'JetBrains Mono', monospace";
  ctx.fillText("COMMUNITY OF CYBERSECURITY", 126, 84);
  ctx.fillStyle = "#64748B"; ctx.font = "600 10px 'JetBrains Mono', monospace";
  ctx.fillText("SECURE // ENCRYPTED // VERIFIED", 126, 104);
  ctx.fillStyle = "#00FFAA"; ctx.beginPath(); ctx.roundRect(580, 48, 120, 34, 8); ctx.fill();
  ctx.fillStyle = "#000"; ctx.font = "900 12px 'JetBrains Mono', monospace";
  ctx.textAlign = "center"; ctx.fillText("SECURE", 640, 70); ctx.textAlign = "left";
  ctx.fillStyle = "#0A1A12"; ctx.fillRect(24, 128, 712, 30);
  ctx.fillStyle = "#00FFAA"; ctx.font = "700 11px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText(">>>  ACCESS PASS  •  ONE TICKET = ONE ENTRY  •  DO NOT SHARE  <<<", 380, 148);
  ctx.textAlign = "left";
  const qrX = 220, qrY = 182, qrSize = 320;
  ctx.shadowColor = "#00FFAA"; ctx.shadowBlur = 30;
  ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.roundRect(qrX, qrY, qrSize, qrSize, 12); ctx.fill();
  ctx.shadowBlur = 0;
  const qrImg = new Image();
  qrImg.onload = () => {
    ctx.drawImage(qrImg, qrX + 12, qrY + 12, qrSize - 24, qrSize - 24);
    ctx.strokeStyle = "#00FFAA"; ctx.lineWidth = 5; ctx.lineCap = "round";
    const b = 18, gap = 8;
    ctx.beginPath(); ctx.moveTo(qrX - gap, qrY + b); ctx.lineTo(qrX - gap, qrY - gap); ctx.lineTo(qrX + b, qrY - gap); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(qrX + qrSize - b, qrY - gap); ctx.lineTo(qrX + qrSize + gap, qrY - gap); ctx.lineTo(qrX + qrSize + gap, qrY + b); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(qrX - gap, qrY + qrSize - b); ctx.lineTo(qrX - gap, qrY + qrSize + gap); ctx.lineTo(qrX + b, qrY + qrSize + gap); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(qrX + qrSize - b, qrY + qrSize + gap); ctx.lineTo(qrX + qrSize + gap, qrY + qrSize + gap); ctx.lineTo(qrX + qrSize + gap, qrY + qrSize - b); ctx.stroke();
    ctx.fillStyle = "rgba(0,255,170,0.7)"; ctx.fillRect(qrX + 6, qrY + 150, qrSize - 12, 3);
    ctx.fillStyle = "#020A0A"; ctx.beginPath(); ctx.roundRect(160, 528, 440, 48, 8); ctx.fill();
    ctx.strokeStyle = "#00FFAA"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(160, 528, 440, 48, 8); ctx.stroke();
    ctx.fillStyle = "#00FFAA"; ctx.font = "800 18px 'JetBrains Mono', monospace";
    ctx.textAlign = "center"; ctx.fillText(generatedTicket.ticketNumber, 380, 558); ctx.textAlign = "left";
    ctx.font = "700 10px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#22D3EE"; ctx.textAlign = "center";
    ctx.fillText("STATUS: APPROVED  •  ENCRYPTION: AES-256  •  ID: " + generatedTicket.studentId, 380, 596);
    ctx.textAlign = "left";
    const rows = [
      ["[ USER ]", "STUDENT NAME", generatedTicket.studentName],
      ["[ ID ]", "STUDENT ID", generatedTicket.studentId],
      ["[ FACULTY ]", "FACULTY", generatedTicket.faculty],
      ["[ MAIL ]", "STUDENT MAIL", generatedTicket.studentMail],
      ["[ PHONE ]", "PHONE NO", generatedTicket.phoneNo],
      ["[ MAIL_2 ]", "PERSONAL MAIL", generatedTicket.personalMail],
    ];
    let y = 636;
    rows.forEach(([tag, label, value]) => {
      ctx.fillStyle = "rgba(255,255,255,0.03)"; ctx.fillRect(46, y - 18, 668, 44);
      ctx.fillStyle = "#00FFAA"; ctx.font = "800 11px 'JetBrains Mono', monospace";
      ctx.fillText(tag, 58, y + 10);
      ctx.fillStyle = "#64748B"; ctx.font = "700 11px Inter, sans-serif";
      ctx.fillText(label, 150, y + 10);
      ctx.fillStyle = "#F8FAFC"; ctx.font = "600 15px Inter, sans-serif";
      let val = String(value || "-");
      if (ctx.measureText(val).width > 360) {
        while (ctx.measureText(val + "...").width > 360 && val.length > 8) val = val.slice(0, -1);
        val += "...";
      }
      ctx.fillText(val, 360, y + 10);
      y += 54;
    });
    ctx.strokeStyle = "rgba(0,255,170,0.3)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(46, y + 10); ctx.lineTo(714, y + 10); ctx.stroke();
    ctx.fillStyle = "#00FFAA"; ctx.font = "900 22px 'JetBrains Mono', monospace";
    ctx.textAlign = "center"; ctx.fillText("◈", 380, y + 36); ctx.textAlign = "left";
    ctx.fillStyle = "#00FFAA"; ctx.font = "800 13px 'JetBrains Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("SHOW THIS QR AT THE GATE  •  AUTO-VERIFIED BY C²SH", 380, y + 62);
    ctx.fillStyle = "#64748B"; ctx.font = "600 11px 'JetBrains Mono', monospace";
    ctx.fillText("Community of Cybersecurity (C²SH)  •  Horizon Campus", 380, y + 84);
    ctx.fillStyle = "rgba(0,255,170,0.5)"; ctx.font = "600 10px 'JetBrains Mono', monospace";
    ctx.fillText("HASH: " + generatedTicket.ticketNumber.slice(-4) + "-SECURE-" + Date.now().toString().slice(-4), 380, y + 104);
    ctx.textAlign = "left";
    function finalizeDownload() {
      const a = document.createElement("a");
      a.download = `C2SH-${generatedTicket.studentId}-${generatedTicket.ticketNumber}.png`;
      a.href = canvas.toDataURL("image/png");
      a.click();
    }
    loadImageWithFallback(LOGO_CANDIDATES, (logoImg) => {
      ctx.save();
      ctx.beginPath(); ctx.roundRect(640, 34, 66, 66, 10); ctx.clip();
      ctx.drawImage(logoImg, 640, 34, 66, 66);
      ctx.restore();
      ctx.strokeStyle = "#00FFAA"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(640, 34, 66, 66, 10); ctx.stroke();
      finalizeDownload();
    }, finalizeDownload);
  };
  qrImg.src = qrImageData;
}
async function cleanupScanner() { if (scannerInstance) { try { await scannerInstance.clear(); } catch {} scannerInstance = null; } }
function initScanner() { const readerEl = document.getElementById("qr-reader"); const resultEl = document.getElementById("scan-result"); if (!readerEl || !resultEl) return; if (scannerInstance) return; scannerLocked = false; scannerInstance = new Html5QrcodeScanner("qr-reader", { fps: 10, qrbox: { width: 250, height: 250 } }, false); scannerInstance.render(async (decodedText) => { if (scannerLocked) return; const now = Date.now(); if (lastScanned.code === decodedText && now - lastScanned.time < 5000) return; lastScanned = { code: decodedText, time: now }; await verifyCode(decodedText); }, () => {}); }
async function verifyCode(code) { const resultEl = document.getElementById("scan-result"); if (!code || !code.trim() || !resultEl) return; if (scannerLocked) return; resultEl.innerHTML = `<p class="font-mono-code" style="color:var(--cyan);font-size:13px;">Verifying ticket...</p>`; try { const res = await fetch(`${API_BASE}/api/tickets/scan`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ ticketCode: code.trim() }) }); const data = await res.json().catch(() => ({})); if (!res.ok && !data.status) { resultEl.innerHTML = `<div class="alert-err">${data.error || "Failed to verify."}</div>`; return; } const ok = data.status === "VERIFIED"; const t = data.ticket; if (ok) { scannerLocked = true; await cleanupScanner(); } else { scannerLocked = true; setTimeout(() => { scannerLocked = false; }, 5000); } resultEl.innerHTML = `<div style="padding:20px;border-radius:14px;border:1.5px solid ${ok ? "rgba(16,185,129,0.55)" : "rgba(244,63,94,0.55)"};background:${ok ? "rgba(16,185,129,0.1)" : "rgba(244,63,94,0.1)"};"> <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;"> <h3 class="font-display" style="margin:0;font-size:17px;color:${ok ? "var(--emerald)" : "var(--rose)"};">${ok ? "ENTRY ALLOWED • VERIFIED" : "ACCESS DENIED • " + (data.status || "INVALID")}</h3> <span class="font-mono-code" style="font-size:12px;padding:4px 10px;border-radius:999px;background:var(--bg-input);border:1px solid var(--border-subtle);color:var(--text-secondary);">${t ? t.ticketNumber : "UNKNOWN"}</span> </div> <p style="margin:0 0 14px 0;font-size:14px;color:var(--text-primary);">${data.message || data.error || "Verification completed."}</p> ${t ? `<div class="details-grid"><div class="detail-item"><span>Student Name</span><strong>${t.studentName}</strong></div><div class="detail-item"><span>Student ID</span><strong>${t.studentId}</strong></div><div class="detail-item"><span>Faculty</span><strong>${t.faculty}</strong></div><div class="detail-item"><span>Ticket Type</span><strong style="text-transform:uppercase;">${t.type}</strong></div><div class="detail-item"><span>Student Mail</span><strong>${t.studentMail || "—"}</strong></div><div class="detail-item"><span>Phone No</span><strong>${t.phoneNo || "—"}</strong></div><div class="detail-item field-full"><span>Personal Mail</span><strong>${t.personalMail || "—"}</strong></div></div>` : ""} <button id="scan-next-btn" type="button" class="btn-primary" style="margin-top:16px;">Scan Next Ticket</button> </div>`; document.getElementById("scan-next-btn")?.addEventListener("click", async () => { resultEl.innerHTML = ""; lastScanned = { code: "", time: 0 }; scannerLocked = false; await cleanupScanner(); initScanner(); }); } catch { scannerLocked = false; resultEl.innerHTML = `<div class="alert-err">Unable to connect to server.</div>`; } }
async function loadPending() {
  const listEl = document.getElementById("pending-list");
  if (!listEl) return;
  listEl.innerHTML = `<p>Loading pending slips...</p>`;
  try {
    const res = await fetch(`${API_BASE}/api/admin/pending`, { headers: { "x-admin-token": adminToken } });
    const data = await res.json().catch(() => []);
    pendingList = Array.isArray(data) ? data : [];
    if (!pendingList.length) { listEl.innerHTML = `<p>No pending slips. All clear!</p>`; return; }
    listEl.innerHTML = pendingList.map((t) => `
      <div style="border:1.5px solid var(--border-subtle);padding:16px;border-radius:14px;margin-bottom:14px;background:var(--bg-input);display:flex;gap:16px;flex-wrap:wrap;">
        <div style="flex:1;min-width:220px;">
          <p style="margin:0;overflow-wrap:anywhere;"><b>${t.studentName}</b> - ${t.studentId} - ${t.faculty}</p>
          <p style="font-size:13px;color:var(--text-secondary);margin:6px 0;line-height:1.6;overflow-wrap:anywhere;">Ticket: <b style="color:var(--text-primary);">${t.ticketNumber}</b><br>Phone: ${t.phoneNo} | Mail: ${t.studentMail}<br>Personal: ${t.personalMail || "-"}<br>Slip: ${t.slipFileName || ""}</p>
          <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
            <button data-view="${t.ticketNumber}" type="button" class="btn-primary" style="background:#0ea5e9;width:auto;padding:10px 16px;">View Slip & Details</button>
            <button data-approve="${t.ticketNumber}" type="button" class="btn-primary" style="background:#16a34a;width:auto;padding:10px 16px;">Approve</button>
            <button data-reject="${t.ticketNumber}" type="button" class="btn-primary" style="background:#dc2626;width:auto;padding:10px 16px;">Reject</button>
          </div>
        </div>
        <div data-thumb="${t.ticketNumber}" style="width:130px;height:90px;border-radius:10px;overflow:hidden;border:1px solid var(--border-subtle);cursor:pointer;background:#000;flex-shrink:0;">
          ${t.slipMimeType === "application/pdf" ? `<div style="width:100%;height:100%;display:grid;place-items:center;background:#1e293b;color:#fff;font-size:12px;font-weight:700;text-align:center;padding:8px;">PDF SLIP<br><span style="font-weight:400;color:#94a3b8;">Click to View</span></div>` : `<img src="${t.slipUrl}" style="width:100%;height:100%;object-fit:cover;" />`}
        </div>
      </div>`).join("");
    listEl.querySelectorAll("[data-approve]").forEach((btn) => { btn.onclick = () => approveTicket(btn.getAttribute("data-approve")); });
    listEl.querySelectorAll("[data-reject]").forEach((btn) => { btn.onclick = () => rejectTicket(btn.getAttribute("data-reject")); });
    listEl.querySelectorAll("[data-view]").forEach((btn) => { btn.onclick = () => openSlipModal(btn.getAttribute("data-view")); });
    listEl.querySelectorAll("[data-thumb]").forEach((el) => { el.onclick = () => openSlipModal(el.getAttribute("data-thumb")); });
  } catch { listEl.innerHTML = `<div class="alert-err">Failed to load pending slips.</div>`; }
}
function openSlipModal(ticketNumber) {
  const t = pendingList.find(x => x.ticketNumber === ticketNumber);
  if (!t) return;
  document.getElementById("slip-modal")?.remove();
  document.getElementById("slip-modal-style")?.remove();
  const style = document.createElement("style");
  style.id = "slip-modal-style";
  style.textContent = `
    #slip-modal-box { display:flex; flex-direction:row; }
    #slip-modal-left { flex:1.4; }
    #slip-modal-right { flex:1; }
    @media (max-width: 768px) {
      #slip-modal { padding:8px !important; align-items:flex-start !important; overflow-y:auto !important; }
      #slip-modal-box { flex-direction:column !important; max-height:none !important; width:100% !important; }
      #slip-modal-left { min-height:320px !important; max-height:45vh !important; }
      #slip-modal-left iframe { height:45vh !important; }
      #slip-modal-left img { max-height:45vh !important; }
      #slip-modal-right { max-height:none !important; }
      #slip-modal-actions { position:sticky; bottom:0; background:var(--bg-input); padding-top:12px; }
    }
  `;
  document.head.appendChild(style);
  const modal = document.createElement("div");
  modal.id = "slip-modal";
  modal.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.88);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto;";
  const isPdf = t.slipMimeType === "application/pdf";
  modal.innerHTML = `
    <div id="slip-modal-box" style="background:#0b1220;border:1px solid rgba(34,211,238,0.3);border-radius:16px;width:100%;max-width:1000px;max-height:92vh;display:flex;overflow:hidden;">
      <div id="slip-modal-left" style="min-width:300px;background:#000;display:flex;align-items:center;justify-content:center;overflow:auto;max-height:70vh;position:relative;">
        ${isPdf ? `<iframe src="${t.slipUrl}" style="width:100%;height:65vh;border:none;background:#fff;"></iframe>` : `<img id="slip-zoom-img" src="${t.slipUrl}" style="max-width:100%;max-height:70vh;object-fit:contain;cursor:zoom-in;transition:transform 0.2s;" />`}
        <span style="position:absolute;top:10px;left:10px;background:rgba(0,0,0,0.7);color:#fff;font-size:11px;padding:5px 10px;border-radius:999px;">${isPdf ? "PDF Slip - Scroll to view" : "Tap Image to Zoom"}</span>
      </div>
      <div id="slip-modal-right" style="min-width:260px;padding:18px;overflow-y:auto;background:var(--bg-input);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:10px;">
          <h3 style="margin:0;font-size:16px;">Student Details</h3>
          <button id="close-slip-modal" type="button" style="background:#dc2626;color:#fff;border:none;width:34px;height:34px;border-radius:50%;font-size:18px;cursor:pointer;line-height:1;flex-shrink:0;">×</button>
        </div>
        <p style="margin:0 0 10px 0;font-size:13px;color:var(--text-secondary);">Verify Slip - <b style="color:var(--text-primary);">${t.studentName}</b> (${t.studentId})</p>
        <div style="font-size:14px;line-height:2;overflow-wrap:anywhere;">
          <div><span style="color:var(--text-secondary);">Name:</span> <b>${t.studentName}</b></div>
          <div><span style="color:var(--text-secondary);">Student ID:</span> <b>${t.studentId}</b></div>
          <div><span style="color:var(--text-secondary);">Faculty:</span> <b>${t.faculty}</b></div>
          <div><span style="color:var(--text-secondary);">Ticket:</span> <b>${t.ticketNumber}</b></div>
          <div><span style="color:var(--text-secondary);">Phone:</span> <b>${t.phoneNo}</b></div>
          <div><span style="color:var(--text-secondary);">Student Mail:</span> <b>${t.studentMail}</b></div>
          <div><span style="color:var(--text-secondary);">Personal Mail:</span> <b>${t.personalMail || "-"}</b></div>
          <div><span style="color:var(--text-secondary);">Slip File:</span> <b>${t.slipFileName || "-"}</b></div>
          <div><span style="color:var(--text-secondary);">Submitted:</span> <b>${t.createdAt ? new Date(t.createdAt).toLocaleString("en-GB") : "-"}</b></div>
        </div>
        <div id="slip-modal-actions" style="margin-top:18px;">
          <button id="download-slip-btn" type="button" style="width:100%;background:#0ea5e9;color:#fff;border:none;padding:12px;border-radius:10px;font-weight:800;cursor:pointer;margin-bottom:8px;">Download Slip</button>
          <div style="display:flex;gap:8px;">
            <button id="modal-approve-btn" type="button" style="flex:1;background:#16a34a;color:#fff;border:none;padding:12px;border-radius:10px;font-weight:800;cursor:pointer;">Approve</button>
            <button id="modal-reject-btn" type="button" style="flex:1;background:#dc2626;color:#fff;border:none;padding:12px;border-radius:10px;font-weight:800;cursor:pointer;">Reject</button>
          </div>
          <p style="font-size:12px;color:var(--text-secondary);margin:12px 0 0 0;text-align:center;line-height:1.6;">Image එක Tap කරොත් Zoom වෙනවා<br>PDF එක Scroll කරලා බලන්න පුළුවන්</p>
        </div>
      </div>
    </div>`;
  document.body.appendChild(modal);
  function closeModal() { modal.remove(); document.getElementById("slip-modal-style")?.remove(); }
  document.getElementById("close-slip-modal").onclick = closeModal;
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
  const zoomImg = document.getElementById("slip-zoom-img");
  if (zoomImg) {
    let zoomed = false;
    zoomImg.onclick = () => { zoomed = !zoomed; zoomImg.style.transform = zoomed ? "scale(1.8)" : "scale(1)"; zoomImg.style.cursor = zoomed ? "zoom-out" : "zoom-in"; };
  }
  document.getElementById("download-slip-btn").onclick = () => {
    try {
      const a = document.createElement("a");
      a.href = t.slipUrl;
      const ext = isPdf ? "pdf" : (t.slipMimeType === "image/png" ? "png" : "jpg");
      a.download = `Slip-${t.studentId}-${t.ticketNumber}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch { window.open(t.slipUrl, "_blank"); }
  };
  document.getElementById("modal-approve-btn").onclick = async () => { closeModal(); await approveTicket(t.ticketNumber); };
  document.getElementById("modal-reject-btn").onclick = async () => { closeModal(); await rejectTicket(t.ticketNumber); };
}
async function approveTicket(ticketNumber) { const res = await fetch(`${API_BASE}/api/admin/approve`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ ticketNumber }) }); if (res.ok) { document.getElementById("msg-box").innerHTML = `<div class="alert-ok">Approved ${ticketNumber}</div>`; loadPending(); loadAdminStats(); } else document.getElementById("msg-box").innerHTML = `<div class="alert-err">Approve failed.</div>`; }
async function rejectTicket(ticketNumber) { const reason = prompt("Reject reason?", "Invalid slip") || "Invalid slip"; const res = await fetch(`${API_BASE}/api/admin/reject`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ ticketNumber, reason }) }); if (res.ok) { document.getElementById("msg-box").innerHTML = `<div class="alert-ok">Rejected ${ticketNumber}</div>`; loadPending(); loadAdminStats(); } else document.getElementById("msg-box").innerHTML = `<div class="alert-err">Reject failed.</div>`; }
async function loadAdminStats() { const statsEl = document.getElementById("admin-stats-box"); if (!statsEl) return; try { const res = await fetch(`${API_BASE}/api/admin/stats`, { headers: { "x-admin-token": adminToken } }); const data = await res.json().catch(() => ({})); if (!res.ok) { statsEl.innerHTML = `<span style="color:var(--text-secondary);">Stats load failed</span>`; return; } statsEl.innerHTML = `<span>Total: <b>${data.tickets || 0}</b></span><span>Pending: <b>${data.pending || 0}</b></span><span>Approved: <b>${data.approved || 0}</b></span><span>Verified: <b>${data.verified || 0}</b></span><span>Physical: <b>${data.physical || 0}</b></span><span>Physical IDs: <b>${data.physicalIds || 0}</b></span>`; } catch { statsEl.innerHTML = `<span>Stats unavailable</span>`; } }
async function handleResetDatabase() { const msgBox = document.getElementById("msg-box"); const first = confirm("WARNING! All Tickets + Slips + Physical QRs will be deleted! Continue?"); if (!first) return; const typed = prompt('To confirm, type "RESET":'); if (typed !== "RESET") { alert("Reset Cancelled."); return; } const btn = document.getElementById("reset-db-btn"); if (btn) { btn.disabled = true; btn.textContent = "Deleting..."; } try { const res = await fetch(`${API_BASE}/api/admin/reset-database`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ confirmText: "RESET" }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error || "Reset failed"}</div>`; return; } msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; loadAdminStats(); if (adminTab === "pending") loadPending(); } catch { msgBox.innerHTML = `<div class="alert-err">Reset failed.</div>`; } finally { if (btn) { btn.disabled = false; btn.textContent = "Reset Database"; } } }
async function checkStudentStatus(ticketNumber) { const out = document.getElementById("ticket-output"); if (!out) return; out.innerHTML = `<p>Checking status for ${ticketNumber}...</p>`; try { const res = await fetch(`${API_BASE}/api/tickets/${ticketNumber.trim().toUpperCase()}`); const data = await res.json().catch(() => ({})); if (!res.ok) { out.innerHTML = `<div class="alert-err">Ticket not found.</div>`; return; } if (data.status === "APPROVED" || data.qrImage) { generatedTicket = data; qrImageData = data.qrImage; out.innerHTML = `<div class="pass-preview"> <span class="font-mono-code" style="font-size:12px;color:var(--emerald);font-weight:700;">PASS APPROVED • ${data.ticketNumber}</span> <div style="text-align:center;margin:18px 0;"><img src="${qrImageData}" alt="QR Code" style="width:210px;height:210px;background:#fff;padding:10px;border-radius:14px;display:inline-block;" /></div> <div class="details-grid"> <div class="detail-item"><span>Student Name</span><strong>${data.studentName}</strong></div> <div class="detail-item"><span>Student ID</span><strong>${data.studentId}</strong></div> <div class="detail-item"><span>Faculty</span><strong>${data.faculty}</strong></div> <div class="detail-item"><span>Phone No</span><strong>${data.phoneNo || ""}</strong></div> <div class="detail-item"><span>Student Mail</span><strong>${data.studentMail || ""}</strong></div> <div class="detail-item"><span>Personal Mail</span><strong>${data.personalMail || ""}</strong></div> </div> <button id="download-btn" type="button" class="btn-primary" style="margin-top:18px;">Download QR Ticket Card (PNG)</button> </div>`; document.getElementById("download-btn").onclick = downloadTicketCard; } else if (data.status === "REJECTED") { out.innerHTML = `<div class="alert-err">Slip Rejected: ${data.rejectReason || "Invalid slip"}. Please upload correct slip again.</div>`; } else { out.innerHTML = `<div style="padding:20px;border-radius:14px;border:1.5px solid rgba(245,158,11,0.5);background:rgba(245,158,11,0.1);text-align:center;"> <h3>Slip Under Review</h3> <p>Ticket: <b>${ticketNumber}</b> <button id="copy-ticket-btn-2" type="button" style="margin-left:6px;padding:4px 10px;border-radius:8px;background:#22d3ee;color:#000;font-weight:700;border:none;cursor:pointer;">Copy</button></p> <p>Admin will verify your payslip manually.</p> <button id="check-again-btn" type="button" class="btn-primary" style="margin-top:12px;">Check Status Again</button> </div>`; document.getElementById("check-again-btn").onclick = () => checkStudentStatus(ticketNumber); document.getElementById("copy-ticket-btn-2").onclick = (e) => copyTicketNo(ticketNumber, e.target); } } catch { out.innerHTML = `<div class="alert-err">Unable to check status.</div>`; } }
async function render() {
  await cleanupScanner(); applyTheme(themeMode);
  const isAdminView = viewMode !== "student";
  app.innerHTML = `<div id="campus-bg-wrap" class="bg-campus-layer"><img alt="Horizon Campus" class="bg-campus-img" data-candidates="${CAMPUS_CANDIDATES.join(",")}" data-fallback="#campus-bg-wrap" data-display="block" /></div><div class="bg-campus-scrim"></div><div class="bg-grid-layer"></div><div class="shell-wrap"><div class="main-card"><header class="topbar"><div class="brand-lockup"><img id="header-c2sh-logo" alt="C²SH Logo" class="header-logo-img" data-candidates="${LOGO_CANDIDATES.join(",")}" data-fallback="#header-c2sh-fallback" data-display="grid" /><div id="header-c2sh-fallback" class="shield-badge" data-display="grid" style="display:none;">C²SH</div><div><div class="font-mono-code" style="font-size:11px;color:var(--cyan);letter-spacing:0.1em;font-weight:600;">HORIZON CAMPUS • COMMUNITY OF CYBERSECURITY</div><h1 class="font-display" style="margin:2px 0 0 0;font-size:21px;font-weight:700;">Event Ticket Booking & QR Pass System</h1></div></div><div class="header-actions"><button id="theme-toggle-btn" type="button" class="theme-toggle-btn">${themeMode === "dark" ? "Light Mode" : "Dark Mode"}</button><div class="status-pill"><span class="status-dot"></span>${isAdminView ? "Admin Console" : "Manual Verify Active"}</div>${viewMode === "admin_panel" && adminToken ? `<button id="logout-btn" type="button" class="btn-logout">Logout</button>` : ""}</div></header><div class="hero-strip"><div><div class="hero-title">${isAdminView ? "C²SH Gate Verification & Physical Pass Management" : "Register your student details & bank transfer slip. Admin will verify & approve your QR pass."}</div><div class="hero-subtitle">${isAdminView ? "Authenticated admin actions automatically lock scanned QR tickets in Firestore." : "Your slip will be manually verified by Admin. QR appears only after approval."}</div></div><span class="font-mono-code role-badge">${isAdminView ? "ROLE: ADMIN" : "PASS: STUDENT"}</span></div><div id="msg-box"></div><div id="main-content"></div><footer class="footer-bar"><span>Community of Cybersecurity (C²SH) • Horizon Campus</span>${viewMode === "student" ? `<button id="open-admin-btn" type="button" style="background:rgba(34,211,238,0.12);color:var(--cyan);border:1px solid rgba(34,211,238,0.4);padding:9px 16px;border-radius:999px;cursor:pointer;font-size:13px;font-weight:700;">Admin Team Portal →</button>` : `<button id="back-student-btn" type="button" style="background:linear-gradient(135deg,#22d3ee,#0ea5e9);color:#000;font-weight:800;border:none;padding:10px 18px;border-radius:999px;cursor:pointer;font-size:13px;box-shadow:0 4px 14px rgba(34,211,238,0.35);">← Back to Student Pass Form</button>`}</footer></div></div>`;
  attachFallbackToDomImages();
  document.getElementById("theme-toggle-btn")?.addEventListener("click", toggleTheme);
  const msgBox = document.getElementById("msg-box"); const mainContent = document.getElementById("main-content");
  document.getElementById("open-admin-btn")?.addEventListener("click", () => { viewMode = adminToken ? "admin_panel" : "admin_auth"; render(); });
  document.getElementById("back-student-btn")?.addEventListener("click", () => { viewMode = "student"; render(); });
  document.getElementById("logout-btn")?.addEventListener("click", () => { adminToken = ""; currentAdmin = null; sessionStorage.removeItem("c2sh_admin_token"); sessionStorage.removeItem("c2sh_admin_user"); viewMode = "admin_auth"; render(); });
  if (viewMode === "student") {
    const isPhysical = paymentMode === "physical";
    mainContent.innerHTML = `<div class="pay-box"><div class="pay-box-header"><span class="pay-box-header-title">${ICONS.card} PAYMENT DETAILS</span><span class="pay-box-header-price">TICKET: ${PAYMENT_DETAILS.amount}</span></div><div class="pay-grid"><div class="pay-card"><div class="pay-card-label">${ICONS.bank} Bank Name</div><div class="pay-card-value">${PAYMENT_DETAILS.bankName}</div></div><div class="pay-card"><div class="pay-card-label">Branch</div><div class="pay-card-value">${PAYMENT_DETAILS.branch}</div></div><div class="pay-card"><div class="pay-card-label">Account Name</div><div class="pay-card-value">${PAYMENT_DETAILS.accountName}</div></div><div class="pay-card pay-card-highlight"><div class="pay-card-label" style="color:var(--cyan);">Account Number</div><div class="pay-acc-row"><span class="pay-acc-no">${PAYMENT_DETAILS.accountNumber}</span><button id="copy-acc-btn" type="button" style="background:#22d3ee;color:#000;border:none;padding:6px 12px;border-radius:8px;font-weight:800;cursor:pointer;font-size:12px;white-space:nowrap;display:inline-flex;align-items:center;gap:6px;">${ICONS.copy} Copy</button></div></div></div><div class="pay-note">Transfer <b class="pay-amount">${PAYMENT_DETAILS.amount}</b> to above account & upload slip below. Use <b>Student ID</b> as remark.</div></div><div class="seg-tabs" style="margin-bottom:14px;"><button id="pay-online-btn" type="button" class="seg-btn ${paymentMode === "online" ? "active" : ""}">Online Payment</button><button id="pay-physical-btn" type="button" class="seg-btn ${paymentMode === "physical" ? "active" : ""}">Physical / Cash Payment</button></div>${isPhysical ? `<div style="padding:20px;border:1.5px solid var(--border-hero);border-radius:14px;background:var(--bg-input);"><h3 style="margin:0 0 6px 0;font-size:16px;display:flex;align-items:center;gap:8px;">${ICONS.shield} Physical Ticket</h3><p style="font-size:13px;color:var(--text-secondary);margin:0 0 14px 0;line-height:1.5;">Enter the Physical ID given by Admin. Your details are already saved. QR will generate instantly.</p><label class="field-label">Physical Ticket ID</label><input id="physical-id-input" class="input-control" placeholder="e.g. PHYS-ABC123" style="text-transform:uppercase;margin-top:6px;" /><button id="phys-generate-btn" type="button" class="btn-primary" style="margin-top:14px;">Generate QR Ticket</button><div id="phys-output" style="margin-top:16px;"></div></div>` : `<div style="margin-bottom:16px;padding:14px;border:1.5px solid var(--border-subtle);border-radius:12px;background:var(--bg-input);"><p style="margin:0 0 8px 0;font-weight:600;">Already submitted slip? Check your QR status</p><div style="display:flex;gap:8px;flex-wrap:wrap;"><input id="check-ticket-input" class="input-control" placeholder="Enter Ticket No - e.g. TKT-XXXXXXXX" style="flex:1;min-width:180px;" /><button id="check-ticket-btn" type="button" class="btn-primary" style="width:auto;padding:0 16px;">Check Status</button></div><p style="font-size:12px;color:var(--text-secondary);margin:8px 0 0 0;">Enter your Ticket No given after submit.</p></div><form id="reg-form" class="form-grid"><div class="field-group"><label class="field-label">Student Name</label><input name="studentName" class="input-control" placeholder="Full Name" required /></div><div class="field-group"><label class="field-label">Student ID</label><input name="studentId" class="input-control" placeholder="e.g. ITBNM-XXXX-XXXX" required /></div><div class="field-group field-full"><label class="field-label">Faculty</label><input name="faculty" class="input-control" placeholder="e.g. Faculty of Computing" required /></div><div class="field-group"><label class="field-label">Student Mail</label><input type="email" name="studentMail" class="input-control" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required /></div><div class="field-group"><label class="field-label">Phone No</label><input name="phoneNo" class="input-control" placeholder="0771234567" required /></div><div class="field-group field-full"><label class="field-label">Personal Mail</label><input type="email" name="personalMail" class="input-control" placeholder="name@gmail.com" required /></div><div id="slip-upload-box" class="field-group field-full"><label class="field-label">Bank Transfer Slip (JPG, JPEG, PNG, PDF)</label><div class="upload-zone"><input id="slip-input" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" class="file-input-control" /><img id="slip-preview" class="slip-preview-img" /><div id="slip-file-info" class="font-mono-code" style="display:none;margin-top:8px;font-size:12px;color:var(--emerald);"></div></div></div><div class="field-full" style="margin-top:4px;"><button id="reg-submit" type="submit" class="btn-primary">Submit Slip for Verification</button></div></form><div id="ticket-output"></div>`}`;
    document.getElementById("copy-acc-btn").onclick = (e) => copyTicketNo(PAYMENT_DETAILS.accountNumber, e.currentTarget);
    document.getElementById("pay-online-btn").onclick = () => { paymentMode = "online"; render(); };
    document.getElementById("pay-physical-btn").onclick = () => { paymentMode = "physical"; render(); };
    document.getElementById("phys-generate-btn")?.addEventListener("click", async () => { const physicalId = document.getElementById("physical-id-input").value.trim().toUpperCase(); const out = document.getElementById("phys-output"); const btn = document.getElementById("phys-generate-btn"); if (!physicalId) { msgBox.innerHTML = `<div class="alert-err">Enter Physical ID given by Admin.</div>`; return; } btn.disabled = true; btn.textContent = "Verifying..."; out.innerHTML = `<p>Verifying Physical ID...</p>`; try { const res = await fetch(`${API_BASE}/api/tickets/register-physical`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ physicalId }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { out.innerHTML = `<div class="alert-err">${data.error || "Failed."}</div>`; } else { generatedTicket = data.ticket; qrImageData = data.qrImage; out.innerHTML = `<div class="pass-preview" style="margin-top:0;"><span class="font-mono-code" style="font-size:12px;color:var(--emerald);font-weight:700;">PHYSICAL PASS APPROVED • ${generatedTicket.ticketNumber}</span><div style="text-align:center;margin:18px 0;"><img src="${qrImageData}" style="width:210px;height:210px;background:#fff;padding:10px;border-radius:14px;display:inline-block;" /></div><div class="details-grid"><div class="detail-item"><span>Student Name</span><strong>${generatedTicket.studentName}</strong></div><div class="detail-item"><span>Student ID</span><strong>${generatedTicket.studentId}</strong></div><div class="detail-item"><span>Faculty</span><strong>${generatedTicket.faculty}</strong></div><div class="detail-item"><span>Physical ID</span><strong>${generatedTicket.physicalId}</strong></div></div><button id="download-btn" type="button" class="btn-primary" style="margin-top:18px;">Download QR Ticket Card (PNG)</button></div>`; document.getElementById("download-btn").onclick = downloadTicketCard; } } catch { out.innerHTML = `<div class="alert-err">Unable to connect to backend.</div>`; } finally { btn.disabled = false; btn.textContent = "Generate QR Ticket"; } });
    document.getElementById("check-ticket-btn")?.addEventListener("click", () => { const code = document.getElementById("check-ticket-input").value.trim(); if (!code) { msgBox.innerHTML = `<div class="alert-err">Enter Ticket No first.</div>`; return; } checkStudentStatus(code); });
    document.getElementById("slip-input")?.addEventListener("change", async (e) => { const file = e.target.files?.[0]; if (!file) return; const res = await handleSlipFileSelection(file); slipDataUrl = res.dataUrl; slipMimeType = res.mimeType; slipFileName = res.fileName; const preview = document.getElementById("slip-preview"); const fileInfo = document.getElementById("slip-file-info"); if (slipMimeType === "application/pdf") { preview.style.display = "none"; fileInfo.textContent = `PDF Slip Selected: ${slipFileName}`; fileInfo.style.display = "block"; } else { fileInfo.style.display = "none"; preview.src = slipDataUrl; preview.style.display = "block"; } });
    document.getElementById("reg-form")?.addEventListener("submit", async (e) => { e.preventDefault(); msgBox.innerHTML = ""; const fd = new FormData(e.target); const basePayload = { studentName: fd.get("studentName"), faculty: fd.get("faculty"), studentId: fd.get("studentId"), studentMail: fd.get("studentMail"), phoneNo: fd.get("phoneNo"), personalMail: fd.get("personalMail") }; if (!slipDataUrl) { msgBox.innerHTML = `<div class="alert-err">Please upload a bank transfer slip.</div>`; return; } const submitBtn = document.getElementById("reg-submit"); submitBtn.disabled = true; submitBtn.textContent = "Submitting..."; try { const res = await fetch(`${API_BASE}/api/tickets/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...basePayload, slipUrl: slipDataUrl, slipMimeType, slipFileName }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error || "Failed to submit slip."}</div>`; } else { generatedTicket = data.ticket; qrImageData = ""; document.getElementById("ticket-output").innerHTML = `<div style="padding:20px;border-radius:14px;border:1.5px solid rgba(245,158,11,0.5);background:rgba(245,158,11,0.1);text-align:center;"><h3 style="margin:0;">Slip Under Review</h3><p style="margin:8px 0;">Ticket No: <b>${generatedTicket.ticketNumber}</b> <button id="copy-ticket-btn" type="button" style="margin-left:6px;padding:4px 10px;border-radius:8px;background:#22d3ee;color:#000;font-weight:700;border:none;cursor:pointer;">Copy</button></p><p style="margin:0;font-size:14px;">Admin will verify your payslip manually.</p><button id="check-status-btn" type="button" class="btn-primary" style="margin-top:14px;">Check Status</button></div>`; document.getElementById("check-status-btn").onclick = () => checkStudentStatus(generatedTicket.ticketNumber); document.getElementById("copy-ticket-btn").onclick = (ev) => copyTicketNo(generatedTicket.ticketNumber, ev.currentTarget); document.getElementById("check-ticket-input").value = generatedTicket.ticketNumber; } } catch { msgBox.innerHTML = `<div class="alert-err">Unable to connect to backend.</div>`; } finally { submitBtn.disabled = false; submitBtn.textContent = "Submit Slip for Verification"; } });
  } else if (viewMode === "admin_auth") {
    mainContent.innerHTML = `<div class="operator-bar" style="margin-bottom:14px;"><span>C²SH Gate Team Access</span><span class="font-mono-code" style="color:var(--cyan);font-size:11.5px;">ONLY SUPER ADMIN CAN CREATE ACCOUNTS</span></div><div style="padding:12px;border:1px solid var(--border-subtle);border-radius:10px;background:var(--bg-input);margin-bottom:14px;font-size:12.5px;line-height:1.6;"><b>New Admin?</b> Ask Super Admin to create your account. Temp password will be sent to your Private Gmail. Self-registration is disabled for security.</div><div class="seg-tabs"><button id="atab-login" type="button" class="seg-btn ${authSubTab === "login" ? "active" : ""}">Login</button><button id="atab-reset" type="button" class="seg-btn ${authSubTab === "reset" ? "active" : ""}">Reset Password</button></div><div id="auth-subcontent"></div>`;
    document.getElementById("atab-login").onclick = () => { authSubTab = "login"; render(); };
    document.getElementById("atab-reset").onclick = () => { authSubTab = "reset"; resetStep = "request"; render(); };
    const authSub = document.getElementById("auth-subcontent");
    if (authSubTab === "login") {
      authSub.innerHTML = `<form id="admin-login-form" class="form-grid"><div class="field-group field-full"><label class="field-label">Admin Email (Campus Mail)</label><input name="email" type="email" class="input-control" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required /></div><div class="field-group field-full"><label class="field-label">Password</label><input name="password" type="password" class="input-control" placeholder="Enter password" required /></div><div class="field-group field-full"><button type="submit" class="btn-primary">Login</button></div></form>`;
      document.getElementById("admin-login-form").addEventListener("submit", async (e) => { e.preventDefault(); msgBox.innerHTML = ""; const fd = new FormData(e.target); try { const res = await fetch(`${API_BASE}/api/admin/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: fd.get("email"), password: fd.get("password") }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error || "Invalid"}</div>`; return; } adminToken = data.token; currentAdmin = data.admin; sessionStorage.setItem("c2sh_admin_token", adminToken); sessionStorage.setItem("c2sh_admin_user", JSON.stringify(currentAdmin)); viewMode = "admin_panel"; adminTab = currentAdmin.mustChangePassword ? "change-password" : "scan"; render(); } catch { msgBox.innerHTML = `<div class="alert-err">Unable to connect.</div>`; } });
    } else {
      if (resetStep === "request") {
        authSub.innerHTML = `<form id="forgot-password-form" class="form-grid"><div class="field-group field-full"><label class="field-label">Enter Your Campus Mail</label><input name="email" type="email" class="input-control" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required /><p style="font-size:12px;color:var(--text-secondary);margin:8px 0 0 0;line-height:1.6;">This is only to identify your account.<br><b style="color:var(--text-primary);">Reset code will be sent to your Private Gmail</b> saved during registration, not to Campus Mail. Campus Mail blocks outside emails.</p></div><div class="field-group field-full"><button type="submit" class="btn-primary">Send Reset Code to Private Gmail</button></div></form>`;
        document.getElementById("forgot-password-form").addEventListener("submit", async (e) => { e.preventDefault(); msgBox.innerHTML = ""; const fd = new FormData(e.target); const email = String(fd.get("email") || "").trim(); try { const res = await fetch(`${API_BASE}/api/admin/forgot-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error}</div>`; return; } resetAdminEmail = email; resetStep = "verify"; msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; render(); } catch { msgBox.innerHTML = `<div class="alert-err">Unable to connect.</div>`; } });
      } else {
        authSub.innerHTML = `<form id="reset-password-form" class="form-grid"><p style="font-size:13px;line-height:1.6;">Code sent for: <strong style="color:var(--emerald);">${resetAdminEmail}</strong><br><span style="color:var(--text-secondary);font-size:12px;">Check your Private Gmail (not Campus Mail) for the 6-digit code. Check Spam folder too.</span></p><div class="field-group field-full"><label class="field-label">Admin Email (Campus Mail)</label><input name="email" type="email" class="input-control" required /></div><div class="field-group field-full"><label class="field-label">6-Digit Code (From Private Gmail)</label><input name="code" class="input-control" maxlength="6" required /></div><div class="field-group field-full"><label class="field-label">New Password</label><input name="newPassword" type="password" class="input-control" minlength="6" required /></div><div class="field-group field-full"><button type="submit" class="btn-primary">Update Password</button></div></form>`;
        document.getElementById("reset-password-form").addEventListener("submit", async (e) => { e.preventDefault(); msgBox.innerHTML = ""; const fd = new FormData(e.target); try { const res = await fetch(`${API_BASE}/api/admin/reset-password`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: fd.get("email"), code: fd.get("code"), newPassword: fd.get("newPassword") }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error}</div>`; return; } resetStep = "request"; authSubTab = "login"; msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; render(); } catch { msgBox.innerHTML = `<div class="alert-err">Unable to connect.</div>`; } });
      }
    }
  } else if (viewMode === "admin_panel") {
    mainContent.innerHTML = `<div class="operator-bar"><span>Operator: <strong style="color:var(--emerald);">${currentAdmin?.name || "C²SH Admin"}</strong> ${currentAdmin?.isSuperAdmin ? `<b style="color:var(--cyan);">(SUPER ADMIN)</b>` : ""}</span><span class="font-mono-code" style="color:var(--cyan);font-size:11.5px;">${currentAdmin?.email || ""}</span></div>${!currentAdmin?.hasRecoveryMail ? `<div style="margin:12px 0;padding:14px;border:1.5px solid rgba(245,158,11,0.6);border-radius:12px;background:rgba(245,158,11,0.1);"><p style="margin:0 0 8px 0;font-weight:700;">Recovery Gmail Not Set!</p><div style="display:flex;gap:8px;flex-wrap:wrap;"><input id="recovery-mail-input" class="input-control" placeholder="name@gmail.com" style="flex:1;min-width:180px;" /><button id="save-recovery-btn" type="button" class="btn-primary" style="width:auto;padding:0 16px;">Save</button></div></div>` : `<p style="font-size:12px;">Recovery Gmail: ${currentAdmin.privateMail}</p>`}<div id="admin-stats-box" style="display:flex;gap:14px;flex-wrap:wrap;padding:12px 14px;border:1.5px solid var(--border-subtle);border-radius:12px;background:var(--bg-input);font-size:13px;margin:12px 0;"><span>Loading stats...</span></div><div class="seg-tabs"><button id="atab-scan" type="button" class="seg-btn ${adminTab === "scan" ? "active" : ""}">Entrance Scanner</button><button id="atab-pending" type="button" class="seg-btn ${adminTab === "pending" ? "active" : ""}">Pending Slips</button><button id="atab-phys-reg" type="button" class="seg-btn ${adminTab === "phys-reg" ? "active" : ""}">Physical Register</button><button id="atab-phys" type="button" class="seg-btn ${adminTab === "physical" ? "active" : ""}">Physical QR Bulk</button><button id="atab-history" type="button" class="seg-btn ${adminTab === "history" ? "active" : ""}">Sales History</button>${currentAdmin?.isSuperAdmin ? `<button id="atab-create" type="button" class="seg-btn ${adminTab === "create-admin" ? "active" : ""}">Create Admin</button><button id="atab-manage" type="button" class="seg-btn ${adminTab === "manage-admins" ? "active" : ""}">Manage Admins</button><button id="atab-danger" type="button" class="seg-btn ${adminTab === "danger" ? "active" : ""}" style="color:#fda4af;">Danger Zone</button>` : ""}</div><div id="admin-subcontent"></div>`;
    document.getElementById("save-recovery-btn")?.addEventListener("click", async () => { const pm = document.getElementById("recovery-mail-input").value.trim(); if (!pm) return alert("Enter Gmail"); const res = await fetch(`${API_BASE}/api/admin/set-recovery-mail`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ privateMail: pm }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error}</div>`; return; } currentAdmin.hasRecoveryMail = true; currentAdmin.privateMail = pm; sessionStorage.setItem("c2sh_admin_user", JSON.stringify(currentAdmin)); msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; render(); });
    document.getElementById("atab-scan").onclick = () => { adminTab = "scan"; render(); };
    document.getElementById("atab-pending").onclick = () => { adminTab = "pending"; render(); };
    document.getElementById("atab-phys-reg").onclick = () => { adminTab = "phys-reg"; render(); };
    document.getElementById("atab-phys").onclick = () => { adminTab = "physical"; render(); };
    document.getElementById("atab-history")?.addEventListener("click", () => { adminTab = "history"; render(); });
    document.getElementById("atab-create")?.addEventListener("click", () => { adminTab = "create-admin"; render(); });
    document.getElementById("atab-manage")?.addEventListener("click", () => { adminTab = "manage-admins"; render(); });
    document.getElementById("atab-danger")?.addEventListener("click", () => { adminTab = "danger"; render(); });
    loadAdminStats();
    const sub = document.getElementById("admin-subcontent");
    if (adminTab === "change-password" || currentAdmin?.mustChangePassword) {
      sub.innerHTML = `<div style="padding:20px;border:1.5px solid rgba(245,158,11,0.5);border-radius:14px;background:rgba(245,158,11,0.08);"><h3 style="margin:0 0 6px 0;">Change Temporary Password</h3><p style="font-size:13px;color:var(--text-secondary);margin:0 0 14px 0;">You are using a temporary password. Change it to continue.</p><form id="change-pass-form" class="form-grid"><div class="field-group field-full"><label class="field-label">Temporary Password</label><input name="currentPassword" type="password" class="input-control" required /></div><div class="field-group field-full"><label class="field-label">New Password</label><input name="newPassword" type="password" class="input-control" minlength="6" required /></div><div class="field-group field-full"><button type="submit" class="btn-primary">Change Password & Continue</button></div></form></div>`;
      document.getElementById("change-pass-form").addEventListener("submit", async (e) => { e.preventDefault(); const fd = new FormData(e.target); const res = await fetch(`${API_BASE}/api/admin/change-password`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ currentPassword: fd.get("currentPassword"), newPassword: fd.get("newPassword") }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error}</div>`; return; } currentAdmin.mustChangePassword = false; sessionStorage.setItem("c2sh_admin_user", JSON.stringify(currentAdmin)); msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; adminTab = "scan"; render(); });
      return;
    }
    if (adminTab === "scan") {
      sub.innerHTML = `<div class="form-grid" style="margin-bottom:16px;"><div class="field-group"><label class="field-label">Scan QR Image File</label><div class="upload-zone" style="padding:12px;"><input id="qr-file-input" type="file" accept="image/*" class="file-input-control" style="width:100%;" /></div></div><div class="field-group"><label class="field-label">Manual Ticket Code Lookup</label><div style="display:flex;gap:8px;"><input id="manual-code-input" class="input-control" placeholder="Paste TKT-... code" /><button id="manual-verify-btn" type="button" class="btn-primary" style="width:auto;padding:0 16px;">Verify</button></div></div></div><div id="qr-reader" style="margin-bottom:16px;"></div><div id="scan-result"></div>`;
      document.getElementById("manual-verify-btn").onclick = () => { verifyCode(document.getElementById("manual-code-input").value); };
      document.getElementById("qr-file-input").addEventListener("change", async (e) => { const file = e.target.files?.[0]; if (!file) return; const { Html5Qrcode } = await import("html5-qrcode"); const tempScanner = new Html5Qrcode("qr-reader"); try { const decodedText = await tempScanner.scanFile(file, true); await verifyCode(decodedText); } catch { document.getElementById("scan-result").innerHTML = `<div class="alert-err">Unable to read QR.</div>`; } finally { tempScanner.clear().catch(() => {}); } });
      initScanner();
    } else if (adminTab === "pending") {
      sub.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;flex-wrap:wrap;gap:8px;"><h3 style="margin:0;">Pending Slips</h3><button id="refresh-pending-btn" type="button" class="btn-primary" style="width:auto;padding:8px 14px;">Refresh</button></div><div id="pending-list"></div>`;
      document.getElementById("refresh-pending-btn").onclick = loadPending; loadPending();
    } else if (adminTab === "phys-reg") {
      sub.innerHTML = `<div style="padding:16px;border:1.5px solid rgba(34,211,238,0.4);border-radius:14px;background:rgba(34,211,238,0.05);margin-bottom:16px;"><h3 style="margin:0 0 4px 0;">Physical Register - Cash Payer</h3><p style="font-size:13px;color:var(--text-secondary);margin:0 0 14px 0;">Collect cash from student, enter details and generate ID. Give this ID to the student.</p><form id="phys-reg-form" class="form-grid"><div class="field-group"><label class="field-label">Student Name</label><input name="studentName" class="input-control" placeholder="Full Name" required /></div><div class="field-group"><label class="field-label">Student ID</label><input name="studentId" class="input-control" placeholder="ITBNM-XXXX-XXXX" required /></div><div class="field-group field-full"><label class="field-label">Faculty</label><input name="faculty" class="input-control" placeholder="Faculty of Computing" required /></div><div class="field-group"><label class="field-label">Student Mail</label><input name="studentMail" type="email" class="input-control" placeholder="ITBNM-...@horizoncampus.edu.lk" required /></div><div class="field-group"><label class="field-label">Phone No</label><input name="phoneNo" class="input-control" placeholder="0771234567" required /></div><div class="field-group field-full"><label class="field-label">Personal Mail</label><input name="personalMail" type="email" class="input-control" placeholder="name@gmail.com" required /></div><div class="field-group field-full"><button type="submit" class="btn-primary">Generate Physical ID</button></div></form><div id="phys-id-result"></div></div><h3 style="margin:0 0 10px 0;">Recent Physical IDs</h3><div id="phys-id-list"><p>Loading...</p></div>`;
      document.getElementById("phys-reg-form").addEventListener("submit", async (e) => { e.preventDefault(); const fd = new FormData(e.target); const payload = { studentName: fd.get("studentName"), studentId: fd.get("studentId"), faculty: fd.get("faculty"), studentMail: fd.get("studentMail"), phoneNo: fd.get("phoneNo"), personalMail: fd.get("personalMail") }; try { const res = await fetch(`${API_BASE}/api/admin/physical-register`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify(payload) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error}</div>`; return; } document.getElementById("phys-id-result").innerHTML = `<div style="padding:16px;border-radius:12px;background:rgba(16,185,129,0.12);border:1.5px solid rgba(16,185,129,0.5);text-align:center;"><p style="margin:0;">Physical ID for <b>${payload.studentName}</b></p><h2 style="margin:8px 0;letter-spacing:2px;overflow-wrap:anywhere;">${data.physicalId}</h2><button id="copy-phys-id-btn" type="button" style="padding:8px 16px;border-radius:8px;background:#22d3ee;color:#000;font-weight:800;border:none;cursor:pointer;">Copy ID</button><p style="font-size:12px;margin:8px 0 0 0;">Give this ID to the student. Student must select Physical Payment and enter this ID to get QR.</p></div>`; document.getElementById("copy-phys-id-btn").onclick = (ev) => copyTicketNo(data.physicalId, ev.currentTarget); e.target.reset(); loadPhysicalIds(); loadAdminStats(); } catch { msgBox.innerHTML = `<div class="alert-err">Failed to generate.</div>`; } });
      async function loadPhysicalIds() { const listEl = document.getElementById("phys-id-list"); if (!listEl) return; try { const res = await fetch(`${API_BASE}/api/admin/physical-ids`, { headers: { "x-admin-token": adminToken } }); const list = await res.json().catch(() => []); if (!list.length) { listEl.innerHTML = `<p>No Physical IDs yet.</p>`; return; } listEl.innerHTML = list.slice(0, 20).map((p) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--border-subtle);border-radius:10px;margin-bottom:8px;background:var(--bg-input);"><span style="overflow-wrap:anywhere;"><b>${p.physicalId}</b> - ${p.studentName} (${p.studentId})</span><span style="font-size:12px;padding:4px 10px;border-radius:999px;background:${p.used ? "rgba(16,185,129,0.2)" : "rgba(245,158,11,0.2)"};white-space:nowrap;">${p.used ? "USED" : "ISSUED"}</span></div>`).join(""); } catch { listEl.innerHTML = `<p>Failed to load.</p>`; } }
      loadPhysicalIds();
    } else if (adminTab === "physical") {
      sub.innerHTML = `<form id="phys-form" class="form-grid"><div class="field-group field-full"><label class="field-label">Number of Physical Ticket QRs (1 – 1000)</label><input id="phys-count" type="number" min="1" max="1000" value="25" class="input-control" required /></div><div class="field-group field-full"><button id="phys-btn" type="submit" class="btn-primary">Generate & Download ZIP</button></div></form>`;
      document.getElementById("phys-form").addEventListener("submit", async (e) => { e.preventDefault(); msgBox.innerHTML = ""; const count = Number(document.getElementById("phys-count").value); const btn = document.getElementById("phys-btn"); btn.disabled = true; btn.textContent = "Generating..."; try { const res = await fetch(`${API_BASE}/api/tickets/physical-bulk`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ count }) }); if (!res.ok) { const err = await res.json().catch(() => ({})); msgBox.innerHTML = `<div class="alert-err">${err.error}</div>`; return; } const blob = await res.blob(); const url = window.URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `c2sh-physical-qr-${count}.zip`; a.click(); window.URL.revokeObjectURL(url); loadAdminStats(); } catch { msgBox.innerHTML = `<div class="alert-err">Error downloading ZIP.</div>`; } finally { btn.disabled = false; btn.textContent = "Generate & Download ZIP"; } });
    } else if (adminTab === "history") {
      sub.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;"><h3 style="margin:0;">Ticket Sales History</h3><div style="display:flex;gap:8px;flex-wrap:wrap;"><input id="history-search" class="input-control" placeholder="Search name / ID / ticket..." style="width:220px;padding:9px 12px;" /><select id="history-filter" class="input-control" style="width:auto;padding:9px 12px;"><option value="ALL">All Tickets</option><option value="ONLINE">Online Only</option><option value="PHYSICAL">Physical Only</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="VERIFIED">Verified / Used</option></select><button id="refresh-history-btn" type="button" class="btn-primary" style="width:auto;padding:9px 16px;">Refresh</button><button id="export-history-btn" type="button" class="btn-primary" style="width:auto;padding:9px 16px;background:#16a34a;">Export CSV / Excel</button></div></div><div id="history-stats" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;"></div><div id="history-list"><p>Loading history...</p></div>`;
      async function loadHistory() {
        const listEl = document.getElementById("history-list");
        const statsEl = document.getElementById("history-stats");
        try {
          const res = await fetch(`${API_BASE}/api/admin/history`, { headers: { "x-admin-token": adminToken } });
          const list = await res.json().catch(() => []);
          let all = Array.isArray(list) ? list : [];
          const search = (document.getElementById("history-search")?.value || "").toLowerCase();
          const filter = document.getElementById("history-filter")?.value || "ALL";
          let filtered = all.filter(t => {
            if (filter === "ONLINE" && t.type !== "student") return false;
            if (filter === "PHYSICAL" && !(t.type === "physical" || t.type === "physical-bulk")) return false;
            if (filter !== "ALL" && filter !== "ONLINE" && filter !== "PHYSICAL" && t.status !== filter) return false;
            if (search && !`${t.studentName||""} ${t.studentId||""} ${t.ticketNumber||""} ${t.phoneNo||""}`.toLowerCase().includes(search)) return false;
            return true;
          });
          const total = all.length;
          const online = all.filter(t => t.type === "student").length;
          const phys = all.filter(t => t.type === "physical" || t.type === "physical-bulk").length;
          const verified = all.filter(t => t.status === "VERIFIED" || t.used).length;
          statsEl.innerHTML = `<span style="padding:8px 14px;border-radius:10px;background:var(--bg-input);border:1px solid var(--border-subtle);font-size:13px;">Total: <b>${total}</b></span><span style="padding:8px 14px;border-radius:10px;background:rgba(34,211,238,0.1);border:1px solid rgba(34,211,238,0.3);font-size:13px;">Online: <b>${online}</b></span><span style="padding:8px 14px;border-radius:10px;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);font-size:13px;">Physical: <b>${phys}</b></span><span style="padding:8px 14px;border-radius:10px;background:rgba(16,185,129,0.1);border:1px solid rgba(16,185,129,0.3);font-size:13px;">Verified: <b>${verified}</b></span>`;
          if (!filtered.length) { listEl.innerHTML = `<p>No tickets found.</p>`; return; }
          listEl.innerHTML = filtered.slice(0, 100).map(t => {
            const isPhys = t.type === "physical" || t.type === "physical-bulk";
            const statusColor = t.status === "VERIFIED" ? "#10b981" : t.status === "APPROVED" ? "#22d3ee" : t.status === "PENDING" ? "#f59e0b" : t.status === "REJECTED" ? "#f43f5e" : "#94a3b8";
            const date = t.createdAt ? new Date(t.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "-";
            return `<div style="border:1.5px solid var(--border-subtle);padding:14px;border-radius:12px;margin-bottom:10px;background:var(--bg-input);"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;"><b style="overflow-wrap:anywhere;">${t.studentName || "Physical Bulk QR"} - ${t.studentId || ""}</b><span style="font-size:12px;padding:4px 10px;border-radius:999px;background:${statusColor}22;color:${statusColor};border:1px solid ${statusColor}55;font-weight:700;">${t.status || "ISSUED"} • ${isPhys ? "PHYSICAL" : "ONLINE"}</span></div><p style="font-size:12.5px;color:var(--text-secondary);margin:6px 0;overflow-wrap:anywhere;line-height:1.6;">Ticket: <b style="color:var(--text-primary);">${t.ticketNumber}</b> | Faculty: ${t.faculty || "-"} | Phone: ${t.phoneNo || "-"}<br>Student Mail: ${t.studentMail || "-"} | Personal: ${t.personalMail || "-"}<br>Created: ${date} ${t.physicalId ? `| Physical ID: <b>${t.physicalId}</b>` : ""}</p><div style="font-size:12px;display:flex;gap:14px;flex-wrap:wrap;border-top:1px solid var(--border-subtle);padding-top:8px;"><span>Sold / Created By: <b style="color:var(--emerald);">${t.createdByName || t.createdBy || "Student (Online)"}</b></span>${t.approvedBy ? `<span>Approved By: <b style="color:var(--cyan);">${t.approvedByName || t.approvedBy}</b></span>` : ""}${t.verifiedBy ? `<span>Verified By: <b style="color:#f59e0b;">${t.verifiedByName || t.verifiedBy}</b></span>` : ""}</div></div>`;
          }).join("");
        } catch { listEl.innerHTML = `<div class="alert-err">Failed to load history.</div>`; }
      }
      document.getElementById("refresh-history-btn").onclick = loadHistory;
      document.getElementById("history-search").oninput = loadHistory;
      document.getElementById("history-filter").onchange = loadHistory;
      document.getElementById("export-history-btn").onclick = async () => {
        try {
          const btn = document.getElementById("export-history-btn");
          btn.textContent = "Exporting..."; btn.disabled = true;
          const res = await fetch(`${API_BASE}/api/admin/history`, { headers: { "x-admin-token": adminToken } });
          const all = await res.json().catch(() => []);
          const filter = document.getElementById("history-filter")?.value || "ALL";
          const search = (document.getElementById("history-search")?.value || "").toLowerCase();
          let data = (Array.isArray(all) ? all : []).filter(t => {
            if (filter === "ONLINE" && t.type !== "student") return false;
            if (filter === "PHYSICAL" && !(t.type === "physical" || t.type === "physical-bulk")) return false;
            if (filter !== "ALL" && filter !== "ONLINE" && filter !== "PHYSICAL" && t.status !== filter) return false;
            if (search && !`${t.studentName||""} ${t.studentId||""} ${t.ticketNumber||""}`.toLowerCase().includes(search)) return false;
            return true;
          });
          if (!data.length) { alert("No data to export!"); btn.textContent = "Export CSV / Excel"; btn.disabled = false; return; }
          const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
          const headers = ["Ticket Number","Type","Status","Student Name","Student ID","Faculty","Student Mail","Phone No","Personal Mail","Physical ID","Created At","Sold / Created By","Approved By","Verified By"];
          const rows = data.map(t => [ t.ticketNumber || "", (t.type === "physical" || t.type === "physical-bulk") ? "PHYSICAL" : "ONLINE", t.status || "ISSUED", t.studentName || "Physical Bulk QR", t.studentId || "", t.faculty || "", t.studentMail || "", t.phoneNo || "", t.personalMail || "", t.physicalId || "", t.createdAt ? new Date(t.createdAt).toLocaleString("en-GB") : "", t.createdByName || t.createdBy || "Student (Online)", t.approvedByName || t.approvedBy || "", t.verifiedByName || t.verifiedBy || "" ]);
          let csv = "\uFEFF" + headers.map(esc).join(",") + "\n" + rows.map(r => r.map(esc).join(",")).join("\n");
          const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          const today = new Date().toISOString().slice(0,10);
          a.href = url; a.download = `C2SH-Sales-History-${today}.csv`; a.click(); URL.revokeObjectURL(url);
          btn.textContent = "Export CSV / Excel"; btn.disabled = false;
        } catch { alert("Export failed!"); const b = document.getElementById("export-history-btn"); if(b){ b.textContent = "Export CSV / Excel"; b.disabled = false; } }
      };
      loadHistory();
    } else if (adminTab === "create-admin") {
      sub.innerHTML = `<div style="padding:16px;border:1px solid var(--border-subtle);border-radius:14px;background:var(--bg-input);"><h3 style="margin:0 0 4px 0;">Create New Admin</h3><p style="font-size:13px;color:var(--text-secondary);margin:0 0 14px 0;">Temp password will be sent to their Private Gmail. Only Super Admin can do this.</p><form id="create-admin-form" class="form-grid"><div class="field-group field-full"><label class="field-label">Full Name</label><input name="name" class="input-control" required /></div><div class="field-group field-full"><label class="field-label">Campus Mail</label><input name="email" type="email" class="input-control" placeholder="ITBNM-...@horizoncampus.edu.lk" required /></div><div class="field-group field-full"><label class="field-label">Private Gmail</label><input name="privateMail" type="email" class="input-control" placeholder="name@gmail.com" required /></div><div class="field-group field-full"><button type="submit" class="btn-primary">Create Admin & Send Temp Password</button></div></form></div>`;
      document.getElementById("create-admin-form").addEventListener("submit", async (e) => { e.preventDefault(); const fd = new FormData(e.target); const res = await fetch(`${API_BASE}/api/admin/create-admin`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ name: fd.get("name"), email: fd.get("email"), privateMail: fd.get("privateMail") }) }); const data = await res.json().catch(() => ({})); if (!res.ok) { msgBox.innerHTML = `<div class="alert-err">${data.error}</div>`; return; } msgBox.innerHTML = `<div class="alert-ok">${data.message}</div>`; e.target.reset(); });
    } else if (adminTab === "manage-admins") {
      sub.innerHTML = `<h3>Manage Admins</h3><div id="admin-list"><p>Loading...</p></div>`;
      (async () => { const res = await fetch(`${API_BASE}/api/admin/list`, { headers: { "x-admin-token": adminToken } }); const list = await res.json().catch(() => []); document.getElementById("admin-list").innerHTML = list.map(a => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:12px;border:1px solid var(--border-subtle);border-radius:10px;margin-bottom:8px;background:var(--bg-input);"><span><b>${a.name}</b> - ${a.email} ${a.isSuperAdmin ? "<b style='color:var(--cyan);'>(SUPER ADMIN)</b>" : ""}</span>${!a.isSuperAdmin ? `<button data-del="${a.email}" type="button" class="btn-primary" style="background:#dc2626;width:auto;padding:8px 14px;">Delete</button>` : ""}</div>`).join(""); document.querySelectorAll("[data-del]").forEach(btn => btn.onclick = async () => { if (!confirm("Delete " + btn.dataset.del + "?")) return; await fetch(`${API_BASE}/api/admin/delete-admin`, { method: "POST", headers: { "Content-Type": "application/json", "x-admin-token": adminToken }, body: JSON.stringify({ email: btn.dataset.del }) }); render(); }); })();
    } else if (adminTab === "danger") {
      if (!currentAdmin?.isSuperAdmin) {
        sub.innerHTML = `<div class="alert-err">Access denied. Only Super Admin can access Danger Zone.</div>`;
      } else {
        sub.innerHTML = `<div style="margin:12px 0;padding:20px;border:1.5px solid rgba(244,63,94,0.6);border-radius:14px;background:rgba(244,63,94,0.08);"><h3 style="margin:0 0 6px 0;color:#fda4af;">Danger Zone - Super Admin Only</h3><p style="font-size:14px;">All Tickets + Physical QRs + Physical IDs will be deleted. Admin accounts will not be deleted.</p><button id="reset-db-btn" type="button" class="btn-primary" style="background:#dc2626;width:auto;padding:12px 20px;">Reset Database</button></div>`;
        document.getElementById("reset-db-btn").onclick = handleResetDatabase;
      }
    }
  }
}
startSeasonalEffect();
render();
setTimeout(showFlyerPopup, 400);
