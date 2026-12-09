import { Html5QrcodeScanner } from "html5-qrcode";

const API_BASE = (import.meta.env?.VITE_API_URL || "").replace(/\/+$/, "");
const app = document.querySelector("#app");

const urlParams = new URLSearchParams(window.location.search);
let adminToken = sessionStorage.getItem("c2sh_admin_token") || "";
let currentAdmin = JSON.parse(sessionStorage.getItem("c2sh_admin_user") || "null");

let viewMode =
  urlParams.get("admin") === "1"
    ? adminToken
      ? "admin_panel"
      : "admin_auth"
    : "student"; // "student" | "admin_auth" | "admin_panel"

let authSubTab = "login"; // "login" | "register" | "reset"
let resetStep = "request"; // "request" | "verify"
let resetAdminEmail = "";
let adminTab = "scan"; // "scan" | "physical"
let isLightMode = false;

let generatedTicket = null;
let qrImageData = "";
let slipDataUrl = "";
let slipFileName = "";
let slipMimeType = "";
let scannerInstance = null;
let lastScanned = { code: "", time: 0 };

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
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

async function handleSlipFileSelection(file) {
  if (!file) return { dataUrl: "", mimeType: "image/jpeg", fileName: "" };
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (isPdf) {
    const dataUrl = await readFileAsDataUrl(file);
    return { dataUrl, mimeType: "application/pdf", fileName: file.name };
  }
  const dataUrl = await compressImageToDataUrl(file);
  return { dataUrl, mimeType: "image/jpeg", fileName: file.name };
}

