// A browser can hold on to an old copy of the page itself for a few minutes
// after a release. If the site has moved on since this page was saved, reload
// once (per version) so nobody sees old code running against new data.
const KEY = "code-version-reloaded";

export async function reloadIfOldCode({ mine = window.CODE_VERSION, store = () => sessionStorage, reload = () => location.reload(), get = fetch } = {}) {
  if (!mine) return false;
  try {
    const res = await get(`data/code-version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return false;
    const { version } = await res.json();
    if (!version || version === mine || store().getItem(KEY) === version) return false;
    store().setItem(KEY, version); // written first: if storage is blocked this throws and we never loop
    reload();
    return true;
  } catch {
    return false; // offline, mid-deploy or storage blocked: carry on with what we have
  }
}
