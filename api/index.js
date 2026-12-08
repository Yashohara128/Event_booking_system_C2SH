import express from "express";
import cors from "cors";
import crypto from "crypto";
import admin from "firebase-admin";
import QRCode from "qrcode";
import JSZip from "jszip";

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

// Initialize Firebase Admin from FIREBASE_SERVICE_ACCOUNT_JSON env variable
if (!admin.apps.length) {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    throw new Error("Missing FIREBASE_SERVICE_ACCOUNT_JSON environment variable");
  }
  const serviceAccount = JSON.parse(raw);
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

const db = admin.firestore();

const ADMIN_INVITE_CODE = process.env.ADMIN_INVITE_CODE || "C2SH-CLUB-2026";
const TOKEN_SECRET = process.env.ADMIN_TOKEN_SECRET || crypto.randomBytes(32).toString("hex");
const ALLOWED_ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  const [salt, key] = (storedHash || "").split(":");
  if (!salt || !key) return false;
  const keyBuf = Buffer.from(key, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", TOKEN_SECRET).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function requireAdmin(req, res, next) {
  const token = req.headers["x-admin-token"];
  if (!token || typeof token !== "string" || !token.includes(".")) {
    return res.status(401).json({ error: "Admin login required." });
  }
  const [data, sig] = token.split(".");
  const expectedSig = crypto.createHmac("sha256", TOKEN_SECRET).update(data).digest("base64url");
  if (sig !== expectedSig) {
    return res.status(401).json({ error: "Invalid or expired admin session." });
  }
  try {
    req.adminUser = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    next();
  } catch {
    return res.status(401).json({ error: "Invalid admin token payload." });
  }
}

// Health check
app.get("/api/health", (req, res) => {
  res.json({ ok: true, service: "c2sh-vercel-api" });
});

