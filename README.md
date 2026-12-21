# Paramapadam (பரமபத சோபனபடம்) — Traditional 132-Square Game

Interactive browser game built directly on the classic **132-square Tamil Paramapada Sobanapadam** board!

- **Live Play:** https://amirthaganeshp.github.io/paramapadam-game/

## Game Rules
- **Players:** `2–4` players (customizable names & colored tokens).
- **2 Modes:** **Play Mode** (manual dice rolling) & **Autoplay Mode** (adjustable speed until everyone finishes).
- **Traditional Dayakattai Dice:** **2 dice**, each rolling **`0` (null), `1`, `2`, or `3`** (possible sums `0..6`).
- **Bonus Turn:** Rolling a total of **`6`, `5`, or `1`** lets the player **roll again**!
- **Final Stretch (`122 → 132`):** Once a player reaches square **`122` or beyond**, they **must roll a sum of `1`** to advance `+1` square at a time until reaching **`132` (பராசக்தி / Vaikuntam)**.
- **Full Finish Order:** Even after the 1st player reaches `132`, the game **continues until ALL players finish**, listing the final **1st, 2nd, 3rd & 4th Place** order!

*(Edit the `LADDERS` and `SNAKES` maps at the top of `docs/app.js` anytime to customize any square jump.)*
