// Runs before engine.js in the same isolated world: per-site on/off, stored in extension storage.
(function () {
  if (window.__arbBidiConfig) return; // already injected
  var api = globalThis.browser || globalThis.chrome;
  var site = location.hostname || location.protocol;
  window.__arbBidiConfig = { web: true, enabled: false }; // wait for storage, then switch on (default: on)
  function set(off) {
    var on = !(off && off[site]);
    if (window.__arbBidi) window.__arbBidi.apply(on); else window.__arbBidiConfig.enabled = on;
    if (window === window.top) api.runtime.sendMessage({ type: 'arb-hello', on: on }).catch(function () {});
  }
  api.storage.local.get('off').then(function (r) { set(r.off); });
  // Toggled from the toolbar (in this tab or another tab of the same site): follow it.
  api.storage.onChanged.addListener(function (ch) { if (ch.off) set(ch.off.newValue); });
  api.runtime.onMessage.addListener(function (msg, _s, reply) {
    if (msg && msg.type === 'arb-ping' && window === window.top) reply(!!(window.__arbBidi && window.__arbBidi.isOn()));
  });
})();
