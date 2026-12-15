import { useEffect, useState } from "react";
import { publicApi } from "../api";
import { siteUrl } from "../api/endpoints";

const CACHE_MS = 60 * 1000;
const REFRESH_MS = 5 * 60 * 1000;

const EMPTY = { announcement: null, links: [] };

let cached = null; // { at, promise }

// The banner and the sidebar both need this, and the sidebar remounts on
// every page, so share one request per minute between them.
function fetchNotices() {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    cached = {
      at: Date.now(),
      promise: publicApi
        .get(`${siteUrl}/notices`)
        .then((res) => res.data)
        // The notices are optional: if this fails the panel just shows none.
        .catch(() => EMPTY),
    };
  }
  return cached.promise;
}

// Returns { announcement, links }, or null until the first response.
export default function useNotices() {
  const [notices, setNotices] = useState(null);

  useEffect(() => {
    let live = true;
    const load = () => fetchNotices().then((n) => live && setNotices(n));

    load();
    // Pick up a new announcement without the client having to reload.
    const timer = setInterval(load, REFRESH_MS);

    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);

  return notices;
}
