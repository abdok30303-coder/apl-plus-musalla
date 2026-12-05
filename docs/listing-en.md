# HDMI cover layer

The launcher stays on screen and shows an HDMI input inside its own window, with a coloured pane at a strength you choose over the picture. Instead of the TV switching over to the input, the picture stays underneath the pane and the launcher stays in front.

## What it does

- Shows anything on HDMI (receiver, set-top box, laptop) inside the launcher window instead of handing the TV over to it.
- It lives in Settings › HDMI Cover › "Cover the HDMI Picture".
- Off by default.
- The pane has a **strength from 0% to 90% in 10% steps** (how much of the picture it hides) and **three colours**: black, navy and dark gray. It covers the whole picture.
- The first time you turn it on, you choose a **four-digit code**, not a fixed code in the app.
- The code itself is not stored: a salted hash of it is, made with PBKDF2-HMAC-SHA256 at **20000 rounds** (a webview without Web Crypto falls back to a 600-round SHA-256 chain). The code is checked on the TV only, and nothing leaves the screen.
- The code is asked for in three places: when you close the cover, when you press **Back**, and when you turn the cover off or change its strength or colour.
- **Five wrong tries** are allowed, then a **30-second wait** that doubles with each further wrong try up to **15 minutes**. The wait is stored with the hash, so closing the app does not clear it.
- Forgot the code: **uninstall the app**. That clears its storage, so the code and the cover settings go with it and the launcher comes back with the cover off. **A normal update keeps the code and the settings.**
- No root at all: public web APIs only (tizen.tvwindow and tizen.systeminfo). Nothing in this path calls root, APLSourceHandoff.dll or tvExec, and a test in the project fails if anything ever does.

## What it blocks

- The launcher's own Sources screen, and every route to it: the Sources tile, the Control Center button and the Settings row.
- The Smart Hub tile inside the launcher.
- Any in-launcher route to the input.

All of this happens inside the launcher: it refuses to open those screens and says the cover is on, instead of opening them.

## What it does not block, honestly

- **The remote's Source and Home keys** go to Samsung's own screen, not to the launcher, and no app can stop them. The cover closes the launcher's own routes only.
- **Picture quality drops, and here is why**: the picture is drawn inside the launcher window instead of the TV's native video path, so some sharpness or colour can be lost, and **HDR probably does not work** that way.
- The picture is scaled to the app window (**1920×1080**) inside the app, so it is not a direct pass-through.
- **The remote controls the launcher, not the device on the input**, so you cannot change the receiver's channels from it.
- There is no content-aware blur: the app has no access to HDMI pixels, so the pane covers the whole picture with colour instead of hiding chosen parts of it.

## If the TV refuses

- If the TV refuses to draw the window, the cover steps back and the input opens the usual way, with the reason on screen.
- "No signal" and "a blocked picture" are not failures: the cover stays up.
- Every step is written down in Settings › About This Screen › HDMI Handoff Status, so a problem shows its cause.

These are expectations from how it works, not measurements: trying it on your own TV is what settles how it looks.
