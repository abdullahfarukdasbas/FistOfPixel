# FIST OF PIXEL

[![CI](https://github.com/abdullahfarukdasbas/FistOfPixel/actions/workflows/ci.yml/badge.svg)](https://github.com/abdullahfarukdasbas/FistOfPixel/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A pixel-art side-scrolling beat 'em up that runs in your browser. Vanilla JavaScript + `<canvas>`: no framework, no dependencies, no assets to download. Every sprite, tile and sound is generated in code.

**[▶ Play it in your browser](https://abdullahfarukdasbas.github.io/FistOfPixel/)**

![Fighting every enemy type at once](docs/img/02-fight.png)

| | | |
|---|---|---|
| ![Main menu](docs/img/01-menu.png) | ![Boss fight: Cyber Emperor](docs/img/03-boss.png) | ![Character select](docs/img/04-select.png) |

> The game is fully playable in **English** and **Turkish**. Switch in **SETTINGS → LANGUAGE**, or add `?lang=en` / `?lang=tr` to the URL. See [Türkçe](#türkçe) below.

## Features

- **16-level story in two acts**, from a village raid to the Omega Reactor, plus two secret bonus levels.
- **Nightmare mode**: finish the story to unlock a replay of every level with tougher rules (switch views with N / LB in Level Select).
- **3 playable characters** (Rook, Kira, Titan) with their own skill trees, ultimate attacks and costumes.
- **Bosses**: three-phase Cyber Emperor, Shadow Assassin, mini-bosses, and the three-phase final boss Omega Core.
- **Combat**: punch combos, launchers, dive kicks, air dashes, thrown weapons (knife, shuriken, pistol, plasma cannon), rage meter ultimates.
- **Power-ups** dropped by crates and enemies: Rage, Iron Skin, Wind, Magnet.
- **Modes**: story, endless **Survival**, **Boss Rush**, four difficulty levels, per-level challenges, and a local **2-player Versus** mode: one player on keyboard, the other on a gamepad, best of three rounds.
- **Level mechanics**: conveyor belts, wind, lasers, quicksand, rising lava, low gravity, collapsing temples, chases, switches and gates, hidden crystals, shops.
- **25 achievements**, with in-game pop-ups and a list in the main menu.
- **Plays on phones**: on a touch screen a virtual stick and buttons appear automatically (turn the phone sideways, FULL for full screen).
- Gamepad support, CRT scanline filter (F4), save system, procedural chiptune music.

## Play

Online: open the link above.

Locally (needs [Node.js](https://nodejs.org) 20+, nothing to install):

```bash
npm start        # http://localhost:8123
```

Or just double-click `index.html`; it falls back to the single-file `js/bundle.js`. Any static file server works too (`python -m http.server 8123`).

The main menu is grouped: **PLAY** (new game, level select), **MODES** (Survival, Boss Rush, Versus) and **SETTINGS** (difficulty, sound, language, controls). Esc goes back.

## Controls

| Action | Keyboard | Gamepad |
|---|---|---|
| Move | A / D or arrows | Left stick / D-pad |
| Jump (press again: double jump) | Space (alt: Z) | A |
| Punch combo | J (alt: X) | X |
| Throw weapon / switch weapon | K (alt: C) / L (alt: V) | B / Y |
| Dash / charge punch | Shift | LB |
| Ultimate (full rage bar) | E / I | RB |
| Shop / door | W / Up | Up |
| Pause | Esc / P | Start |
| Sound, CRT filter | M, F4 | |

The in-game **CONTROLS** screen (SETTINGS → CONTROLS) lists every move.

**Versus mode (2 players, one computer):** player 1 uses the keyboard (same keys as above), player 2 uses a gamepad (same buttons as above). Plug in the gamepad, press a button, pick characters, first to win 2 rounds wins.

## Development

```bash
npm run build    # js/ modules -> js/bundle.js (needed for file:// play; commit it)
npm run check    # static check: syntax, import paths, stray console.log
npm test         # all QA suites (headless, Node, fake DOM / WebAudio)
npm run qa:solve # solvability bot: plays every arena of every level, reports softlocks (~10 min)
npm run qa:fuzz  # seeded random-input stress test (~4 min)
```

- The game is plain ES modules under `js/`; `index.html` loads them directly over HTTP and uses `js/bundle.js` on `file://`. After changing anything in `js/`, run `npm run build`.
- `tools/qa/` holds a Node test harness and 35 test suites, plus two slower tools: `fuzz.mjs`, a seeded random-input stress test that flags crashes, NaNs and entities inside walls, and `solvability.mjs`, a bot that fights through every arena of all 18 levels and reports softlocks (an enemy stuck outside the arena, unreachable, or never spawning). It was validated by re-introducing a real bug: the bot catches it.
- Translations live in `js/i18n/`; `node tools/i18n_missing.mjs` lists any text without an English version.
- URL options: `?level=<id>` jumps straight into a level (ids in `js/world/LevelList.js`), `?lang=en|tr` picks the language, `?debug` enables the F3 debug overlay.
- **Development note:** Built and iterated using AI-assisted development workflows, verified by automated static checks, 35 QA suites, a solvability bot, and fuzz testing.

## License

[MIT](LICENSE)

---

## Türkçe

**FIST OF PIXEL**, tarayıcıda çalışan piksel sanatı bir yan kaydırmalı dövüş oyunu. Saf JavaScript + canvas; kütüphane yok, indirilecek görsel/ses dosyası yok. Tüm sprite, zemin ve sesler kodla üretiliyor.

**[▶ Tarayıcıda oyna](https://abdullahfarukdasbas.github.io/FistOfPixel/)**

Oyun **Türkçe** ve **İngilizce** oynanabilir: AYARLAR → DIL.

- **16 bölümlük 2 kısımlı hikâye** ve 2 gizli bonus bölüm.
- **Kâbus modu:** hikâyeyi bitirince açılır, tüm bölümler daha zor kurallarla (Bölüm Seç ekranında N / LB ile geçiş).
- **3 karakter** (Rook, Kira, Titan): yetenek ağacı, ULTI ve kostümler.
- **Bosslar:** 3 fazlı Siber İmparator, Gölge Suikastçı, mini bosslar, 3 fazlı final boss Omega Çekirdek.
- **Modlar:** hikâye, sonsuz **Hayatta Kalma**, **Boss Rush**, 4 zorluk, bölüm meydan okumaları.
- **KAPISMA (2 kişi):** aynı bilgisayarda biri klavye, biri kolla birbirine karşı dövüşür; ilk 2 raundu alan kazanır.
- **Güçlendirmeler:** sandık ve düşmanlardan düşen geçici güçler (Öfke, Demir Deri, Rüzgar, Mıknatıs).
- **Telefonda oynanır:** dokunmatik ekranda sanal çubuk ve tuşlar kendiliğinden çıkar (yan çevir, TAM ile tam ekran).
- **25 başarım:** oyun içinde açılınca bildirim, ana menüde ayrı liste ekranı.

Ana menü gruplu: **OYNA** (yeni oyun, bölüm seç), **MODLAR** (Hayatta Kalma, Boss Rush, Kapışma), **AYARLAR** (zorluk, ses, dil, kontroller). ESC geri döner.

Yerelde çalıştırma: `npm start` (Node.js gerekir) ya da `index.html`'e çift tıkla. Kodda `js/` altını değiştirince `npm run build` ile `bundle.js`'i yenile.

*Not: Bu proje yapay zekâ destekli geliştirme süreciyle geliştirilmiş ve otomatik testler, çözülebilirlik botu ile stres testleriyle doğrulanmıştır.*
