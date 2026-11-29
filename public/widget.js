/*
 * Svar chat widget. Add to any website:
 *   <script src="https://YOUR-SVAR-DOMAIN/widget.js" data-business="your-slug" async></script>
 * Optional: data-label="Chat with us"
 */
(function () {
  var script = document.currentScript;
  if (!script) return;
  var slug = script.getAttribute("data-business");
  if (!slug) return;
  var origin = new URL(script.src).origin;
  var label = script.getAttribute("data-label") || "Chat with us";

  var style = document.createElement("style");
  style.textContent =
    ".svar-launch{position:fixed;right:max(20px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));z-index:2147483000;display:flex;align-items:center;gap:10px;padding:0 20px;height:52px;border:1px solid rgba(255,255,255,.18);border-radius:75px;background:#000;color:#fff;font:600 15px/1 system-ui,-apple-system,sans-serif;cursor:pointer;box-shadow:0 8px 30px rgba(0,0,0,.25)}" +
    ".svar-launch:focus-visible{outline:2px solid #ffac2e;outline-offset:3px}" +
    ".svar-dot{width:14px;height:14px;border-radius:50%;background:linear-gradient(90deg,#a0e0ab,#ffac2e 50%,#a52d25)}" +
    ".svar-frame{position:fixed;right:max(20px,env(safe-area-inset-right));bottom:calc(max(20px,env(safe-area-inset-bottom)) + 64px);z-index:2147483000;width:min(400px,calc(100vw - 32px));height:min(620px,calc(100vh - 120px));border:0;border-radius:18px;box-shadow:0 20px 60px rgba(0,0,0,.35);background:#000;display:none}" +
    ".svar-frame.open{display:block}" +
    "@media (max-width:480px){.svar-frame{right:8px;left:8px;width:auto;bottom:80px;height:calc(100vh - 100px)}}";
  document.head.appendChild(style);

  var frame = document.createElement("iframe");
  frame.className = "svar-frame";
  frame.title = "Chat";
  frame.setAttribute("loading", "lazy");

  var button = document.createElement("button");
  button.className = "svar-launch";
  button.type = "button";
  button.setAttribute("aria-expanded", "false");
  button.innerHTML = '<span class="svar-dot" aria-hidden="true"></span><span></span>';
  button.lastChild.textContent = label;

  button.addEventListener("click", function () {
    var open = !frame.classList.contains("open");
    if (open && !frame.src) frame.src = origin + "/chat/" + encodeURIComponent(slug) + "?embed=1";
    frame.classList.toggle("open", open);
    button.setAttribute("aria-expanded", String(open));
    button.lastChild.textContent = open ? "Close chat" : label;
  });

  function mount() {
    document.body.appendChild(frame);
    document.body.appendChild(button);
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount);
})();
