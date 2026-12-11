import "dotenv/config";
import express from "express";
import cors from "cors";
import crypto from "crypto";
import QRCode from "qrcode";
import archiver from "archiver";
import nodemailer from "nodemailer";
import { v4 as uuidv4 } from "uuid";
import admin from "firebase-admin";

const app = express();
const PORT = process.env.PORT || 3000;

const ALLOWED_ORIGINS = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || !ALLOWED_ORIGINS.length || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "6mb" }));
app.use(express.urlencoded({ extended: true, limit: "6mb" }));

let db = null;
try {
  if (!admin.apps.length) {
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      const serviceAccount = JSON.parse(
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON
      );
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
      db = admin.firestore();
    } else if (
      process.env.FIREBASE_PROJECT_ID &&
      process.env.FIREBASE_CLIENT_EMAIL &&
      process.env.FIREBASE_PRIVATE_KEY
    ) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
        }),
      });
      db = admin.firestore();
    }
  } else {
    db = admin.firestore();
  }
} catch (err) {
  console.error("Firebase init warning:", err.message);
  db = null;
}

const memoryTickets = new Map();
const memoryPhysical = new Map();
const memoryAdmins = new Map();
const memoryResetCodes = new Map();
const memoryPhysicalIds = new Map(); // NEW - Physical ID Register

const ALLOWED_ADMIN_EMAILS = (process.env.ALLOWED_ADMIN_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

const TOKEN_SECRET =
  process.env.ADMIN_TOKEN_SECRET || "c2sh-super-secret-key-2026";

const mailer =
  process.env.SMTP_USER && process.env.SMTP_PASS
    ? nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      })
    : null;

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, originalHash] = storedHash.split(":");
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHash, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  const expectedSig = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(data)
    .digest("base64url");
  if (sig !== expectedSig) return null;
  try {
    return JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function requireAdmin(req, res, next) {
  const token = req.headers["x-admin-token"];
  const decoded = verifyToken(token);
  if (!decoded || decoded.role !== "admin") {
    return res.status(401).json({ error: "Unauthorized admin access." });
  }
  req.admin = decoded;
  return next();
}

function isEmailAllowed(email) {
  const normalized = (email || "").trim().toLowerCase();
  if (!normalized || !ALLOWED_ADMIN_EMAILS.length) return false;
  return ALLOWED_ADMIN_EMAILS.includes(normalized);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || "").trim());
}

async function getAdminByEmail(email) {
  const normalized = (email || "").trim().toLowerCase();
  if (!normalized) return null;
  if (db) {
    const snap = await db.collection("admins").doc(normalized).get();
    return snap.exists ? snap.data() : null;
  }
  return memoryAdmins.get(normalized) || null;
}

async function saveAdmin(adminRecord) {
  const normalized = adminRecord.email.toLowerCase();
  if (db) {
    await db.collection("admins").doc(normalized).set(adminRecord);
  } else {
    memoryAdmins.set(normalized, adminRecord);
  }
}

function validateSlip(slipUrl, slipMimeType) {
  if (!slipUrl || typeof slipUrl !== "string") {
    return { ok: false, error: "Bank transfer slip is required." };
  }
  const isJpeg =
    slipUrl.startsWith("data:image/jpeg;") ||
    slipUrl.startsWith("data:image/jpg;");
  const isPng = slipUrl.startsWith("data:image/png;");
  const isPdf =
    slipUrl.startsWith("data:application/pdf;") ||
    slipMimeType === "application/pdf";
  if (!isJpeg && !isPng && !isPdf) {
    return {
      ok: false,
      error: "Only JPG, JPEG, PNG, and PDF slips are accepted.",
    };
  }
  const approxBytes = Buffer.byteLength(slipUrl, "utf8");
  if (approxBytes > 900 * 1024) {
    return {
      ok: false,
      error: "Slip file is too large. Please upload a file under 850 KB.",
    };
  }
  return {
    ok: true,
    detectedMime: isPdf
      ? "application/pdf"
      : isPng
        ? "image/png"
        : "image/jpeg",
  };
}

