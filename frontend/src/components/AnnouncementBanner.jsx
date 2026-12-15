import { useState } from "react";
import useNotices from "../hooks/useNotices";

const STORAGE_KEY = "dismissedAnnouncement";

const read = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    return null; // storage blocked: the banner just comes back next visit
  }
};

// Announcement from the admin, shown above the client panel. Closing it is
// remembered per announcement, so a newly posted one shows up again.
export default function AnnouncementBanner() {
  const notices = useNotices();
  const [dismissed, setDismissed] = useState(read);

  const announcement = notices?.announcement;
  if (!announcement || dismissed === String(announcement.id)) return null;

  const close = () => {
    setDismissed(String(announcement.id));
    try {
      localStorage.setItem(STORAGE_KEY, String(announcement.id));
    } catch (err) {}
  };

  return (
    <div
      className={`announcement announcement-${announcement.kind}`}
      role={announcement.kind === "urgent" ? "alert" : "status"}
    >
      <p className="announcement-text">{announcement.message}</p>
      <button
        type="button"
        className="announcement-close"
        onClick={close}
        aria-label="Close announcement"
      >
        &times;
      </button>
    </div>
  );
}