function downloadTicketCard() {
  if (!generatedTicket || !qrImageData) return;

  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 840;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#060b14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#00f0ff";
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, 592, 792);

  ctx.fillStyle = "#0f172a";
  ctx.fillRect(28, 28, 584, 784);

  ctx.fillStyle = "#00f0ff";
  ctx.font = "bold 24px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("C²SH // HORIZON CAMPUS", 60, 78);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "15px system-ui, sans-serif";
  ctx.fillText(
    `Event Ticket Pass • ${generatedTicket.ticketNumber}`,
    60,
    108
  );

  const qrImg = new Image();
  qrImg.onload = () => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(180, 135, 280, 280);
    ctx.drawImage(qrImg, 190, 145, 260, 260);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 17px system-ui, sans-serif";
    const lines = [
      `Student Name : ${generatedTicket.studentName}`,
      `Student ID   : ${generatedTicket.studentId}`,
      `Faculty      : ${generatedTicket.faculty}`,
      `Student Mail : ${generatedTicket.studentMail}`,
      `Phone No     : ${generatedTicket.phoneNo}`,
      `Personal Mail: ${generatedTicket.personalMail}`,
    ];

    let y = 468;
    for (const line of lines) {
      ctx.fillText(line, 60, y);
      y += 42;
    }

    ctx.fillStyle = "#10b981";
    ctx.font = "bold 14px ui-monospace, monospace";
    ctx.fillText("VERIFIED BY C²SH SECURITY GATE SYSTEM", 60, 765);

    const a = document.createElement("a");
    a.download = `C2SH-${generatedTicket.studentId}-${generatedTicket.ticketNumber}.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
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

  resultEl.innerHTML = `<p style="color:#38bdf8;">Verifying ticket with system...</p>`;
  try {
    const res = await fetch(`${API_BASE}/api/tickets/scan`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-token": adminToken,
      },
      body: JSON.stringify({ ticketCode: code.trim() }),
    });
    const data = await res.json();
    const ok = data.status === "VERIFIED";
    const t = data.ticket;

    resultEl.innerHTML = `
      <div style="padding:18px;border-radius:12px;border:1.5px solid ${
        ok ? "#10b981" : "#ef4444"
      };background:${
        ok ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)"
      };text-align:left;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <h3 style="margin:0;color:${
            ok ? "#34d399" : "#f87171"
          };">${ok ? "AUTO VERIFIED — ENTRY ALLOWED" : "BLOCKED — " + data.status}</h3>
          <span style="font-size:12px;padding:3px 8px;border-radius:999px;background:#0f172a;border:1px solid #334155;color:#cbd5e1;">${
            t ? t.ticketNumber : "N/A"
          }</span>
        </div>
        <p style="margin:0 0 12px 0;color:#e2e8f0;">${data.message}</p>
        ${
          t
            ? `
          <div style="display:grid;gap:6px;font-size:14px;color:#cbd5e1;background:#0b1220;padding:12px;border-radius:8px;border:1px solid #1e293b;">
            <div><strong style="color:#94a3b8;">Student Name:</strong> ${t.studentName}</div>
            <div><strong style="color:#94a3b8;">Student ID:</strong> ${t.studentId}</div>
            <div><strong style="color:#94a3b8;">Faculty:</strong> ${t.faculty}</div>
            <div><strong style="color:#94a3b8;">Student Mail:</strong> ${t.studentMail || "N/A"}</div>
            <div><strong style="color:#94a3b8;">Phone No:</strong> ${t.phoneNo || "N/A"}</div>
            <div><strong style="color:#94a3b8;">Personal Mail:</strong> ${t.personalMail || "N/A"}</div>
            <div><strong style="color:#94a3b8;">Ticket Type:</strong> ${t.type}</div>
          </div>
        `
            : ""
        }
      </div>
    `;
  } catch {
    resultEl.innerHTML = `<p style="color:#f87171;">Unable to connect to the backend server.</p>`;
  }
}

async function render() {
  await cleanupScanner();

  const cardBg = isLightMode
    ? "rgba(255,255,255,0.92)"
    : "rgba(13,22,38,0.88)";
  const textColor = isLightMode ? "#0f172a" : "#f1f5f9";
  const mutedColor = isLightMode ? "#475569" : "#94a3b8";
  const inputBg = isLightMode ? "#f8fafc" : "#0a1220";
  const inputBorder = isLightMode ? "#cbd5e1" : "#24344d";
  const surfaceBg = isLightMode ? "#f1f5f9" : "#09101d";

  const inputStyle = `width:100%;box-sizing:border-box;padding:12px 14px;border-radius:8px;border:1px solid ${inputBorder};background:${inputBg};color:${textColor};font-size:14px;outline:none;`;
  const primaryBtn =
    "width:100%;box-sizing:border-box;padding:13px 18px;border-radius:8px;border:none;background:linear-gradient(90deg,#14b8a6,#10b981);color:#041214;font-weight:700;font-size:14px;cursor:pointer;letter-spacing:0.2px;";

  app.innerHTML = `
    <div style="min-height:100vh;background:linear-gradient(rgba(6,12,24,0.72),rgba(6,12,24,0.82)),url('/horizon-campus.jpg') center/cover fixed no-repeat;color:${textColor};font-family:Inter,system-ui,-apple-system,sans-serif;padding:28px 14px;">
      <div style="max-width:620px;margin:0 auto;background:${cardBg};backdrop-filter:blur(12px);border:1px solid rgba(45,212,191,0.22);padding:26px;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,0.55);">

        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:14px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <div style="width:48px;height:48px;border-radius:10px;background:#08101c;border:1px solid rgba(45,212,191,0.35);display:flex;align-items:center;justify-content:center;font-weight:800;color:#2dd4bf;font-size:14px;flex-shrink:0;">C²SH</div>
            <div>
              <div style="font-size:11px;font-weight:700;letter-spacing:1.3px;color:#2dd4bf;text-transform:uppercase;">HORIZON CAMPUS • COMMUNITY OF CYBERSECURITY</div>
              <h1 style="font-size:22px;margin:3px 0 0 0;font-weight:800;line-height:1.25;">Event Ticket Booking & QR Pass System</h1>
            </div>
          </div>
          ${
            viewMode === "admin_panel" && adminToken
              ? `<button id="logout-btn" type="button" style="font-size:11px;padding:6px 10px;border-radius:8px;border:1px solid #ef4444;background:rgba(239,68,68,0.14);color:#fca5a5;cursor:pointer;">Logout</button>`
              : ""
          }
        </div>

        <div style="display:flex;align-items:center;gap:8px;margin-bottom:18px;flex-wrap:wrap;">
          <button id="theme-toggle-btn" type="button" style="padding:6px 12px;border-radius:8px;border:1px solid ${inputBorder};background:${surfaceBg};color:${textColor};font-size:12px;font-weight:600;cursor:pointer;">
            ${isLightMode ? "🌙 Dark Mode" : "☀ Light Mode"}
          </button>
          <span style="font-size:11px;padding:6px 11px;border-radius:8px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);color:#34d399;font-weight:700;letter-spacing:0.6px;">
            ${viewMode === "student" ? "● AUTO-QR ACTIVE" : "● ADMIN CONSOLE"}
          </span>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;border-radius:10px;background:${surfaceBg};border:1px solid ${inputBorder};margin-bottom:18px;">
          <div>
            <div style="font-size:14px;font-weight:700;">
              ${
                viewMode === "student"
                  ? "Register your student details & bank transfer slip to receive your instant QR pass."
                  : "C²SH Gate Verification & Physical Pass Management"
              }
            </div>
            <div style="font-size:12px;color:${mutedColor};margin-top:2px;">
              ${
                viewMode === "student"
                  ? "Single-use QR verification is handled automatically at the entrance."
                  : "Authenticated admin actions automatically lock scanned QR tickets in Firestore."
              }
            </div>
          </div>
          <span style="font-size:11px;padding:5px 9px;border-radius:6px;border:1px solid rgba(45,212,191,0.35);color:#2dd4bf;font-weight:700;white-space:nowrap;">
            ${viewMode === "student" ? "PASS: STUDENT" : "ROLE: ADMIN"}
          </span>
        </div>

        <div id="msg-box"></div>
        <div id="main-content"></div>

        <div style="margin-top:22px;padding-top:14px;border-top:1px solid ${inputBorder};display:flex;justify-content:space-between;align-items:center;font-size:12px;color:${mutedColor};">
          <span>Community of Cybersecurity — Horizon Campus</span>
          ${
            viewMode === "student"
              ? `<button id="open-admin-btn" type="button" style="background:none;border:none;color:${mutedColor};cursor:pointer;text-decoration:underline;font-size:12px;">Admin Team Portal</button>`
              : `<button id="back-student-btn" type="button" style="background:none;border:none;color:#2dd4bf;cursor:pointer;text-decoration:underline;font-size:12px;">← Back to Student Pass</button>`
          }
        </div>
      </div>
    </div>
  `;

  const msgBox = document.getElementById("msg-box");
  const mainContent = document.getElementById("main-content");

  document.getElementById("theme-toggle-btn")?.addEventListener("click", () => {
    isLightMode = !isLightMode;
    render();
  });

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
      <form id="reg-form" style="display:flex;flex-direction:column;gap:12px;">
        <div>
          <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Student Name</label>
          <input name="studentName" placeholder="Student Name" required style="${inputStyle}" />
        </div>
        <div>
          <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Student ID</label>
          <input name="studentId" placeholder="ITBNM-2548-2147" required style="${inputStyle}" />
        </div>
        <div>
          <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Faculty</label>
          <input name="faculty" placeholder="Faculty of Computing" required style="${inputStyle}" />
        </div>
        <div>
          <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Student Mail</label>
          <input type="email" name="studentMail" placeholder="id@horizoncampus.edu.lk" required style="${inputStyle}" />
        </div>
        <div>
          <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Phone No</label>
          <input name="phoneNo" placeholder="0771234567" required style="${inputStyle}" />
        </div>
        <div>
          <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Personal Mail</label>
          <input type="email" name="personalMail" placeholder="name@gmail.com" required style="${inputStyle}" />
        </div>

        <label style="display:flex;flex-direction:column;gap:6px;font-size:13px;color:${mutedColor};background:${surfaceBg};padding:12px 14px;border-radius:8px;border:1px dashed ${inputBorder};">
          <span>Upload Bank Transfer Slip (JPG, JPEG, PNG, PDF)</span>
          <input id="slip-input" type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" required style="color:${mutedColor};font-size:13px;" />
        </label>
        <img id="slip-preview" style="display:none;max-height:160px;border-radius:8px;object-fit:contain;border:1px solid ${inputBorder};" />
        <div id="slip-file-info" style="display:none;font-size:12px;color:#34d399;padding:8px 12px;border-radius:8px;background:${surfaceBg};border:1px solid ${inputBorder};"></div>

        <button id="reg-submit" type="submit" style="${primaryBtn};margin-top:4px;">Generate Entry QR Pass</button>
      </form>
      <div id="ticket-output"></div>
    `;

    document.getElementById("slip-input").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const result = await handleSlipFileSelection(file);
      slipDataUrl = result.dataUrl;
      slipMimeType = result.mimeType;
      slipFileName = result.fileName;

      const preview = document.getElementById("slip-preview");
      const fileInfo = document.getElementById("slip-file-info");

      if (slipMimeType === "application/pdf") {
        preview.style.display = "none";
        fileInfo.textContent = `PDF Slip Selected: ${slipFileName}`;
        fileInfo.style.display = "block";
      } else {
        fileInfo.style.display = "none";
        preview.src = slipDataUrl;
        preview.style.display = "block";
      }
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
        slipMimeType,
        slipFileName,
      };

      if (!payload.slipUrl) {
        msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">Please upload a bank transfer slip (JPG, JPEG, PNG, or PDF).</div>`;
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
        const data = await res.json();
        if (!res.ok) {
          msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">${data.error}</div>`;
        } else {
          generatedTicket = data.ticket;
          qrImageData = data.qrImage;

          document.getElementById("ticket-output").innerHTML = `
            <div style="margin-top:22px;padding:20px;border-radius:12px;background:${surfaceBg};border:1px solid rgba(16,185,129,0.4);text-align:center;">
              <div style="font-size:12px;color:#34d399;font-weight:700;letter-spacing:1px;">PASS ISSUED • ${generatedTicket.ticketNumber}</div>
              <img src="${qrImageData}" alt="QR Code" style="width:200px;height:200px;background:#fff;padding:10px;border-radius:10px;margin:14px auto;display:block;" />
              <div style="text-align:left;font-size:13.5px;line-height:1.75;color:${textColor};background:${inputBg};padding:14px;border-radius:10px;border:1px solid ${inputBorder};">
                <div><strong style="color:${mutedColor};">Name:</strong> ${generatedTicket.studentName}</div>
                <div><strong style="color:${mutedColor};">Faculty:</strong> ${generatedTicket.faculty}</div>
                <div><strong style="color:${mutedColor};">Student ID:</strong> ${generatedTicket.studentId}</div>
                <div><strong style="color:${mutedColor};">Student Mail:</strong> ${generatedTicket.studentMail}</div>
                <div><strong style="color:${mutedColor};">Phone No:</strong> ${generatedTicket.phoneNo}</div>
                <div><strong style="color:${mutedColor};">Personal Mail:</strong> ${generatedTicket.personalMail}</div>
              </div>
              <button id="download-btn" type="button" style="${primaryBtn};margin-top:16px;">Download QR Ticket Card (PNG)</button>
            </div>
          `;
          document.getElementById("download-btn").onclick = downloadTicketCard;
        }
      } catch {
        msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">Unable to connect to the backend server.</div>`;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Generate Entry QR Pass";
      }
    });
  } else if (viewMode === "admin_auth") {
    mainContent.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-radius:8px;background:${surfaceBg};border:1px solid ${inputBorder};margin-bottom:14px;font-size:12px;">
        <strong>C²SH Gate Team Access</strong>
        <span style="color:#2dd4bf;font-weight:700;">APPROVED TEAM EMAILS ONLY</span>
      </div>

      <div style="display:flex;gap:8px;margin-bottom:16px;">
        <button id="auth-tab-login" type="button" style="flex:1;padding:10px;border-radius:8px;border:1px solid ${
          authSubTab === "login" ? "#2dd4bf" : inputBorder
        };background:${
          authSubTab === "login" ? "rgba(20,184,166,0.18)" : surfaceBg
        };color:${textColor};font-weight:600;cursor:pointer;">Login</button>
        <button id="auth-tab-register" type="button" style="flex:1;padding:10px;border-radius:8px;border:1px solid ${
          authSubTab === "register" ? "#2dd4bf" : inputBorder
        };background:${
          authSubTab === "register" ? "rgba(20,184,166,0.18)" : surfaceBg
        };color:${textColor};font-weight:600;cursor:pointer;">Register Account</button>
        <button id="auth-tab-reset" type="button" style="flex:1;padding:10px;border-radius:8px;border:1px solid ${
          authSubTab === "reset" ? "#2dd4bf" : inputBorder
        };background:${
          authSubTab === "reset" ? "rgba(20,184,166,0.18)" : surfaceBg
        };color:${textColor};font-weight:600;cursor:pointer;">Reset Password</button>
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
    document.getElementById("auth-tab-reset").onclick = () => {
      authSubTab = "reset";
      resetStep = "request";
      render();
    };

    const formBox = document.getElementById("auth-form-box");

    if (authSubTab === "login") {
      formBox.innerHTML = `
        <form id="admin-login-form" style="display:flex;flex-direction:column;gap:12px;">
          <div>
            <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Admin Email</label>
            <input name="email" type="email" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required style="${inputStyle}" />
          </div>
          <div>
            <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Password</label>
            <input name="password" type="password" placeholder="Enter your password" required style="${inputStyle}" />
          </div>
          <button type="submit" style="${primaryBtn};margin-top:4px;">Login to Scanner Console</button>
        </form>
      `;

      document
        .getElementById("admin-login-form")
        .addEventListener("submit", async (e) => {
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
            const data = await res.json();
            if (!res.ok) {
              msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">${data.error}</div>`;
              return;
            }
            adminToken = data.token;
            currentAdmin = data.admin;
            sessionStorage.setItem("c2sh_admin_token", adminToken);
            sessionStorage.setItem(
              "c2sh_admin_user",
              JSON.stringify(currentAdmin)
            );
            viewMode = "admin_panel";
            render();
          } catch {
            msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">Unable to connect to the backend server.</div>`;
          }
        });
    } else if (authSubTab === "register") {
      formBox.innerHTML = `
        <form id="admin-reg-form" style="display:flex;flex-direction:column;gap:12px;">
          <div>
            <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Full Name</label>
            <input name="name" placeholder="Full Name" required style="${inputStyle}" />
          </div>
          <div>
            <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Allowlisted Admin Email</label>
            <input name="email" type="email" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" required style="${inputStyle}" />
          </div>
          <div>
            <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Create Password</label>
            <input name="password" type="password" placeholder="Create Password (min 6 chars)" minlength="6" required style="${inputStyle}" />
          </div>
          <button type="submit" style="${primaryBtn};margin-top:4px;">Create Admin Account</button>
        </form>
      `;

      document
        .getElementById("admin-reg-form")
        .addEventListener("submit", async (e) => {
          e.preventDefault();
          msgBox.innerHTML = "";
          const fd = new FormData(e.target);
          try {
            const res = await fetch(`${API_BASE}/api/admin/register`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: fd.get("name"),
                email: fd.get("email"),
                password: fd.get("password"),
              }),
            });
            const data = await res.json();
            if (!res.ok) {
              msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">${data.error}</div>`;
              return;
            }
            msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(16,185,129,0.15);border:1px solid #10b981;color:#a7f3d0;margin-bottom:14px;">${data.message}</div>`;
            authSubTab = "login";
            render();
          } catch {
            msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">Unable to connect to the backend server.</div>`;
          }
        });
    } else {
      if (resetStep === "request") {
        formBox.innerHTML = `
          <form id="forgot-form" style="display:flex;flex-direction:column;gap:12px;">
            <div>
              <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Admin Account Email</label>
              <input name="email" type="email" placeholder="ITBNM-2516-0015@horizoncampus.edu.lk" value="${resetAdminEmail}" required style="${inputStyle}" />
            </div>
            <div>
              <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Email to Receive Reset Code</label>
              <input name="privateEmail" type="email" placeholder="Enter email to receive 6-digit code" required style="${inputStyle}" />
            </div>
            <button type="submit" style="${primaryBtn};margin-top:4px;">Send 6-Digit Reset Code</button>
          </form>
        `;

        document
          .getElementById("forgot-form")
          .addEventListener("submit", async (e) => {
            e.preventDefault();
            msgBox.innerHTML = "";
            const fd = new FormData(e.target);
            const adminEmail = fd.get("email");
            const privateEmail = fd.get("privateEmail");

            try {
              const res = await fetch(`${API_BASE}/api/admin/forgot-password`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: adminEmail, privateEmail }),
              });
              const data = await res.json();
              if (!res.ok) {
                msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">${data.error}</div>`;
                return;
              }
              resetAdminEmail = adminEmail;
              resetStep = "verify";
              msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(16,185,129,0.15);border:1px solid #10b981;color:#a7f3d0;margin-bottom:14px;">${data.message}</div>`;
              render();
            } catch {
              msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">Unable to connect to the backend server.</div>`;
            }
          });
      } else {
        formBox.innerHTML = `
          <form id="reset-confirm-form" style="display:flex;flex-direction:column;gap:12px;">
            <div>
              <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">Admin Account Email</label>
              <input name="email" type="email" placeholder="Admin Account Email" value="${resetAdminEmail}" required style="${inputStyle}" />
            </div>
            <div>
              <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">6-Digit Reset Code</label>
              <input name="code" placeholder="6-Digit Reset Code" maxlength="6" required style="${inputStyle}" />
            </div>
            <div>
              <label style="display:block;font-size:12px;color:${mutedColor};margin-bottom:5px;">New Password</label>
              <input name="newPassword" type="password" placeholder="New Password (min 6 chars)" minlength="6" required style="${inputStyle}" />
            </div>
            <button type="submit" style="${primaryBtn};margin-top:4px;">Update Password</button>
            <button id="back-to-request-btn" type="button" style="background:none;border:none;color:${mutedColor};cursor:pointer;font-size:12px;text-decoration:underline;">← Resend / Change Email</button>
          </form>
        `;

        document.getElementById("back-to-request-btn").onclick = () => {
          resetStep = "request";
          render();
        };

        document
          .getElementById("reset-confirm-form")
          .addEventListener("submit", async (e) => {
            e.preventDefault();
            msgBox.innerHTML = "";
            const fd = new FormData(e.target);

            try {
              const res = await fetch(`${API_BASE}/api/admin/reset-password`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  email: fd.get("email"),
                  code: fd.get("code"),
                  newPassword: fd.get("newPassword"),
                }),
              });
              const data = await res.json();
              if (!res.ok) {
                msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">${data.error}</div>`;
                return;
              }
              resetStep = "request";
              authSubTab = "login";
              msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(16,185,129,0.15);border:1px solid #10b981;color:#a7f3d0;margin-bottom:14px;">${data.message}</div>`;
              render();
            } catch {
              msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">Unable to connect to the backend server.</div>`;
            }
          });
      }
    }
  } else if (viewMode === "admin_panel") {
    mainContent.innerHTML = `
      <div style="font-size:12px;color:${mutedColor};margin-bottom:14px;padding:10px 12px;border-radius:8px;background:${surfaceBg};border:1px solid ${inputBorder};">
        Logged in as: <strong style="color:#34d399;">${
          currentAdmin?.name || "C²SH Admin"
        }</strong> (${currentAdmin?.email || ""})
      </div>
      <div style="display:flex;gap:8px;margin-bottom:20px;">
        <button id="atab-scan" type="button" style="flex:1;padding:10px;border-radius:8px;border:1px solid ${
          adminTab === "scan" ? "#2dd4bf" : inputBorder
        };background:${
          adminTab === "scan" ? "rgba(20,184,166,0.18)" : surfaceBg
        };color:${textColor};font-weight:600;cursor:pointer;">Entrance Scanner</button>
        <button id="atab-phys" type="button" style="flex:1;padding:10px;border-radius:8px;border:1px solid ${
          adminTab === "physical" ? "#2dd4bf" : inputBorder
        };background:${
          adminTab === "physical" ? "rgba(20,184,166,0.18)" : surfaceBg
        };color:${textColor};font-weight:600;cursor:pointer;">Physical QR Bulk</button>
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
        <div style="margin-bottom:14px;padding:12px;border-radius:10px;background:${surfaceBg};border:1px solid ${inputBorder};">
          <div style="font-size:12px;color:${mutedColor};margin-bottom:6px;">Upload a QR Image File to Scan</div>
          <input id="qr-file-input" type="file" accept="image/*" style="color:${mutedColor};font-size:13px;" />
        </div>

        <div style="margin-bottom:16px;padding:12px;border-radius:10px;background:${surfaceBg};border:1px solid ${inputBorder};">
          <div style="font-size:12px;color:${mutedColor};margin-bottom:6px;">Manual Ticket Code Lookup</div>
          <div style="display:flex;gap:8px;">
            <input id="manual-code-input" placeholder="Paste TKT-... or PHYS-... code here" style="${inputStyle};flex:1;" />
            <button id="manual-verify-btn" type="button" style="padding:12px 18px;border-radius:8px;border:none;background:linear-gradient(90deg,#14b8a6,#10b981);color:#041214;font-weight:700;cursor:pointer;">Verify</button>
          </div>
        </div>

        <div id="qr-reader" style="margin-bottom:16px;"></div>
        <div id="scan-result"></div>
      `;

      document.getElementById("manual-verify-btn").onclick = () => {
        verifyCode(document.getElementById("manual-code-input").value);
      };

      document
        .getElementById("qr-file-input")
        .addEventListener("change", async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const { Html5Qrcode } = await import("html5-qrcode");
          const tempScanner = new Html5Qrcode("qr-reader");
          try {
            const decodedText = await tempScanner.scanFile(file, true);
            await verifyCode(decodedText);
          } catch {
            document.getElementById(
              "scan-result"
            ).innerHTML = `<p style="color:#f87171;">Could not read a QR code from this image.</p>`;
          } finally {
            tempScanner.clear().catch(() => {});
          }
        });

      initScanner();
    } else {
      sub.innerHTML = `
        <form id="phys-form" style="display:flex;flex-direction:column;gap:12px;">
          <label style="font-size:13px;color:${mutedColor};">
            How many Physical Ticket QRs should be generated?
            <input id="phys-count" type="number" min="1" max="1000" value="25" required style="${inputStyle};margin-top:8px;" />
          </label>
          <button id="phys-btn" type="submit" style="${primaryBtn}">Generate & Download ZIP</button>
        </form>
      `;

      document
        .getElementById("phys-form")
        .addEventListener("submit", async (e) => {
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
              const err = await res.json();
              msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">${err.error}</div>`;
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
            msgBox.innerHTML = `<div style="padding:12px;border-radius:8px;background:rgba(239,68,68,0.15);border:1px solid #ef4444;color:#fca5a5;margin-bottom:14px;">Failed to download the ZIP file.</div>`;
          } finally {
            btn.disabled = false;
            btn.textContent = "Generate & Download ZIP";
          }
        });
    }
  }
}

render();
