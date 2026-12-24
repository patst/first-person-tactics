First-person tactics - release build
====================================

Start the game
--------------
Requirement: Node.js 20 or newer (https://nodejs.org).

  Linux / macOS:  ./start.sh
  Windows:        double-click start.bat
  Any system:     node serve.mjs game --port 8080 --open

Then open http://localhost:8080/ (the start scripts open it for you).

Without Node.js, any static web server works, e.g. with Python 3:

  cd game && python3 -m http.server 8080

Opening game/index.html directly from the file system does NOT work:
browsers block JavaScript modules on file:// URLs.

Play on your phone
------------------
Start the server on your computer, then open http://<your-computer-ip>:8080/
on a phone in the same Wi-Fi network.

Controls
--------
  Desktop: click to look with the mouse, W A S D to move, Shift to run,
           C to crouch, E or Enter to end your turn in combat,
           click an enemy to target it and click again to fire,
           1-5 choose Snap / Head / Torso / Arms / Legs, R reload,
           B bandage, Esc to free the mouse.
  Phone:   left thumb on the move stick, drag the right half to look,
           tap an enemy, pick a shot next to it, then Fire; buttons for
           Reload, Bandage, Crouch and End turn.

Exploring runs in real time. In combat you take turns: in your turn the world
waits and you have two actions (dots show the cost), then each enemy acts once.
