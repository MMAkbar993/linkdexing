import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { privateApi } from '../api';
import { authUrl } from '../api/endpoints';

const MESSAGE_MAX = 500;
const LABEL_MAX = 40;

const KINDS = [
  { value: 'info', label: 'Info (blue)' },
  { value: 'warning', label: 'Warning (yellow)' },
  { value: 'urgent', label: 'Urgent (red)' },
];

const BLANK_LINKS = [0, 1, 2].map(() => ({ label: '', url: '', enabled: false }));

// Plain-looking checkbox row: the .form-x label style is small grey capitals,
// which reads wrong for an on/off switch.
const checkRow = { display: 'flex', alignItems: 'center', gap: 8, margin: 0 };
const checkLabel = {
  fontSize: 14.5,
  fontWeight: 500,
  color: 'inherit',
  textTransform: 'none',
  letterSpacing: 0,
};

const Announcements = () => {
  const [loading, setLoading] = useState(true);

  const [enabled, setEnabled] = useState(false);
  const [kind, setKind] = useState('info');
  const [message, setMessage] = useState('');
  const [savingBanner, setSavingBanner] = useState(false);

  const [links, setLinks] = useState(BLANK_LINKS);
  const [savingLinks, setSavingLinks] = useState(false);

  const load = (settings) => {
    const a = settings.announcement || {};
    setEnabled(Boolean(a.enabled));
    setKind(a.kind || 'info');
    setMessage(a.message || '');

    const saved = settings.promoLinks || [];
    setLinks(BLANK_LINKS.map((blank, i) => ({ ...blank, ...saved[i] })));
  };

  useEffect(() => {
    privateApi
      .get(`${authUrl}/settings`)
      .then((res) => load(res.data.settings))
      .catch((err) =>
        toast.error(err.response?.data?.message || 'Could not load settings')
      )
      .finally(() => setLoading(false));
  }, []);

  const saveBanner = async (e) => {
    e.preventDefault();

    if (enabled && !message.trim()) {
      toast.error('Write a message before switching the banner on.');
      return;
    }

    setSavingBanner(true);
    try {
      const res = await privateApi.post(`${authUrl}/announcement`, {
        enabled,
        kind,
        message,
      });
      load(res.data.settings);
      toast.success(enabled ? 'Banner is live' : 'Banner is off');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the banner');
    } finally {
      setSavingBanner(false);
    }
  };

  const setLink = (i, patch) =>
    setLinks((current) =>
      current.map((link, n) => (n === i ? { ...link, ...patch } : link))
    );

  const saveLinks = async (e) => {
    e.preventDefault();

    for (let i = 0; i < links.length; i++) {
      const { label, url, enabled: on } = links[i];
      if (on && (!label.trim() || !url.trim())) {
        toast.error(`Link ${i + 1}: add the text and the address first.`);
        return;
      }
    }

    setSavingLinks(true);
    try {
      const res = await privateApi.post(`${authUrl}/promo-links`, { links });
      load(res.data.settings);
      toast.success('Links saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the links');
    } finally {
      setSavingLinks(false);
    }
  };

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>Announcements</h1>
          <p>What your clients see at the top and in the menu of their panel.</p>
        </div>
      </div>

      <div className="card-x">
        <div className="card-head">
          <h2>Banner</h2>
        </div>
        <div className="card-body-x">
          {loading ? (
            <p className="muted">Loading…</p>
          ) : (
            <form className="form-x" onSubmit={saveBanner}>
              <div className="field" style={{ maxWidth: 640 }}>
                <label htmlFor="message">Message</label>
                <textarea
                  id="message"
                  rows={3}
                  className="form-control"
                  placeholder="e.g. A Google update is rolling out. Indexing may be slower than usual."
                  value={message}
                  maxLength={MESSAGE_MAX}
                  onChange={(e) => setMessage(e.target.value)}
                  disabled={savingBanner}
                />
                <p className="hint">
                  {message.length}/{MESSAGE_MAX}. Posting a new message shows
                  the banner again to clients who closed the old one.
                </p>
              </div>

              <div className="field" style={{ maxWidth: 280 }}>
                <label htmlFor="kind">Colour</label>
                <select
                  id="kind"
                  className="form-select"
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                  disabled={savingBanner}
                >
                  {KINDS.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field" style={checkRow}>
                <input
                  id="enabled"
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  disabled={savingBanner}
                />
                <label htmlFor="enabled" style={checkLabel}>
                  Show the banner to clients
                </label>
              </div>

              <button type="submit" className="btn-x solid" disabled={savingBanner}>
                {savingBanner ? 'Saving…' : 'Save'}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="card-x">
        <div className="card-head">
          <h2>Links under the menu</h2>
        </div>
        <div className="card-body-x">
          {loading ? (
            <p className="muted">Loading…</p>
          ) : (
            <form className="form-x" onSubmit={saveLinks}>
              {links.map((link, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'flex-end',
                    gap: 12,
                    marginBottom: 16,
                  }}
                >
                  <div className="field" style={{ width: 220 }}>
                    <label htmlFor={`label-${i}`}>Link {i + 1} text</label>
                    <input
                      id={`label-${i}`}
                      type="text"
                      className="form-control"
                      value={link.label}
                      maxLength={LABEL_MAX}
                      onChange={(e) => setLink(i, { label: e.target.value })}
                      disabled={savingLinks}
                    />
                  </div>

                  <div className="field" style={{ flex: '1 1 280px', maxWidth: 420 }}>
                    <label htmlFor={`url-${i}`}>Address</label>
                    <input
                      id={`url-${i}`}
                      type="url"
                      className="form-control"
                      placeholder="https://"
                      value={link.url}
                      onChange={(e) => setLink(i, { url: e.target.value })}
                      disabled={savingLinks}
                    />
                  </div>

                  <div className="field" style={{ ...checkRow, paddingBottom: 10 }}>
                    <input
                      id={`on-${i}`}
                      type="checkbox"
                      checked={link.enabled}
                      onChange={(e) => setLink(i, { enabled: e.target.checked })}
                      disabled={savingLinks}
                    />
                    <label htmlFor={`on-${i}`} style={checkLabel}>
                      Show
                    </label>
                  </div>
                </div>
              ))}

              <p className="hint" style={{ marginBottom: 16 }}>
                Links open in a new tab. Only the ones switched on are shown.
              </p>

              <button type="submit" className="btn-x solid" disabled={savingLinks}>
                {savingLinks ? 'Saving…' : 'Save'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default Announcements;
