(function () {
  'use strict';
  if (typeof window.GM_addStyle === 'function') return;

  var pending = [];
  function target() {
    return document.head || document.documentElement;
  }
  function appendNow(css) {
    var t = target();
    if (!t) return false;
    var style = document.createElement('style');
    style.textContent = css;
    t.appendChild(style);
    return true;
  }
  function flush() {
    for (var i = 0; i < pending.length; i++) {
      if (!appendNow(pending[i])) return false;
    }
    pending = [];
    return true;
  }

  window.GM_addStyle = function gmAddStyle(css) {
    if (!appendNow(css)) pending.push(css);
  };

  if (!document.documentElement && typeof MutationObserver !== 'undefined') {
    var mo = new MutationObserver(function () {
      if (document.documentElement && flush()) mo.disconnect();
    });
    mo.observe(document, { childList: true });
  }
})();
