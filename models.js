import mongoose from "mongoose";

const settingsSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    mainAdmin: {
      username: { type: String, required: true, default: "123456789" },
      password: { type: String, required: true, default: "123456789" },
      passwordUpdatedAt: { type: Date, default: null },
      lastLoginAt: { type: Date, default: null }
    },
    heroImage: { type: String, default: "" },
    whatsappGroupLink: { type: String, default: "" },
    emailConfig: {
      smtpHost: { type: String, default: "smtp.gmail.com" },
      smtpPort: { type: Number, default: 587 },
      smtpUser: { type: String, default: "" },
      smtpPass: { type: String, default: "" },
      fromName: { type: String, default: "KALAM CSE Club" }
    }
  },
  { timestamps: true }
);

const officeBearerSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true, index: true },
    category: { type: String, required: true },
    title: { type: String, required: true },
    holderName: { type: String, default: "" },
    department: { type: String, default: "" },
    section: { type: String, default: "" },
    year: { type: String, default: "" },
    description: { type: String, default: "" },
    image: { type: String, default: "" },
    password: { type: String, required: true, default: "123456789" },
    passwordUpdatedAt: { type: Date, default: null },
    passwordUpdatedBy: { type: String, default: "Default" },
    lastLoginAt: { type: Date, default: null }
  },
  { timestamps: true }
);

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    category: { type: String, required: true },
    date: { type: String, required: true },
    venue: { type: String, required: true },
    summary: { type: String, required: true },
    image: { type: String, default: "" },
    uploadedBy: { type: String, default: "KALAM Club" },
    uploadedById: { type: Number, default: null }
  },
  { timestamps: true }
);

const achievementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    category: { type: String, required: true, default: "Award" },
    date: { type: String, required: true },
    achievedBy: { type: String, default: "" },
    description: { type: String, required: true },
    image: { type: String, default: "" },
    createdBy: { type: String, default: "The Vanguard (President)" },
    createdById: { type: Number, default: 1 }
  },
  { timestamps: true }
);

const activityLogSchema = new mongoose.Schema({
  timestamp: { type: Date, default: Date.now, index: true },
  actor: { type: String, required: true },
  action: { type: String, required: true },
  type: { type: String, default: "info" }
});

const clubPassSchema = new mongoose.Schema(
  {
    passId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    roll: { type: String, required: true },
    email: { type: String, required: true },
    track: { type: String, default: "" },
    event: { type: String, default: "General Club Membership" },
    status: { type: String, enum: ["pending", "accepted", "rejected"], default: "pending", index: true },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: String, default: "" },
    emailSent: { type: Boolean, default: false },
    emailSentAt: { type: Date, default: null },
    emailError: { type: String, default: "" }
  },
  { timestamps: true }
);

const sessionSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true, index: true },
  role: { type: String, enum: ["main", "bearer"], required: true },
  bearerId: { type: Number, default: null },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 } // 7 days TTL
});

export const Settings = mongoose.model("Settings", settingsSchema);
export const OfficeBearer = mongoose.model("OfficeBearer", officeBearerSchema);
export const EventModel = mongoose.model("Event", eventSchema);
export const Achievement = mongoose.model("Achievement", achievementSchema);
export const ActivityLog = mongoose.model("ActivityLog", activityLogSchema);
export const ClubPass = mongoose.model("ClubPass", clubPassSchema);
export const Session = mongoose.model("Session", sessionSchema);
