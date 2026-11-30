// "Who's watching?" identity - no password, just a personKey remembered
// locally so a manager can tailor the site to themselves. Deliberately keyed
// by personKey (not managerId): identity is a person concept and should
// survive team-name/manager-id churn across seasons, same reasoning as
// manager-profiles.json and league-lore.json.
const STORAGE_KEY = "fpl-identity";
const EVENT_NAME = "fpl:identitychange";
let remembered = null;

export function getIdentity() {
  try { return localStorage.getItem(STORAGE_KEY) || null; } catch { return remembered; } // storage blocked: just for this visit
}

export function setIdentity(personKey) {
  remembered = personKey;
  try { localStorage.setItem(STORAGE_KEY, personKey); } catch { /* storage blocked */ }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { personKey } }));
}

export function clearIdentity() {
  remembered = null;
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage blocked */ }
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { personKey: null } }));
}

// Returns an unsubscribe function.
export function onIdentityChange(fn) {
  window.addEventListener(EVENT_NAME, fn);
  return () => window.removeEventListener(EVENT_NAME, fn);
}
