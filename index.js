import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import {
  Achievement,
  ActivityLog,
  ClubPass,
  EventModel,
  OfficeBearer,
  Session,
  Settings
} from "./models.js";
import {
  DEFAULT_CREDENTIAL,
  INITIAL_ACHIEVEMENTS,
  INITIAL_MAIN_ADMIN,
  INITIAL_OFFICE_BEARERS
} from "./seedData.js";
import { resolveMailSettings, sendAcceptanceEmail, sendTestEmail } from "./mailer.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, ".env") });

const distDir = path.resolve(__dirname, "../frontend/dist");

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

app.use(cors());
app.use(express.json({ limit: "15mb" }));

// ---------- Helpers ----------

const sanitizePublicBearer = (doc) => ({
  id: doc.id,
  category: doc.category,
  title: doc.title,
  holderName: doc.holderName || "",
  department: doc.department || "",
  section: doc.section || "",
  year: doc.year || "",
  description: doc.description || "",
  image: doc.image || ""
});

const serializeAdminBearer = (doc) => ({
  id: doc.id,
  category: doc.category,
  title: doc.title,
  holderName: doc.holderName || "",
  department: doc.department || "",
  section: doc.section || "",
  year: doc.year || "",
  description: doc.description || "",
  image: doc.image || "",
  password: doc.password,
  passwordUpdatedAt: doc.passwordUpdatedAt ? new Date(doc.passwordUpdatedAt).toISOString() : null,
  passwordUpdatedBy: doc.passwordUpdatedBy || "Default",
  lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt).toISOString() : null
});

const serializeEvent = (doc) => ({
  id: String(doc._id),
  title: doc.title,
  category: doc.category,
  date: doc.date,
  venue: doc.venue,
  summary: doc.summary,
  image: doc.image || "",
  uploadedBy: doc.uploadedBy || "KALAM Club",
  uploadedById: doc.uploadedById ?? null,
  createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null
});

const serializeAchievement = (doc) => ({
  id: String(doc._id),
  title: doc.title,
  category: doc.category,
  date: doc.date,
  achievedBy: doc.achievedBy || "",
  description: doc.description,
  image: doc.image || "",
  createdBy: doc.createdBy || "The Vanguard (President)",
  createdById: doc.createdById ?? 1,
  createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null
});

const serializeLog = (doc) => ({
  id: String(doc._id),
  timestamp: doc.timestamp ? new Date(doc.timestamp).toISOString() : new Date().toISOString(),
  actor: doc.actor,
  action: doc.action,
  type: doc.type || "info"
});

const serializePass = (doc) => ({
  id: String(doc._id),
  passId: doc.passId,
  name: doc.name,
  roll: doc.roll,
  email: doc.email,
  track: doc.track || "",
  event: doc.event || "General Club Membership",
  status: doc.status || "pending",
  reviewedAt: doc.reviewedAt ? new Date(doc.reviewedAt).toISOString() : null,
  reviewedBy: doc.reviewedBy || "",
  emailSent: Boolean(doc.emailSent),
  emailSentAt: doc.emailSentAt ? new Date(doc.emailSentAt).toISOString() : null,
  emailError: doc.emailError || "",
  createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null
});

async function buildPresidentRequestsPayload() {
  const [settings, passes] = await Promise.all([
    getOrCreateSettings(),
    ClubPass.find().sort({ createdAt: -1 }).lean()
  ]);
  const resolved = resolveMailSettings(settings);
  const serialized = passes.map(serializePass);
  return {
    requests: serialized,
    pendingCount: serialized.filter((p) => p.status === "pending").length,
    settings: {
      whatsappGroupLink: resolved.whatsappGroupLink,
      smtpHost: resolved.smtpHost,
      smtpPort: resolved.smtpPort,
      smtpUser: resolved.smtpUser,
      fromName: resolved.fromName,
      hasSmtpPassword: Boolean(resolved.smtpPass)
    }
  };
}

async function logActivity(actor, action, type = "info") {
  await ActivityLog.create({ actor, action, type, timestamp: new Date() });
}

