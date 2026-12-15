const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Admin = require("./models/admin.entity");
const { logAction } = require("../../../services/audit");
const settings = require("../../../services/settings");

exports.isAuthenticated = async (req, res) => {
  if (req.admin) {
    return res.json({
      ok: true,
    });
  }

  return res.status(200).json({
    ok: false,
  });
};

// Admin accounts now live in the database (see models/admin.entity.js) so
// that admin actions can be attributed to a person in the audit log. The
// single ADMIN_EMAIL/ADMIN_PASSWORD pair from .env still works as a fallback
// — useful for the very first login, before any database admin exists — but
// every login through it is flagged in the audit log as "legacy env admin"
// so it's visible that an account should be created to replace it.
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const admin = await Admin.findOne({ email });

    if (admin) {
      if (admin.isRestrict) {
        return res.status(403).json({
          ok: false,
          message: "This admin account has been restricted",
        });
      }

      const isValid = await bcrypt.compare(password, admin.password);

      if (!isValid) {
        return res.status(404).json({
          ok: false,
          message: "Invalid email or password",
        });
      }

      const token = jwt.sign(
        { admin: true, id: admin.id },
        process.env.JWT_ADMIN_SECRET,
        { expiresIn: "365d" }
      );

      await logAction({
        actorType: "admin",
        actorId: admin.id,
        action: "admin.login",
        targetType: "admin",
        targetId: admin.id,
      });

      return res.json({
        ok: true,
        token,
        admin: true,
      });
    }

    // Fallback: the single env-var admin, only usable while no database
    // admin accounts exist yet (so this path can't be left open forever by
    // accident once the team has migrated to real accounts).
    const anyAdminExists = await Admin.exists({});

    if (
      !anyAdminExists &&
      process.env.ADMIN_EMAIL &&
      email === process.env.ADMIN_EMAIL &&
      password === process.env.ADMIN_PASSWORD
    ) {
      const token = jwt.sign({ admin: true }, process.env.JWT_ADMIN_SECRET, {
        expiresIn: "365d",
      });

      await logAction({
        actorType: "system",
        action: "admin.login.legacy_env_admin",
        meta: { email },
      });

      return res.json({
        ok: true,
        token,
        admin: true,
      });
    }

    return res.status(404).json({
      ok: false,
      message: "Invalid email or password",
    });
  } catch (err) {
    return next(err);
  }
};