async function deleteCollectionInBatches(collectionName) {
  let totalDeleted = 0;
  while (true) {
    const snap = await db.collection(collectionName).limit(500).get();
    if (snap.empty) break;
    const batch = db.batch();
    snap.docs.forEach((doc) => {
      batch.delete(doc.ref);
    });
    await batch.commit();
    totalDeleted += snap.size;
    if (snap.size < 500) break;
  }
  return totalDeleted;
}

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    service: "c2sh-ticket-backend",
    firestoreConnected: Boolean(db),
    mailerConfigured: Boolean(mailer),
    allowedAdminCount: ALLOWED_ADMIN_EMAILS.length,
  });
});

app.post("/api/admin/register", async (req, res) => {
  try {
    const name = (req.body?.name || "").trim();
    const email = (req.body?.email || "").trim().toLowerCase();
    const privateMail = (req.body?.privateMail || "").trim().toLowerCase();
    const password = req.body?.password || "";
    if (!name || !email || !password) {
      return res.status(400).json({ error: "Name, email, and password are required." });
    }
    if (!privateMail || !isValidEmail(privateMail)) {
      return res.status(400).json({ error: "Private Gmail is required for password recovery." });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }
    if (!isEmailAllowed(email)) {
      return res.status(403).json({ error: "This email is not on the C²SH authorized admin allowlist." });
    }
    const existing = await getAdminByEmail(email);
    if (existing) {
      return res.status(409).json({ error: "An account already exists for this email. Please log in instead." });
    }
    const record = {
      name,
      email,
      privateMail,
      passwordHash: hashPassword(password),
      role: "admin",
      createdAt: new Date().toISOString(),
    };
    await saveAdmin(record);
    return res.status(201).json({
      message: "Admin account created successfully. You can now log in.",
      admin: { name: record.name, email: record.email, role: record.role, privateMail: record.privateMail },
    });
  } catch (err) {
    console.error("Admin register error:", err);
    return res.status(500).json({ error: "Failed to register admin account." });
  }
});

app.post("/api/admin/login", async (req, res) => {
  try {
    const email = (req.body?.email || "").trim().toLowerCase();
    const password = req.body?.password || "";
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }
    if (!isEmailAllowed(email)) {
      return res.status(403).json({ error: "This email is not authorized for admin access." });
    }
    const adminRecord = await getAdminByEmail(email);
    if (!adminRecord) {
      return res.status(404).json({ error: "No admin account found for this email. Please register first." });
    }
    if (!verifyPassword(password, adminRecord.passwordHash)) {
      return res.status(401).json({ error: "Incorrect password." });
    }
    const adminUser = {
      name: adminRecord.name,
      email: adminRecord.email,
      role: "admin",
      hasRecoveryMail: !!adminRecord.privateMail,
      privateMail: adminRecord.privateMail || "",
    };
    const token = signToken(adminUser);
    return res.json({ token, admin: adminUser });
  } catch (err) {
    console.error("Admin login error:", err);
    return res.status(500).json({ error: "Failed to log in." });
  }
});