async function getOrCreateSettings() {
  let settings = await Settings.findById("club_settings");
  if (!settings) {
    settings = await Settings.create({
      _id: "club_settings",
      mainAdmin: { ...INITIAL_MAIN_ADMIN },
      heroImage: ""
    });
  }
  return settings;
}

async function seedDatabaseIfEmpty() {
  await getOrCreateSettings();

  const bearerCount = await OfficeBearer.countDocuments();
  if (bearerCount === 0) {
    await OfficeBearer.insertMany(INITIAL_OFFICE_BEARERS);
    console.log(`Seeded ${INITIAL_OFFICE_BEARERS.length} office bearer postings.`);
  }

  const achievementCount = await Achievement.countDocuments();
  if (achievementCount === 0) {
    await Achievement.insertMany(INITIAL_ACHIEVEMENTS);
    console.log(`Seeded ${INITIAL_ACHIEVEMENTS.length} example achievement.`);
  }
  // Intentionally NO fake events seeded — events start completely empty.
}

async function buildAdminState() {
  const [settings, bearers, events, achievements, logs, passes] = await Promise.all([
    getOrCreateSettings(),
    OfficeBearer.find().sort({ id: 1 }).lean(),
    EventModel.find().sort({ createdAt: -1 }).lean(),
    Achievement.find().sort({ createdAt: -1 }).lean(),
    ActivityLog.find().sort({ timestamp: -1 }).limit(150).lean(),
    ClubPass.find().sort({ createdAt: -1 }).limit(200).lean()
  ]);

  return {
    mainAdmin: {
      username: settings.mainAdmin.username,
      password: settings.mainAdmin.password,
      passwordUpdatedAt: settings.mainAdmin.passwordUpdatedAt
        ? new Date(settings.mainAdmin.passwordUpdatedAt).toISOString()
        : null,
      lastLoginAt: settings.mainAdmin.lastLoginAt
        ? new Date(settings.mainAdmin.lastLoginAt).toISOString()
        : null
    },
    heroImage: settings.heroImage || "",
    officeBearers: bearers.map(serializeAdminBearer),
    events: events.map(serializeEvent),
    achievements: achievements.map(serializeAchievement),
    activityLogs: logs.map(serializeLog),
    clubPasses: passes.map(serializePass)
  };
}

// Auth middleware
async function requireSession(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!token) {
      return res.status(401).json({ error: "Authentication required." });
    }
    const session = await Session.findOne({ token }).lean();
    if (!session) {
      return res.status(401).json({ error: "Session expired. Please log in again." });
    }
    req.session = session;
    next();
  } catch {
    res.status(500).json({ error: "Failed to verify session." });
  }
}

function requireMainAdmin(req, res, next) {
  if (req.session?.role !== "main") {
    return res.status(403).json({ error: "Main Admin access required." });
  }
  next();
}

// Strict guard: ONLY #01 The Vanguard (President) can manage Achievements
function requirePresident(req, res, next) {
  if (req.session?.role !== "bearer" || Number(req.session?.bearerId) !== 1) {
    return res.status(403).json({
      error: "Only the President (#01 The Vanguard) can add, edit, or delete achievements."
    });
  }
  next();
}

// ---------- Public Routes ----------

app.get("/api/health", (_req, res) => {
  res.json({
    ok: mongoose.connection.readyState === 1,
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected"
  });
});

app.get("/api/public", async (_req, res) => {
  try {
    const [settings, bearers, events, achievements] = await Promise.all([
      getOrCreateSettings(),
      OfficeBearer.find().sort({ id: 1 }).lean(),
      EventModel.find().sort({ createdAt: -1 }).lean(),
      Achievement.find().sort({ createdAt: -1 }).lean()
    ]);

    res.json({
      heroImage: settings.heroImage || "",
      officeBearers: bearers.map(sanitizePublicBearer),
      events: events.map(serializeEvent),
      achievements: achievements.map(serializeAchievement)
    });
  } catch (err) {
    console.error("GET /api/public error:", err);
    res.status(500).json({ error: "Failed to load club data from database." });
  }
});