// Creates a new admin account. Only an already-authenticated admin can call
// this (see routes.js — gated by checkAuthStatus + isAdmin).
exports.createAdmin = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        ok: false,
        message: "name, email and password are required",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        ok: false,
        message: "Password must be at least 8 characters",
      });
    }

    const existing = await Admin.findOne({ email });
    if (existing) {
      return res.status(409).json({
        ok: false,
        message: "An admin with this email already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const admin = await Admin.create({ name, email, password: hashedPassword });

    await logAction({
      actorType: req.admin?.id ? "admin" : "system",
      actorId: req.admin?.id,
      action: "admin.created",
      targetType: "admin",
      targetId: admin.id,
      meta: { email },
    });

    admin.password = undefined;

    return res.status(201).json({
      ok: true,
      admin,
    });
  } catch (err) {
    return next(err);
  }
};

exports.listAdmins = async (req, res, next) => {
  try {
    const admins = await Admin.find().select("-password").sort({ createdAt: -1 });
    return res.json({ ok: true, admins });
  } catch (err) {
    return next(err);
  }
};

exports.checkAuthStatus = async (req, res, next) => {
  try {
    const { authorization } = req.headers;
    if (!authorization) {
      return res.status(404).json({
        ok: false,
        message: "No token provided",
      });
    }
    const token = authorization.split(" ")[1];

    const data = jwt.verify(token, process.env.JWT_ADMIN_SECRET);

    if (!data) {
      return res.status(401).json({
        ok: false,
        message: "Invalid token",
      });
    }

    if (data.admin) {
      // data.id is absent for the legacy env-var admin — req.admin stays a
      // plain `true` in that case, same as before this change.
      req.admin = data.id ? { id: data.id } : true;

      return next();
    }

    return res.status(401).json({
      ok: false,
      message: "Invalid token",
    });
  } catch (err) {
    return next(err);
  }
};

// Admin-adjustable site settings — currently just the index-check price.
// See routes.js for the isAdmin gate.
exports.getSettings = async (req, res, next) => {
  try {
    const doc = await settings.getSettings();
    return res.json({ ok: true, settings: doc });
  } catch (err) {
    return next(err);
  }
};

const POSITIVE_NUMBER_FIELDS = {
  costPerIndexCheck: "a non-negative number",
  apiRateLimitPerMinute: "a positive whole number",
  apiRateLimitPerDay: "a positive whole number",
};

exports.updateSettings = async (req, res, next) => {
  try {
    const patch = {};

    for (const field of Object.keys(POSITIVE_NUMBER_FIELDS)) {
      const value = req.body[field];
      if (value === undefined) continue;

      const isRateLimit = field !== "costPerIndexCheck";
      const valid = isRateLimit
        ? Number.isInteger(value) && value >= 1
        : Number.isFinite(value) && value >= 0;

      if (!valid) {
        return res.status(400).json({
          ok: false,
          message: `${field} must be ${POSITIVE_NUMBER_FIELDS[field]}`,
        });
      }
      patch[field] = value;
    }

    const doc = await settings.updateSettings(patch);

    await logAction({
      actorType: "admin",
      actorId: req.admin?.id,
      action: "settings.updated",
      meta: patch,
    });

    return res.json({ ok: true, settings: doc });
  } catch (err) {
    return next(err);
  }
};

const NOTICE_KINDS = ["info", "warning", "urgent"];
const MESSAGE_MAX = 500;
const LABEL_MAX = 40;
const PROMO_LINK_COUNT = 3;

// Only http(s): a "javascript:" link in the client panel would be an XSS hole.
const isHttpUrl = (value) => {
  try {
    const { protocol } = new URL(value);
    return protocol === "http:" || protocol === "https:";
  } catch (err) {
    return false;
  }
};

exports.updateAnnouncement = async (req, res, next) => {
  try {
    const { enabled, kind } = req.body;
    const message =
      typeof req.body.message === "string" ? req.body.message.trim() : "";

    let error = null;
    if (typeof enabled !== "boolean") error = "enabled must be true or false";
    else if (!NOTICE_KINDS.includes(kind))
      error = `kind must be one of: ${NOTICE_KINDS.join(", ")}`;
    else if (message.length > MESSAGE_MAX)
      error = `The message can be at most ${MESSAGE_MAX} characters`;
    else if (enabled && !message)
      error = "Write a message before switching the banner on";

    if (error) return res.status(400).json({ ok: false, message: error });

    const current = (await settings.getSettings()).announcement || {};

    // A new message, or a banner switched back on, counts as a new
    // announcement, so people who closed the last one see it again.
    const isNew =
      message !== (current.message || "") || (enabled && !current.enabled);

    const announcement = {
      enabled,
      kind,
      message,
      version: (current.version || 0) + (isNew ? 1 : 0),
    };

    const doc = await settings.updateSettings({ announcement });

    await logAction({
      actorType: "admin",
      actorId: req.admin?.id,
      action: "settings.announcement_updated",
      meta: announcement,
    });

    return res.json({ ok: true, settings: doc });
  } catch (err) {
    return next(err);
  }
};

exports.updatePromoLinks = async (req, res, next) => {
  try {
    const { links } = req.body;

    if (!Array.isArray(links) || links.length !== PROMO_LINK_COUNT) {
      return res.status(400).json({
        ok: false,
        message: `Send exactly ${PROMO_LINK_COUNT} links`,
      });
    }

    const promoLinks = [];

    for (let i = 0; i < links.length; i++) {
      const n = i + 1;
      const label = String(links[i]?.label ?? "").trim();
      const url = String(links[i]?.url ?? "").trim();
      const enabled = links[i]?.enabled === true;

      let error = null;
      if (label.length > LABEL_MAX)
        error = `Link ${n}: the text can be at most ${LABEL_MAX} characters`;
      else if (url && !isHttpUrl(url))
        error = `Link ${n}: the address must start with http:// or https://`;
      else if (enabled && (!label || !url))
        error = `Link ${n}: add the text and the address before switching it on`;

      if (error) return res.status(400).json({ ok: false, message: error });

      promoLinks.push({ label, url, enabled });
    }

    const doc = await settings.updateSettings({ promoLinks });

    await logAction({
      actorType: "admin",
      actorId: req.admin?.id,
      action: "settings.promo_links_updated",
      meta: { promoLinks },
    });

    return res.json({ ok: true, settings: doc });
  } catch (err) {
    return next(err);
  }
};

exports.isAdmin = (req, res, next) => {
  try {
    if (!req.admin) {
      return res.status(401).json({
        ok: false,
        message: "Only admin can access this route",
      });
    }

    return next();
  } catch (err) {
    return next(err);
  }
};