app.post("/api/admin/forgot-password", async (req, res) => {
  try {
    const email = (req.body?.email || "").trim().toLowerCase();
    if (!email) return res.status(400).json({ error: "Please enter your Campus Mail." });
    if (!isValidEmail(email)) return res.status(400).json({ error: "Please enter a valid Campus Mail." });
    const adminRecord = await getAdminByEmail(email);
    if (!adminRecord) {
      return res.json({ message: "If this Campus Mail is registered, reset code sent to your Private Gmail." });
    }
    if (!adminRecord.privateMail) {
      return res.status(400).json({ error: "No Recovery Gmail set for this account. Login and set Recovery Gmail first." });
    }
    const recipientEmail = adminRecord.privateMail.toLowerCase();
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = Date.now() + 10 * 60 * 1000;
    const resetPayload = { adminEmail: email, recipientEmail: recipientEmail, code: code, expiresAt: expiresAt, used: false };
    if (db) {
      await db.collection("password_resets").doc(email).set(resetPayload);
    } else {
      memoryResetCodes.set(email, resetPayload);
    }
    if (mailer) {
      await mailer.sendMail({
        from: '"C2SH Ticket System" <' + process.env.SMTP_USER + ">",
        to: recipientEmail,
        subject: "C2SH Admin Password Reset Code",
        text: "Your C2SH Admin password reset code is: " + code + "\nThis code expires in 10 minutes.",
        html: "<p>Your <strong>C2SH Admin</strong> password reset code is:</p><h2 style='letter-spacing:4px;'>" + code + "</h2><p>This code expires in 10 minutes.</p>",
      });
    } else {
      console.log("[DEV RESET CODE] Sent to: " + recipientEmail + " | Code: " + code);
    }
    const masked = recipientEmail.replace(/(.{2}).*(@.*)/, "$1***$2");
    return res.json({ message: "Reset code sent to your Private Gmail: " + masked });
  } catch (err) {
    console.error("Forgot password error:", err);
    return res.status(500).json({ error: "Failed to send reset code." });
  }
});

app.post("/api/admin/reset-password", async (req, res) => {
  try {
    const email = (req.body?.email || "").trim().toLowerCase();
    const code = (req.body?.code || "").trim();
    const newPassword = req.body?.newPassword || "";
    if (!email || !code || !newPassword) {
      return res.status(400).json({ error: "Admin email, reset code, and new password are required." });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: "New password must be at least 6 characters." });
    }
    const lookupEmail = email;
    let resetDoc = null;
    if (db) {
      const snap = await db.collection("password_resets").doc(lookupEmail).get();
      if (snap.exists) resetDoc = snap.data();
    } else {
      resetDoc = memoryResetCodes.get(lookupEmail) || null;
    }
    if (!resetDoc || resetDoc.used) {
      return res.status(400).json({ error: "Invalid or already used reset code." });
    }
    if (Date.now() > resetDoc.expiresAt) {
      return res.status(400).json({ error: "Reset code has expired. Request a new code." });
    }
    if (resetDoc.code !== code) {
      return res.status(400).json({ error: "Incorrect reset code." });
    }
    const adminRecord = await getAdminByEmail(email);
    if (!adminRecord) return res.status(404).json({ error: "Admin account not found." });
    adminRecord.passwordHash = hashPassword(newPassword);
    adminRecord.updatedAt = new Date().toISOString();
    await saveAdmin(adminRecord);
    const markedUsed = { ...resetDoc, used: true };
    if (db) {
      await db.collection("password_resets").doc(lookupEmail).set(markedUsed);
    } else {
      memoryResetCodes.set(lookupEmail, markedUsed);
    }
    return res.json({ message: "Password reset successful. Please log in with your new password." });
  } catch (err) {
    console.error("Reset password error:", err);
    return res.status(500).json({ error: "Failed to reset password." });
  }
});

app.post("/api/admin/set-recovery-mail", requireAdmin, async (req, res) => {
  try {
    const privateMail = (req.body?.privateMail || "").trim().toLowerCase();
    if (!privateMail || !isValidEmail(privateMail)) {
      return res.status(400).json({ error: "Enter valid Private Gmail." });
    }
    const adminEmail = (req.admin.email || "").toLowerCase();
    const rec = await getAdminByEmail(adminEmail);
    if (!rec) return res.status(404).json({ error: "Admin not found." });
    rec.privateMail = privateMail;
    rec.updatedAt = new Date().toISOString();
    await saveAdmin(rec);
    return res.json({ message: "Recovery Gmail saved: " + privateMail });
  } catch (err) {
    console.error("Set recovery error:", err);
    return res.status(500).json({ error: "Failed to save recovery mail." });
  }
});