// Register club pass from Contact form (saved to MongoDB)
app.post("/api/passes", async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const roll = String(req.body?.roll || "").trim();
    const email = String(req.body?.email || "").trim();
    const track = String(req.body?.track || "").trim();
    const event = String(req.body?.event || "General Club Membership").trim();

    if (!name || !roll || !email) {
      return res.status(400).json({ error: "Name, roll number, and email are required." });
    }

    const passId = `KLM-${crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5)}`;
    const passDoc = await ClubPass.create({
      passId,
      name,
      roll,
      email,
      track,
      event,
      status: "pending"
    });
    await logActivity(
      name,
      `Submitted join request ${passId} — notified President (#01) for approval`,
      "registration"
    );

    res.status(201).json(serializePass(passDoc));
  } catch (err) {
    console.error("POST /api/passes error:", err);
    res.status(500).json({ error: "Could not save registration pass." });
  }
});

// ---------- Authentication ----------

app.post("/api/auth/main", async (req, res) => {
  try {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");
    const settings = await getOrCreateSettings();

    if (username !== settings.mainAdmin.username || password !== settings.mainAdmin.password) {
      return res.status(401).json({ error: "Invalid Main Admin username or password." });
    }

    settings.mainAdmin.lastLoginAt = new Date();
    await settings.save();
    await logActivity("Main Admin", "Signed in to Main Admin Portal", "login");

    const token = crypto.randomBytes(32).toString("hex");
    await Session.create({ token, role: "main", bearerId: null });

    const adminState = await buildAdminState();
    res.json({ token, role: "main", ...adminState });
  } catch (err) {
    console.error("POST /api/auth/main error:", err);
    res.status(500).json({ error: "Main Admin login failed." });
  }
});

app.post("/api/auth/bearer", async (req, res) => {
  try {
    const bearerId = Number(req.body?.bearerId);
    const password = String(req.body?.password || "");
    if (!Number.isFinite(bearerId)) {
      return res.status(400).json({ error: "Please select an office bearer posting." });
    }

    const bearer = await OfficeBearer.findOne({ id: bearerId });
    if (!bearer) {
      return res.status(404).json({ error: "Selected posting was not found." });
    }
    if (password !== bearer.password) {
      return res.status(401).json({ error: `Invalid password for ${bearer.title}.` });
    }

    bearer.lastLoginAt = new Date();
    await bearer.save();
    await logActivity(`#${bearer.id} ${bearer.title}`, "Signed in to Office Bearer Portal", "login");

    const token = crypto.randomBytes(32).toString("hex");
    await Session.create({ token, role: "bearer", bearerId: bearer.id });

    const [allBearers, events, achievements, pendingRequestsCount] = await Promise.all([
      OfficeBearer.find().sort({ id: 1 }).lean(),
      EventModel.find().sort({ createdAt: -1 }).lean(),
      Achievement.find().sort({ createdAt: -1 }).lean(),
      bearer.id === 1 ? ClubPass.countDocuments({ status: "pending" }) : Promise.resolve(0)
    ]);

    res.json({
      token,
      role: "bearer",
      bearer: serializeAdminBearer(bearer),
      officeBearers: allBearers.map(sanitizePublicBearer),
      events: events.map(serializeEvent),
      achievements: achievements.map(serializeAchievement),
      pendingRequestsCount
    });
  } catch (err) {
    console.error("POST /api/auth/bearer error:", err);
    res.status(500).json({ error: "Office Bearer login failed." });
  }
});

app.post("/api/auth/logout", requireSession, async (req, res) => {
  try {
    await Session.deleteOne({ token: req.session.token });
    res.json({ ok: true });
  } catch {
    res.json({ ok: true });
  }
});

app.get("/api/auth/me", requireSession, async (req, res) => {
  try {
    if (req.session.role === "main") {
      const adminState = await buildAdminState();
      return res.json({ role: "main", ...adminState });
    }

    const bearer = await OfficeBearer.findOne({ id: req.session.bearerId });
    if (!bearer) {
      await Session.deleteOne({ token: req.session.token });
      return res.status(401).json({ error: "Posting no longer exists." });
    }
    const [allBearers, events, achievements, pendingRequestsCount] = await Promise.all([
      OfficeBearer.find().sort({ id: 1 }).lean(),
      EventModel.find().sort({ createdAt: -1 }).lean(),
      Achievement.find().sort({ createdAt: -1 }).lean(),
      bearer.id === 1 ? ClubPass.countDocuments({ status: "pending" }) : Promise.resolve(0)
    ]);
    return res.json({
      role: "bearer",
      bearer: serializeAdminBearer(bearer),
      officeBearers: allBearers.map(sanitizePublicBearer),
      events: events.map(serializeEvent),
      achievements: achievements.map(serializeAchievement),
      pendingRequestsCount
    });
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    res.status(500).json({ error: "Failed to restore session." });
  }
});

