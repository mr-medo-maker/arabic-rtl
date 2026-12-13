// Toolbar icon = the toggle. Orange when Arabic RTL is on for this site, gray when off.
var api = globalThis.browser || globalThis.chrome;
var ON = { 16: 'icons/16.png', 32: 'icons/32.png' };
var OFF = { 16: 'icons/off-16.png', 32: 'icons/off-32.png' };

function siteOf(url) {
  try { var u = new URL(url); return u.hostname || u.protocol; } catch (e) { return null; }
}
function paint(tabId, on) {
  api.action.setIcon({ tabId: tabId, path: on ? ON : OFF }).catch(function () {});
  api.action.setTitle({ tabId: tabId, title: on ? 'عربي RTL: شغال — دوس عشان تقفله' : 'عربي RTL: مقفول — دوس عشان تشغله' }).catch(function () {});
}
function inject(tabId) {
  return api.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, files: ['config.js', 'engine.js'] });
}

function toggle(tab) {
  if (!/^(https?|file):/.test(tab.url || '')) return; // browser-internal pages can't be touched
  var site = siteOf(tab.url);
  // Ask the page what it's showing right now; no answer = our script isn't in this tab yet
  // (tab opened before install, or Firefox hasn't been given access to the site).
  api.tabs.sendMessage(tab.id, { type: 'arb-ping' }, { frameId: 0 })
    .then(function (state) { return typeof state === 'boolean' ? state : null; }, function () { return null; })
    .then(function (state) {
      var on = state === null ? true : !state; // first click on a page without us = switch on
      return api.storage.local.get('off').then(function (r) {
        var off = r.off || {};
        if (on) delete off[site]; else off[site] = true;
        return api.storage.local.set({ off: off });
      }).then(function () {
        paint(tab.id, on);
        if (state === null) return inject(tab.id).catch(function () { paint(tab.id, false); });
        // tabs that have the script follow the storage change by themselves (config.js)
      });
    });
}
api.action.onClicked.addListener(toggle);

// Each page's content script reports in, so every tab shows its own state.
api.runtime.onMessage.addListener(function (msg, sender) {
  if (msg && msg.type === 'arb-hello' && sender.tab && sender.frameId === 0) paint(sender.tab.id, msg.on);
});