// ============================================================
// NEW: PHYSICAL ID REGISTER - Admin creates ID for cash payer
// ============================================================
app.post("/api/admin/physical-register", requireAdmin, async (req, res) => {
  try {
    const { studentName, faculty, studentId, studentMail, phoneNo, personalMail } = req.body || {};
    if (!studentName?.trim() || !faculty?.trim() || !studentId?.trim() || !studentMail?.trim() || !phoneNo?.trim() || !personalMail?.trim()) {
      return res.status(400).json({ error: "All student fields are required." });
    }
    const physicalId = `PHYS-${uuidv4().slice(0, 6).toUpperCase()}`;
    const record = {
      physicalId,
      studentName: studentName.trim(),
      faculty: faculty.trim(),
      studentId: studentId.trim(),
      studentMail: studentMail.trim().toLowerCase(),
      phoneNo: phoneNo.trim(),
      personalMail: personalMail.trim().toLowerCase(),
      status: "ISSUED",
      used: false,
      createdBy: req.admin.email,
      createdAt: new Date().toISOString(),
    };
    if (db) {
      await db.collection("physical_ids").doc(physicalId).set(record);
    } else {
      memoryPhysicalIds.set(physicalId, record);
    }
    return res.status(201).json({ physicalId, message: "Physical ID generated. Give this to student." });
  } catch (err) {
    console.error("Physical register error:", err);
    return res.status(500).json({ error: "Failed to generate Physical ID." });
  }
});

// NEW: Get all Physical IDs (Admin list)
app.get("/api/admin/physical-ids", requireAdmin, async (req, res) => {
  try {
    let list = [];
    if (db) {
      const snap = await db.collection("physical_ids").orderBy("createdAt", "desc").get();
      list = snap.docs.map((d) => d.data());
    } else {
      list = [...memoryPhysicalIds.values()].reverse();
    }
    res.json(list);
  } catch (err) {
    return res.status(500).json({ error: "Failed to load physical IDs." });
  }
});

app.post("/api/admin/reset-database", requireAdmin, async (req, res) => {
  try {
    const confirmText = (req.body?.confirmText || "").trim();
    if (confirmText !== "RESET") {
      return res.status(400).json({ error: "Type RESET to confirm database reset." });
    }
    let deletedTickets = 0;
    let deletedPhysical = 0;
    let deletedResets = 0;
    let deletedPhysicalIds = 0;
    if (db) {
      deletedTickets = await deleteCollectionInBatches("tickets");
      deletedPhysical = await deleteCollectionInBatches("physical_tickets");
      deletedResets = await deleteCollectionInBatches("password_resets");
      deletedPhysicalIds = await deleteCollectionInBatches("physical_ids");
    } else {
      deletedTickets = memoryTickets.size;
      deletedPhysical = memoryPhysical.size;
      deletedResets = memoryResetCodes.size;
      deletedPhysicalIds = memoryPhysicalIds.size;
      memoryTickets.clear();
      memoryPhysical.clear();
      memoryResetCodes.clear();
      memoryPhysicalIds.clear();
    }
    return res.json({
      message: `Database Reset Done! Deleted ${deletedTickets} tickets, ${deletedPhysical} physical, ${deletedResets} resets, ${deletedPhysicalIds} physical IDs.`,
      deleted: { tickets: deletedTickets, physical: deletedPhysical, resets: deletedResets, physicalIds: deletedPhysicalIds },
    });
  } catch (err) {
    console.error("Reset DB error:", err);
    return res.status(500).json({ error: "Failed to reset database." });
  }
});