// ---------- Main Admin Routes ----------

app.get("/api/admin/state", requireSession, requireMainAdmin, async (_req, res) => {
  try {
    res.json(await buildAdminState());
  } catch (err) {
    console.error("GET /api/admin/state error:", err);
    res.status(500).json({ error: "Failed to fetch admin state." });
  }
});

app.put("/api/admin/hero-image", requireSession, requireMainAdmin, async (req, res) => {
  try {
    const heroImage = typeof req.body?.heroImage === "string" ? req.body.heroImage : "";
    const settings = await getOrCreateSettings();
    settings.heroImage = heroImage;
    await settings.save();
    await logActivity(
      "Main Admin",
      heroImage ? "Updated Home hero office bearers image" : "Restored default Home hero image",
      "update"
    );
    res.json(await buildAdminState());
  } catch (err) {
    console.error("PUT /api/admin/hero-image error:", err);
    res.status(500).json({ error: "Failed to update hero image." });
  }
});

app.put("/api/admin/main-credentials", requireSession, requireMainAdmin, async (req, res) => {
  try {
    const username = String(req.body?.username || "").trim();
    const password = String(req.body?.password || "");
    if (!username || !password) {
      return res.status(400).json({ error: "Username and password cannot be empty." });
    }
    const settings = await getOrCreateSettings();
    settings.mainAdmin.username = username;
    settings.mainAdmin.password = password;
    settings.mainAdmin.passwordUpdatedAt = new Date();
    await settings.save();
    await logActivity("Main Admin", "Updated Main Admin login credentials", "password");
    res.json(await buildAdminState());
  } catch (err) {
    console.error("PUT /api/admin/main-credentials error:", err);
    res.status(500).json({ error: "Failed to update Main Admin credentials." });
  }
});

app.post("/api/admin/bearers", requireSession, requireMainAdmin, async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim();
    if (!title) {
      return res.status(400).json({ error: "Posting title is required." });
    }
    const latest = await OfficeBearer.findOne().sort({ id: -1 }).lean();
    const nextId = latest ? Number(latest.id) + 1 : 1;
    const password = String(req.body?.password || DEFAULT_CREDENTIAL);

    await OfficeBearer.create({
      id: nextId,
      category: String(req.body?.category || "Executive Leadership"),
      title,
      holderName: String(req.body?.holderName || "").trim(),
      department: String(req.body?.department || "").trim(),
      section: String(req.body?.section || "").trim(),
      year: String(req.body?.year || "").trim(),
      description: String(req.body?.description || "").trim(),
      image: typeof req.body?.image === "string" ? req.body.image : "",
      password,
      passwordUpdatedAt: password !== DEFAULT_CREDENTIAL ? new Date() : null,
      passwordUpdatedBy: "Main Admin",
      lastLoginAt: null
    });

    await logActivity("Main Admin", `Created new post #${nextId} — ${title}`, "update");
    res.status(201).json(await buildAdminState());
  } catch (err) {
    console.error("POST /api/admin/bearers error:", err);
    res.status(500).json({ error: "Failed to create post." });
  }
});

app.put("/api/admin/bearers/:id", requireSession, requireMainAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const bearer = await OfficeBearer.findOne({ id });
    if (!bearer) return res.status(404).json({ error: "Post not found." });

    const allowed = [
      "title",
      "category",
      "holderName",
      "department",
      "section",
      "year",
      "description",
      "image"
    ];
    for (const field of allowed) {
      if (field in (req.body || {})) {
        bearer[field] = typeof req.body[field] === "string" ? req.body[field] : "";
      }
    }
    if (!bearer.title.trim()) {
      return res.status(400).json({ error: "Posting title cannot be empty." });
    }
    await bearer.save();

    const reason = String(req.body?.reason || "post details updated");
    await logActivity("Main Admin", `#${id} ${bearer.title} — ${reason}`, "update");
    res.json(await buildAdminState());
  } catch (err) {
    console.error("PUT /api/admin/bearers/:id error:", err);
    res.status(500).json({ error: "Failed to update post." });
  }
});

