# WebCode alpha.3 terminal experiment

> Archived experiment. The current userscript has no embedded terminal or npm dependencies. Use the [current installation guide](README.md).

Apply over alpha.2. Run `npm install --ignore-scripts` then `python3 build_webcode.py` and `node --check webcode.user.js`. Replace the existing userscript, do not enable two copies. npm packages are pinned; retain their license notices when distributing the generated bundle. No runtime CDN.

In a separate local terminal run `python3 terminal_service.py --project "$PWD"`. Keep the existing bridge running independently. Open WebCode, click Terminal, enter the separate terminal token and click Connect. Never paste the token into chat. End shell closes the shell; hiding the panel does not. Stop the service with Ctrl+C. Refresh loses the browser session; the server closes an unpolled shell after about 60 seconds. Detached processes may survive. No reconnect yet.

This is full OS-account shell access, not a sandbox. Only enable locally when needed. The service uses authenticated loopback HTTP polling through GM_xmlhttpRequest instead of WebSocket to avoid HTTPS mixed-content and extension transport issues. The token is held in userscript memory only. No AI command route or automatic output submission is provided. Do not use with untrusted browser extensions or userscripts. Browser integration and npm bundle have not been tested in this environment. Bottom docking is best effort; narrow screens or host changes can cause overlay. IME/paste, Ctrl+C and resize need real browser testing.