app.get("/api/admin/stats", requireAdmin, async (req, res) => {
  try {
    let tickets = 0;
    let physical = 0;
    let pending = 0;
    let approved = 0;
    let verified = 0;
    let physicalIds = 0;
    if (db) {
      const ticketsSnap = await db.collection("tickets").get();
      tickets = ticketsSnap.size;
      ticketsSnap.docs.forEach((d) => {
        const data = d.data();
        if (data.status === "PENDING") pending += 1;
        if (data.status === "APPROVED") approved += 1;
        if (data.status === "VERIFIED" || data.used) verified += 1;
      });
      const physSnap = await db.collection("physical_tickets").get();
      physical = physSnap.size;
      const physIdSnap = await db.collection("physical_ids").get();
      physicalIds = physIdSnap.size;
    } else {
      tickets = memoryTickets.size;
      physical = memoryPhysical.size;
      physicalIds = memoryPhysicalIds.size;
      [...memoryTickets.values()].forEach((t) => {
        if (t.status === "PENDING") pending += 1;
        if (t.status === "APPROVED") approved += 1;
        if (t.status === "VERIFIED" || t.used) verified += 1;
      });
    }
    return res.json({ tickets, physical, pending, approved, verified, physicalIds, total: tickets + physical });
  } catch (err) {
    console.error("Stats error:", err);
    return res.status(500).json({ error: "Failed to load stats." });
  }
});

app.post("/api/tickets/register", async (req, res) => {
  try {
    const { studentName, faculty, studentId, studentMail, phoneNo, personalMail, slipUrl, slipFileName, slipMimeType } = req.body || {};
    if (!studentName?.trim() || !faculty?.trim() || !studentId?.trim() || !studentMail?.trim() || !phoneNo?.trim() || !personalMail?.trim()) {
      return res.status(400).json({ error: "All student fields are required." });
    }
    const slipCheck = validateSlip(slipUrl, slipMimeType);
    if (!slipCheck.ok) return res.status(400).json({ error: slipCheck.error });
    const ticketNumber = `TKT-${uuidv4().slice(0, 8).toUpperCase()}`;
    const ticket = {
      ticketNumber, type: "student",
      studentName: studentName.trim(), faculty: faculty.trim(), studentId: studentId.trim(),
      studentMail: studentMail.trim().toLowerCase(), phoneNo: phoneNo.trim(), personalMail: personalMail.trim().toLowerCase(),
      slipUrl, slipFileName: slipFileName || "bank-slip", slipMimeType: slipCheck.detectedMime,
      status: "PENDING", used: false, createdAt: new Date().toISOString(),
    };
    if (db) await db.collection("tickets").doc(ticketNumber).set(ticket);
    else memoryTickets.set(ticketNumber, ticket);
    const { slipUrl: _omittedSlip, ...safeTicket } = ticket;
    return res.status(201).json({ ticket: safeTicket, qrImage: null, message: "Slip under review" });
  } catch (err) {
    console.error("Register error:", err);
    return res.status(500).json({ error: "Failed to generate pass." });
  }
});