app.put("/api/admin/bearers/:id/password", requireSession, requireMainAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const password = String(req.body?.password || "");
    const actor = String(req.body?.actor || "Main Admin");
    if (!password) {
      return res.status(400).json({ error: "Password cannot be empty." });
    }
    const bearer = await OfficeBearer.findOne({ id });
    if (!bearer) return res.status(404).json({ error: "Post not found." });

    bearer.password = password;
    bearer.passwordUpdatedAt = new Date();
    bearer.passwordUpdatedBy = actor;
    await bearer.save();

    await logActivity(actor, `Updated password for #${id} ${bearer.title}`, "password");
    res.json(await buildAdminState());
  } catch (err) {
    console.error("PUT /api/admin/bearers/:id/password error:", err);
    res.status(500).json({ error: "Failed to update password." });
  }
});

app.delete("/api/admin/bearers/:id", requireSession, requireMainAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const bearer = await OfficeBearer.findOneAndDelete({ id });
    if (!bearer) return res.status(404).json({ error: "Post not found." });
    await Session.deleteMany({ role: "bearer", bearerId: id });
    await logActivity("Main Admin", `Deleted post #${id} — ${bearer.title}`, "update");
    res.json(await buildAdminState());
  } catch (err) {
    console.error("DELETE /api/admin/bearers/:id error:", err);
    res.status(500).json({ error: "Failed to delete post." });
  }
});

app.delete("/api/admin/logs", requireSession, requireMainAdmin, async (_req, res) => {
  try {
    await ActivityLog.deleteMany({});
    res.json(await buildAdminState());
  } catch (err) {
    console.error("DELETE /api/admin/logs error:", err);
    res.status(500).json({ error: "Failed to clear activity logs." });
  }
});

app.delete("/api/admin/passes/:id", requireSession, requireMainAdmin, async (req, res) => {
  try {
    await ClubPass.findByIdAndDelete(req.params.id);
    res.json(await buildAdminState());
  } catch (err) {
    console.error("DELETE /api/admin/passes/:id error:", err);
    res.status(500).json({ error: "Failed to delete club pass." });
  }
});

// ---------- Office Bearer Password Self-Update ----------

app.put("/api/bearer/password", requireSession, async (req, res) => {
  try {
    if (req.session.role !== "bearer") {
      return res.status(403).json({ error: "Office Bearer access required." });
    }
    const currentPassword = String(req.body?.currentPassword || "");
    const newPassword = String(req.body?.newPassword || "");

    const bearer = await OfficeBearer.findOne({ id: req.session.bearerId });
    if (!bearer) return res.status(404).json({ error: "Post not found." });
    if (currentPassword !== bearer.password) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }
    if (newPassword.length < 4) {
      return res.status(400).json({ error: "New password must be at least 4 characters." });
    }

    bearer.password = newPassword;
    bearer.passwordUpdatedAt = new Date();
    bearer.passwordUpdatedBy = "Office Bearer";
    await bearer.save();

    await logActivity("Office Bearer", `Updated password for #${bearer.id} ${bearer.title}`, "password");
    res.json({ bearer: serializeAdminBearer(bearer) });
  } catch (err) {
    console.error("PUT /api/bearer/password error:", err);
    res.status(500).json({ error: "Failed to update password." });
  }
});

// ---------- Events Routes (MongoDB) ----------