// Student Ticket Registration
app.post("/api/tickets/register", async (req, res) => {
  try {
    const { studentName, faculty, studentId, studentMail, phoneNo, personalMail, slipUrl } = req.body;
    if (!studentName || !faculty || !studentId || !studentMail || !phoneNo || !personalMail || !slipUrl) {
      return res.status(400).json({ error: "All fields and a bank transfer slip image are required." });
    }

    const ticketNumber = `TKT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const ticket = {
      ticketNumber,
      ticketCode: ticketNumber,
      studentName: String(studentName).trim(),
      faculty: String(faculty).trim(),
      studentId: String(studentId).trim(),
      studentMail: String(studentMail).trim().toLowerCase(),
      phoneNo: String(phoneNo).trim(),
      personalMail: String(personalMail).trim().toLowerCase(),
      slipUrl,
      type: "ONLINE_PASS",
      status: "ISSUED",
      used: false,
      createdAt: new Date().toISOString(),
    };

    await db.collection("tickets").doc(ticketNumber).set(ticket);
    const qrImage = await QRCode.toDataURL(ticketNumber, { width: 300, margin: 2 });

    return res.status(201).json({ ticket, qrImage });
  } catch (err) {
    console.error("Register error:", err);
    return res.status(500).json({ error: "Failed to generate ticket due to a server error." });
  }
});

// Admin Register
app.post("/api/admin/register", async (req, res) => {
  try {
    const { name, email, password, inviteCode } = req.body;
    if (!name || !email || !password || !inviteCode) {
      return res.status(400).json({ error: "Please fill in all required fields." });
    }
    if (String(inviteCode).trim() !== ADMIN_INVITE_CODE) {
      return res.status(403).json({ error: "Invalid C²SH Club invite code." });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    if (ALLOWED_ADMIN_EMAILS.length > 0 && !ALLOWED_ADMIN_EMAILS.includes(cleanEmail)) {
      return res.status(403).json({ error: "This email is not authorized on the admin allowlist." });
    }

    const existing = await db.collection("admins").doc(cleanEmail).get();
    if (existing.exists) {
      return res.status(409).json({ error: "An admin account with this email already exists." });
    }

    const adminDoc = {
      name: String(name).trim(),
      email: cleanEmail,
      passwordHash: hashPassword(String(password)),
      createdAt: new Date().toISOString(),
    };
    await db.collection("admins").doc(cleanEmail).set(adminDoc);

    const safeAdmin = { name: adminDoc.name, email: adminDoc.email };
    const token = signToken(safeAdmin);
    return res.status(201).json({ admin: safeAdmin, token });
  } catch (err) {
    console.error("Admin register error:", err);
    return res.status(500).json({ error: "Failed to create admin account due to a server error." });
  }
});

// Admin Login
app.post("/api/admin/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const snap = await db.collection("admins").doc(cleanEmail).get();
    if (!snap.exists) {
      return res.status(401).json({ error: "Admin account not found." });
    }

    const adminData = snap.data();
    if (!verifyPassword(String(password), adminData.passwordHash)) {
      return res.status(401).json({ error: "Invalid password." });
    }

    const safeAdmin = { name: adminData.name, email: adminData.email };
    const token = signToken(safeAdmin);
    return res.json({ admin: safeAdmin, token });
  } catch (err) {
    console.error("Admin login error:", err);
    return res.status(500).json({ error: "Failed to log in due to a server error." });
  }
});

// Entrance QR Scan / Verify
app.post("/api/tickets/scan", requireAdmin, async (req, res) => {
  try {
    const code = String(req.body?.ticketCode || "").trim();
    if (!code) {
      return res.status(400).json({ status: "INVALID", message: "Ticket code is required." });
    }

    const docRef = db.collection("tickets").doc(code);
    const snap = await docRef.get();
    if (!snap.exists) {
      return res.status(404).json({
        status: "NOT_FOUND",
        message: "Ticket or QR code not found in database.",
      });
    }

    const ticket = snap.data();
    if (ticket.used || ticket.status === "USED") {
      return res.status(409).json({
        status: "ALREADY_USED",
        message: "This ticket has already been scanned and used for entry.",
        ticket,
      });
    }

    const updatedTicket = {
      ...ticket,
      used: true,
      status: "USED",
      scannedAt: new Date().toISOString(),
      scannedBy: req.adminUser?.email || "admin",
    };
    await docRef.set(updatedTicket, { merge: true });

    return res.json({
      status: "VERIFIED",
      message: "Ticket is valid. Entry approved.",
      ticket: updatedTicket,
    });
  } catch (err) {
    console.error("Scan error:", err);
    return res.status(500).json({ status: "ERROR", message: "Failed to verify ticket due to a server error." });
  }
});

// Physical QR Bulk ZIP
app.post("/api/tickets/physical-bulk", requireAdmin, async (req, res) => {
  try {
    const count = Number(req.body?.count);
    if (!Number.isInteger(count) || count < 1 || count > 1000) {
      return res.status(400).json({ error: "Please provide a valid count between 1 and 1000." });
    }

    const zip = new JSZip();
    const batch = db.batch();

    for (let i = 0; i < count; i++) {
      const ticketNumber = `PHYS-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
      const docRef = db.collection("tickets").doc(ticketNumber);
      batch.set(docRef, {
        ticketNumber,
        ticketCode: ticketNumber,
        type: "PHYSICAL_PASS",
        status: "ISSUED",
        used: false,
        createdAt: new Date().toISOString(),
        createdBy: req.adminUser?.email || "admin",
      });
      const pngBuffer = await QRCode.toBuffer(ticketNumber, { width: 300, margin: 2 });
      zip.file(`${ticketNumber}.png`, pngBuffer);
    }

    await batch.commit();
    const zipBuffer = await zip.generateAsync({ type: "nodebuffer" });

    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="c2sh-physical-qr-${count}.zip"`);
    return res.send(zipBuffer);
  } catch (err) {
    console.error("Physical bulk error:", err);
    return res.status(500).json({ error: "Failed to generate physical QR ZIP due to a server error." });
  }
});

export default app;