// ============================================================
// NEW: STUDENT PHYSICAL REGISTER - ID එකෙන් කෙලින්ම QR
// ============================================================
app.post("/api/tickets/register-physical", async (req, res) => {
  try {
    const { physicalId, studentName, faculty, studentId, studentMail, phoneNo, personalMail } = req.body || {};
    const cleanId = (physicalId || "").trim().toUpperCase();
    if (!cleanId) return res.status(400).json({ error: "Physical ID is required." });
    if (!studentName?.trim() || !faculty?.trim() || !studentId?.trim() || !studentMail?.trim() || !phoneNo?.trim() || !personalMail?.trim()) {
      return res.status(400).json({ error: "All student fields are required." });
    }
    let physRecord = null;
    if (db) {
      const snap = await db.collection("physical_ids").doc(cleanId).get();
      if (snap.exists) physRecord = snap.data();
    } else {
      physRecord = memoryPhysicalIds.get(cleanId) || null;
    }
    if (!physRecord) return res.status(400).json({ error: "Invalid Physical ID. Check with Admin." });
    if (physRecord.used) return res.status(400).json({ error: "This Physical ID already used! One ID = One Ticket." });
    if (physRecord.studentId.trim().toLowerCase() !== studentId.trim().toLowerCase()) {
      return res.status(400).json({ error: "Student ID does not match this Physical ID. Check with Admin." });
    }
    // Mark Used
    if (db) await db.collection("physical_ids").doc(cleanId).update({ used: true, status: "USED", usedAt: new Date().toISOString() });
    else memoryPhysicalIds.set(cleanId, { ...physRecord, used: true, status: "USED" });

    const ticketNumber = `TKT-${uuidv4().slice(0, 8).toUpperCase()}`;
    const qrImage = await QRCode.toDataURL(ticketNumber, { width: 300, margin: 2 });
    const ticket = {
      ticketNumber, type: "physical",
      studentName: studentName.trim(), faculty: faculty.trim(), studentId: studentId.trim(),
      studentMail: studentMail.trim().toLowerCase(), phoneNo: phoneNo.trim(), personalMail: personalMail.trim().toLowerCase(),
      physicalId: cleanId, slipUrl: "", slipFileName: "PHYSICAL-CASH", slipMimeType: "",
      status: "APPROVED", used: false, qrImage, createdAt: new Date().toISOString(), approvedAt: new Date().toISOString(),
    };
    if (db) await db.collection("tickets").doc(ticketNumber).set(ticket);
    else memoryTickets.set(ticketNumber, ticket);
    return res.status(201).json({ ticket, qrImage, message: "Physical ticket verified. QR generated!" });
  } catch (err) {
    console.error("Physical register student error:", err);
    return res.status(500).json({ error: "Failed to generate physical ticket." });
  }
});

app.get("/api/tickets/:ticketNumber", async (req, res) => {
  const code = req.params.ticketNumber.trim().toUpperCase();
  let ticket = null;
  if (db) {
    const snap = await db.collection("tickets").doc(code).get();
    if (snap.exists) ticket = snap.data();
  } else {
    ticket = memoryTickets.get(code) || null;
  }
  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  if (ticket.status === "PENDING") return res.json({ ticketNumber: ticket.ticketNumber, status: "PENDING" });
  if (ticket.status === "REJECTED") return res.json({ ticketNumber: ticket.ticketNumber, status: "REJECTED", rejectReason: ticket.rejectReason });
  return res.json(ticket);
});

app.get("/api/admin/pending", requireAdmin, async (req, res) => {
  let list = [];
  if (db) {
    const snap = await db.collection("tickets").where("status", "==", "PENDING").get();
    list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } else {
    list = [...memoryTickets.values()].filter((t) => t.status === "PENDING");
  }
  res.json(list);
});

app.post("/api/admin/approve", requireAdmin, async (req, res) => {
  const code = (req.body?.ticketNumber || "").trim().toUpperCase();
  if (!code) return res.status(400).json({ error: "Ticket number required" });
  const qrImage = await QRCode.toDataURL(code, { width: 300, margin: 2 });
  if (db) {
    await db.collection("tickets").doc(code).update({ status: "APPROVED", qrImage, approvedAt: new Date().toISOString() });
  } else {
    const t = memoryTickets.get(code);
    if (t) memoryTickets.set(code, { ...t, status: "APPROVED", qrImage });
  }
  res.json({ success: true, qrImage });
});

app.post("/api/admin/reject", requireAdmin, async (req, res) => {
  const code = (req.body?.ticketNumber || "").trim().toUpperCase();
  const reason = req.body?.reason || "Invalid slip";
  if (db) {
    await db.collection("tickets").doc(code).update({ status: "REJECTED", rejectReason: reason });
  } else {
    const t = memoryTickets.get(code);
    if (t) memoryTickets.set(code, { ...t, status: "REJECTED", rejectReason: reason });
  }
  res.json({ success: true });
});