app.post("/api/events", requireSession, async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim();
    const category = String(req.body?.category || "").trim();
    const date = String(req.body?.date || "").trim().toUpperCase();
    const venue = String(req.body?.venue || "").trim();
    const summary = String(req.body?.summary || "").trim();
    const image = typeof req.body?.image === "string" ? req.body.image : "";

    if (!title || !category || !date || !venue || !summary) {
      return res.status(400).json({ error: "All required event fields must be filled." });
    }

    let uploadedBy = "Main Admin";
    let uploadedById = null;

    if (req.session.role === "bearer") {
      const bearer = await OfficeBearer.findOne({ id: req.session.bearerId }).lean();
      if (!bearer) return res.status(404).json({ error: "Office bearer posting not found." });
      uploadedBy = bearer.title;
      uploadedById = bearer.id;
    }

    const created = await EventModel.create({
      title,
      category,
      date,
      venue,
      summary,
      image,
      uploadedBy,
      uploadedById
    });

    await logActivity(
      uploadedById ? `#${uploadedById} ${uploadedBy}` : "Main Admin",
      `Published event "${title}"`,
      "event"
    );

    const events = await EventModel.find().sort({ createdAt: -1 }).lean();
    res.status(201).json({ event: serializeEvent(created), events: events.map(serializeEvent) });
  } catch (err) {
    console.error("POST /api/events error:", err);
    res.status(500).json({ error: "Failed to publish event." });
  }
});

app.delete("/api/events/:id", requireSession, async (req, res) => {
  try {
    const ev = await EventModel.findById(req.params.id);
    if (!ev) return res.status(404).json({ error: "Event not found." });

    if (req.session.role === "bearer" && ev.uploadedById !== req.session.bearerId) {
      return res.status(403).json({ error: "You can only delete events you published." });
    }

    await EventModel.findByIdAndDelete(req.params.id);
    const actor =
      req.session.role === "main"
        ? "Main Admin"
        : ev.uploadedBy || `Post #${req.session.bearerId}`;
    await logActivity(actor, `Removed event "${ev.title}"`, "event");

    const events = await EventModel.find().sort({ createdAt: -1 }).lean();
    res.json({ events: events.map(serializeEvent) });
  } catch (err) {
    console.error("DELETE /api/events/:id error:", err);
    res.status(500).json({ error: "Failed to delete event." });
  }
});

// ---------- Achievements Routes (PRESIDENT #01 ONLY) ----------

app.post("/api/achievements", requireSession, requirePresident, async (req, res) => {
  try {
    const title = String(req.body?.title || "").trim();
    const category = String(req.body?.category || "Award").trim();
    const date = String(req.body?.date || "").trim().toUpperCase();
    const achievedBy = String(req.body?.achievedBy || "").trim();
    const description = String(req.body?.description || "").trim();
    const image = typeof req.body?.image === "string" ? req.body.image : "";

    if (!title || !date || !description) {
      return res.status(400).json({ error: "Title, date, and description are required." });
    }

    const president = await OfficeBearer.findOne({ id: 1 }).lean();
    const createdBy = president?.title || "The Vanguard (President)";

    const created = await Achievement.create({
      title,
      category,
      date,
      achievedBy,
      description,
      image,
      createdBy,
      createdById: 1
    });

    await logActivity(`#1 ${createdBy}`, `Added achievement "${title}"`, "achievement");
    const achievements = await Achievement.find().sort({ createdAt: -1 }).lean();
    res.status(201).json({
      achievement: serializeAchievement(created),
      achievements: achievements.map(serializeAchievement)
    });
  } catch (err) {
    console.error("POST /api/achievements error:", err);
    res.status(500).json({ error: "Failed to save achievement." });
  }
});

app.put("/api/achievements/:id", requireSession, requirePresident, async (req, res) => {
  try {
    const doc = await Achievement.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: "Achievement not found." });

    const allowed = ["title", "category", "date", "achievedBy", "description", "image"];
    for (const field of allowed) {
      if (field in (req.body || {})) {
        const val = typeof req.body[field] === "string" ? req.body[field].trim() : "";
        doc[field] = field === "date" ? val.toUpperCase() : val;
      }
    }
    if (!doc.title || !doc.date || !doc.description) {
      return res.status(400).json({ error: "Title, date, and description are required." });
    }
    await doc.save();

    await logActivity(`#1 ${doc.createdBy}`, `Updated achievement "${doc.title}"`, "achievement");
    const achievements = await Achievement.find().sort({ createdAt: -1 }).lean();
    res.json({
      achievement: serializeAchievement(doc),
      achievements: achievements.map(serializeAchievement)
    });
  } catch (err) {
    console.error("PUT /api/achievements/:id error:", err);
    res.status(500).json({ error: "Failed to update achievement." });
  }
});

