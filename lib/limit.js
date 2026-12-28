// Allows each visitor a number of requests per minute, and everyone together a larger number.
export function createLimit({ each, all, now = Date.now }) {
  let minute = 0, total = 0, seen = new Map();
  return who => {
    const m = Math.floor(now() / 60000);
    if (m !== minute) { minute = m; total = 0; seen = new Map(); }
    const n = (seen.get(who) ?? 0) + 1;
    if (n > each || total >= all) return false;
    seen.set(who, n); total++; return true;
  };
}