app.post("/api/tickets/scan", requireAdmin, async (req, res) => {
  try {
    const code = (req.body?.ticketCode || "").trim().toUpperCase();
    if (!code) return res.status(400).json({ status: "INVALID", error: "Ticket code is required." });
    let ticket = null;
    let docRef = null;
    if (db) {
      docRef = db.collection("tickets").doc(code);
      const snap = await docRef.get();
      if (snap.exists) ticket = snap.data();
    } else {
      ticket = memoryTickets.get(code) || null;
    }
    if (!ticket) {
      const phys = db ? (await db.collection("physical_tickets").doc(code).get()).data() : memoryPhysical.get(code);
      if (!phys) {
        return res.status(404).json({ status: "NOT_FOUND", message: "Ticket code does not exist in system records." });
      }
      if (phys.used) {
        return res.status(409).json({
          status: "ALREADY_USED", message: "This physical ticket QR has already been scanned.",
          ticket: { ticketNumber: phys.ticketNumber, studentName: "Physical Pass Holder", studentId: "PHYSICAL", faculty: "C²SH Gate Pass", type: "physical" },
        });
      }
      const updatedPhys = { ...phys, used: true, usedAt: new Date().toISOString() };
      if (db) await db.collection("physical_tickets").doc(code).set(updatedPhys);
      else memoryPhysical.set(code, updatedPhys);
      return res.json({
        status: "VERIFIED", message: "Physical QR pass verified and locked for entry.",
        ticket: { ticketNumber: phys.ticketNumber, studentName: "Physical Pass Holder", studentId: "PHYSICAL", faculty: "C²SH Gate Pass", type: "physical" },
      });
    }
    if (ticket.status === "PENDING") {
      return res.status(403).json({ status: "PENDING", message: "This ticket is not approved yet. Admin verification pending." });
    }
    if (ticket.status === "REJECTED") {
      return res.status(403).json({ status: "REJECTED", message: "This ticket was rejected. Invalid slip." });
    }
    if (ticket.used) {
      return res.status(409).json({ status: "ALREADY_USED", message: "This ticket QR has already been used.", ticket });
    }
    const updatedTicket = { ...ticket, used: true, status: "VERIFIED", verifiedAt: new Date().toISOString() };
    if (db && docRef) await docRef.set(updatedTicket);
    else memoryTickets.set(code, updatedTicket);
    return res.json({ status: "VERIFIED", message: "Ticket verified and locked successfully.", ticket: updatedTicket });
  } catch (err) {
    console.error("Scan error:", err);
    return res.status(500).json({ status: "ERROR", error: "Failed to verify ticket." });
  }
});

app.post("/api/tickets/physical-bulk", requireAdmin, async (req, res) => {
  try {
    const count = Number(req.body?.count);
    if (!Number.isInteger(count) || count < 1 || count > 1000) {
      return res.status(400).json({ error: "Count must be between 1 and 1000." });
    }
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="c2sh-physical-qr-${count}.zip"`);
    const archive = archiver("zip", { zlib: { level: 9 } });
    archive.on("error", (err) => { throw err; });
    archive.pipe(res);
    for (let i = 1; i <= count; i++) {
      const code = `PHYS-${uuidv4().slice(0, 8).toUpperCase()}`;
      const record = { ticketNumber: code, type: "physical", used: false, createdAt: new Date().toISOString() };
      if (db) await db.collection("physical_tickets").doc(code).set(record);
      else memoryPhysical.set(code, record);
      const pngBuffer = await QRCode.toBuffer(code, { width: 300, margin: 2 });
      archive.append(pngBuffer, { name: `${String(i).padStart(3, "0")}-${code}.png` });
    }
    await archive.finalize();
  } catch (err) {
    console.error("Physical bulk error:", err);
    if (!res.headersSent) return res.status(500).json({ error: "Failed to generate ZIP archive." });
  }
});

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`C²SH backend running on http://localhost:${PORT}`);
  });
}

export default app;