app.delete("/api/achievements/:id", requireSession, requirePresident, async (req, res) => {
  try {
    const doc = await Achievement.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: "Achievement not found." });

    await logActivity(`#1 ${doc.createdBy || "President"}`, `Deleted achievement "${doc.title}"`, "achievement");
    const achievements = await Achievement.find().sort({ createdAt: -1 }).lean();
    res.json({ achievements: achievements.map(serializeAchievement) });
  } catch (err) {
    console.error("DELETE /api/achievements/:id error:", err);
    res.status(500).json({ error: "Failed to delete achievement." });
  }
});

// ---------- President-Exclusive Join Requests & Email Automation Routes ----------

app.get("/api/president/requests", requireSession, requirePresident, async (_req, res) => {
  try {
    res.json(await buildPresidentRequestsPayload());
  } catch (err) {
    console.error("GET /api/president/requests error:", err);
    res.status(500).json({ error: "Failed to load join requests." });
  }
});

app.put("/api/president/settings", requireSession, requirePresident, async (req, res) => {
  try {
    const settings = await getOrCreateSettings();
    if (typeof req.body?.whatsappGroupLink === "string") {
      settings.whatsappGroupLink = req.body.whatsappGroupLink.trim();
    }
    if (!settings.emailConfig) {
      settings.emailConfig = {};
    }
    if (typeof req.body?.smtpHost === "string") {
      settings.emailConfig.smtpHost = req.body.smtpHost.trim() || "smtp.gmail.com";
    }
    if (req.body?.smtpPort !== undefined && req.body?.smtpPort !== "") {
      settings.emailConfig.smtpPort = Number(req.body.smtpPort) || 587;
    }
    if (typeof req.body?.smtpUser === "string") {
      settings.emailConfig.smtpUser = req.body.smtpUser.trim();
    }
    if (typeof req.body?.fromName === "string") {
      settings.emailConfig.fromName = req.body.fromName.trim() || "KALAM CSE Club";
    }
    // Only overwrite stored SMTP password when a new one is entered
    if (typeof req.body?.smtpPass === "string" && req.body.smtpPass.trim() !== "") {
      settings.emailConfig.smtpPass = req.body.smtpPass.trim();
    }
    settings.markModified("emailConfig");
    await settings.save();

    await logActivity("President (#01)", "Updated WhatsApp group link / email automation settings", "update");
    res.json(await buildPresidentRequestsPayload());
  } catch (err) {
    console.error("PUT /api/president/settings error:", err);
    res.status(500).json({ error: "Failed to save email/WhatsApp settings." });
  }
});

app.post("/api/president/test-email", requireSession, requirePresident, async (req, res) => {
  try {
    const to = String(req.body?.to || "").trim();
    if (!to) return res.status(400).json({ error: "Enter a recipient email address for the test." });
    const settings = await getOrCreateSettings();
    await sendTestEmail({ to, settingsDoc: settings });
    res.json({ ok: true, message: `Test email sent to ${to}!` });
  } catch (err) {
    console.error("POST /api/president/test-email error:", err);
    res.status(400).json({ error: err.message || "Test email failed." });
  }
});

app.post("/api/president/requests/:id/accept", requireSession, requirePresident, async (req, res) => {
  try {
    const doc = await ClubPass.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: "Request not found." });

    const settings = await getOrCreateSettings();
    doc.status = "accepted";
    doc.reviewedAt = new Date();
    doc.reviewedBy = "The Vanguard (President)";

    const mailRes = await sendAcceptanceEmail({ candidate: doc, settingsDoc: settings });
    doc.emailSent = mailRes.sent;
    doc.emailSentAt = mailRes.sent ? new Date() : null;
    doc.emailError = mailRes.error || "";
    await doc.save();

    await logActivity(
      "President (#01)",
      `Accepted ${doc.name} (${doc.passId}) — email ${mailRes.sent ? "sent" : `not sent: ${mailRes.error}`}`,
      "registration"
    );

    const payload = await buildPresidentRequestsPayload();
    res.json({ ...payload, emailResult: mailRes });
  } catch (err) {
    console.error("POST /api/president/requests/:id/accept error:", err);
    res.status(500).json({ error: "Failed to accept request." });
  }
});

