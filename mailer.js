import nodemailer from "nodemailer";

/**
 * Resolves active SMTP & WhatsApp settings (MongoDB settings take precedence over .env).
 */
export function resolveMailSettings(settingsDoc) {
  const dbCfg = settingsDoc?.emailConfig || {};
  return {
    smtpHost: (dbCfg.smtpHost || process.env.SMTP_HOST || "smtp.gmail.com").trim(),
    smtpPort: Number(dbCfg.smtpPort || process.env.SMTP_PORT || 587),
    smtpUser: (dbCfg.smtpUser || process.env.SMTP_USER || "").trim(),
    smtpPass: (dbCfg.smtpPass || process.env.SMTP_PASS || "").trim(),
    fromName: (dbCfg.fromName || process.env.SMTP_FROM_NAME || "KALAM CSE Club").trim(),
    whatsappGroupLink: (
      settingsDoc?.whatsappGroupLink ||
      process.env.WHATSAPP_GROUP_LINK ||
      ""
    ).trim()
  };
}

function createTransporter(cfg) {
  return nodemailer.createTransport({
    host: cfg.smtpHost,
    port: cfg.smtpPort,
    secure: cfg.smtpPort === 465,
    auth: {
      user: cfg.smtpUser,
      pass: cfg.smtpPass
    }
  });
}

/**
 * Sends a branded WhatsApp group invite email to an accepted candidate.
 * Returns { sent: boolean, error?: string } without throwing so bulk accept never aborts.
 */
export async function sendAcceptanceEmail({ candidate, settingsDoc }) {
  const cfg = resolveMailSettings(settingsDoc);

  if (!cfg.whatsappGroupLink) {
    return {
      sent: false,
      error: "WhatsApp group invite link is not configured yet."
    };
  }
  if (!cfg.smtpUser || !cfg.smtpPass) {
    return {
      sent: false,
      error: "SMTP email credentials (Sender Email & App Password) are not configured yet."
    };
  }

  try {
    const transporter = createTransporter(cfg);
    const safeName = candidate.name || "Student";
    const safeEvent = candidate.event || "General Club Membership";
    const subject = `Welcome to KALAM (களம்)! Your Membership is Approved — ${candidate.passId}`;

    const text = [
      `Hi ${safeName},`,
      ``,
      `Congratulations! Your request to join KALAM (களம்) — Computer Science & Engineering Club has been approved by the President.`,
      ``,
      `Pass ID: ${candidate.passId}`,
      `Roll / Register No.: ${candidate.roll}`,
      `Event / Interest: ${safeEvent}`,
      ``,
      `Join our official WhatsApp group using the link below:`,
      cfg.whatsappGroupLink,
      ``,
      `See you in the arena!`,
      `${cfg.fromName}`
    ].join("\n");

    const html = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 580px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;">
        <div style="background: #0c2340; padding: 24px 28px; border-bottom: 4px solid #c88a2e;">
          <p style="margin: 0; color: #f3c46b; font-size: 12px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase;">KALAM (களம்) · CSE Club</p>
          <h1 style="margin: 6px 0 0; color: #ffffff; font-size: 24px;">Membership Approved!</h1>
        </div>
        <div style="padding: 26px 28px; color: #1e293b; line-height: 1.6;">
          <p style="margin-top: 0; font-size: 15px;">Hi <strong>${escapeHtml(safeName)}</strong>,</p>
          <p style="font-size: 15px;">Congratulations! Your request to join <strong>KALAM (களம்)</strong> has been accepted by the President.</p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px; margin: 18px 0; font-size: 14px;">
            <div><strong>Pass ID:</strong> ${escapeHtml(candidate.passId)}</div>
            <div><strong>Roll / Register No.:</strong> ${escapeHtml(candidate.roll)}</div>
            <div><strong>Event / Interest:</strong> ${escapeHtml(safeEvent)}</div>
          </div>
          <p style="font-size: 15px; margin-bottom: 18px;">Click the button below to join the official KALAM WhatsApp group:</p>
          <p style="text-align: center; margin: 22px 0;">
            <a href="${escapeAttr(cfg.whatsappGroupLink)}" style="display: inline-block; background: #c88a2e; color: #ffffff; text-decoration: none; font-weight: 700; padding: 13px 26px; border-radius: 999px; font-size: 14px; letter-spacing: 0.5px;">
              Join KALAM WhatsApp Group →
            </a>
          </p>
          <p style="font-size: 12px; color: #64748b; word-break: break-all;">
            Or copy this link: <a href="${escapeAttr(cfg.whatsappGroupLink)}" style="color: #0c2340;">${escapeHtml(cfg.whatsappGroupLink)}</a>
          </p>
          <p style="margin-bottom: 0; font-size: 14px; color: #475569;">See you in the arena!<br/><strong>${escapeHtml(cfg.fromName)}</strong></p>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: `"${cfg.fromName}" <${cfg.smtpUser}>`,
      to: candidate.email,
      subject,
      text,
      html
    });

    return { sent: true, error: "" };
  } catch (err) {
    return {
      sent: false,
      error: err?.message || "Failed to send email via SMTP."
    };
  }
}

export async function sendTestEmail({ to, settingsDoc }) {
  const cfg = resolveMailSettings(settingsDoc);
  if (!cfg.smtpUser || !cfg.smtpPass) {
    throw new Error("Please enter Sender Email and App Password first.");
  }
  const transporter = createTransporter(cfg);
  await transporter.sendMail({
    from: `"${cfg.fromName}" <${cfg.smtpUser}>`,
    to,
    subject: "KALAM Club — Email Automation Test Successful",
    text: `Your SMTP email automation is configured correctly!\nWhatsApp Group Link: ${cfg.whatsappGroupLink || "(not set yet)"}`,
    html: `<div style="font-family: Arial, sans-serif; padding: 20px; border: 2px solid #c88a2e; border-radius: 12px;">
      <h2 style="color: #0c2340; margin-top: 0;">KALAM Email Automation Ready</h2>
      <p>Your SMTP credentials are working properly.</p>
      <p><strong>WhatsApp Group Link:</strong> ${escapeHtml(cfg.whatsappGroupLink || "Not set yet")}</p>
    </div>`
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(str) {
  return escapeHtml(str);
}
