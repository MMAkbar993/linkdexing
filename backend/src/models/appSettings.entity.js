const mongoose = require("mongoose");

// A single settings document, admin-editable, read by every part of the
// backend that needs a tunable value instead of a hardcoded constant.
// Starts with just the index-check price; add fields here as more
// admin-configurable settings come up.
const appSettingsSchema = new mongoose.Schema(
  {
    // Always "global" - one document, string id so src/services/settings.js
    // can upsert it by a known key instead of a generated ObjectId.
    _id: { type: String },
    // Credits charged per URL for an index check (Feature 2). 0.1 = 10
    // checks per credit, matching the client's original spec.
    costPerIndexCheck: {
      type: Number,
      default: 0.1,
      min: 0,
    },
    // Developer REST API (Feature 3) - applied per API key by
    // src/middleware/apiKeyAuth.js.
    apiRateLimitPerMinute: {
      type: Number,
      default: 60,
      min: 1,
    },
    apiRateLimitPerDay: {
      type: Number,
      default: 1000,
      min: 1,
    },
    // Banner shown at the top of the client panel. `version` goes up
    // whenever a new message is posted, which is how a client who closed
    // the old banner gets to see the new one.
    // (`kind`, not `type`: mongoose reads a nested `type` key as a type spec.)
    announcement: {
      enabled: { type: Boolean, default: false },
      kind: {
        type: String,
        enum: ["info", "warning", "urgent"],
        default: "info",
      },
      message: { type: String, default: "", maxlength: 500 },
      version: { type: Number, default: 0 },
    },
    // Three text links under the client panel menu, pointing at other sites.
    promoLinks: {
      type: [
        {
          _id: false,
          label: { type: String, default: "", maxlength: 40 },
          url: { type: String, default: "", maxlength: 500 },
          enabled: { type: Boolean, default: false },
        },
      ],
      default: () => [{}, {}, {}],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("appSettings", appSettingsSchema);
