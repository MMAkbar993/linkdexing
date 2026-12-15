const router = require("express").Router();
const AppSettings = require("../../../models/appSettings.entity");

// Public, read-only: what the client panel shows to everyone - the banner and
// the extra links. Nothing else from settings is exposed here.
router.get("/notices", async (req, res, next) => {
  try {
    // lean + findById: no upsert, so a public GET never writes to the DB.
    const doc = await AppSettings.findById("global").lean();
    const a = doc?.announcement;

    const announcement =
      a?.enabled && a.message
        ? { id: a.version || 0, kind: a.kind || "info", message: a.message }
        : null;

    const links = (doc?.promoLinks || [])
      .filter((l) => l.enabled && l.label && l.url)
      .map(({ label, url }) => ({ label, url }));

    // An announcement must show up (and go away) right when it's changed.
    res.set("Cache-Control", "no-store");
    return res.json({ ok: true, announcement, links });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