app.post("/api/president/requests/:id/reject", requireSession, requirePresident, async (req, res) => {
  try {
    const doc = await ClubPass.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: "Request not found." });

    doc.status = "rejected";
    doc.reviewedAt = new Date();
    doc.reviewedBy = "The Vanguard (President)";
    await doc.save();

    await logActivity("President (#01)", `Rejected request ${doc.passId} (${doc.name})`, "registration");
    res.json(await buildPresidentRequestsPayload());
  } catch (err) {
    console.error("POST /api/president/requests/:id/reject error:", err);
    res.status(500).json({ error: "Failed to reject request." });
  }
});

app.post("/api/president/requests/accept-all", requireSession, requirePresident, async (_req, res) => {
  try {
    const settings = await getOrCreateSettings();
    const pendingDocs = await ClubPass.find({ status: "pending" });

    let acceptedCount = 0;
    let emailsSent = 0;
    let emailsFailed = 0;

    for (const doc of pendingDocs) {
      doc.status = "accepted";
      doc.reviewedAt = new Date();
      doc.reviewedBy = "The Vanguard (President)";
      const mailRes = await sendAcceptanceEmail({ candidate: doc, settingsDoc: settings });
      doc.emailSent = mailRes.sent;
      doc.emailSentAt = mailRes.sent ? new Date() : null;
      doc.emailError = mailRes.error || "";
      await doc.save();

      acceptedCount += 1;
      if (mailRes.sent) emailsSent += 1;
      else emailsFailed += 1;
    }

    if (acceptedCount > 0) {
      await logActivity(
        "President (#01)",
        `Bulk accepted ${acceptedCount} pending requests (${emailsSent} emails sent, ${emailsFailed} failed)`,
        "registration"
      );
    }

    const payload = await buildPresidentRequestsPayload();
    res.json({
      ...payload,
      summary: { acceptedCount, emailsSent, emailsFailed }
    });
  } catch (err) {
    console.error("POST /api/president/requests/accept-all error:", err);
    res.status(500).json({ error: "Bulk accept failed." });
  }
});

app.post("/api/president/requests/resend-failed", requireSession, requirePresident, async (_req, res) => {
  try {
    const settings = await getOrCreateSettings();
    const failedDocs = await ClubPass.find({ status: "accepted", emailSent: { $ne: true } });

    let emailsSent = 0;
    let emailsFailed = 0;

    for (const doc of failedDocs) {
      const mailRes = await sendAcceptanceEmail({ candidate: doc, settingsDoc: settings });
      doc.emailSent = mailRes.sent;
      doc.emailSentAt = mailRes.sent ? new Date() : null;
      doc.emailError = mailRes.error || "";
      await doc.save();

      if (mailRes.sent) emailsSent += 1;
      else emailsFailed += 1;
    }

    if (failedDocs.length > 0) {
      await logActivity(
        "President (#01)",
        `Retried ${failedDocs.length} WhatsApp invite emails (${emailsSent} sent, ${emailsFailed} failed)`,
        "registration"
      );
    }

    const payload = await buildPresidentRequestsPayload();
    res.json({
      ...payload,
      summary: { retriedCount: failedDocs.length, emailsSent, emailsFailed }
    });
  } catch (err) {
    console.error("POST /api/president/requests/resend-failed error:", err);
    res.status(500).json({ error: "Failed to retry emails." });
  }
});

// Serve production build if available
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(distDir, "index.html"));
  });
}

// ---------- Startup ----------

async function start() {
  if (!MONGODB_URI) {
    console.error("Missing MONGODB_URI in environment (.env).");
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGODB_URI, {
      serverSelectionTimeoutMS: 12000
    });
    console.log("Connected to MongoDB Atlas successfully.");
    await seedDatabaseIfEmpty();

    app.listen(PORT, () => {
      console.log(`KALAM API server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("MongoDB connection failed:", err.message || err);
    process.exit(1);
  }
}

start();
