# TUG

Ein minimalistisches Physik-Puzzle für iOS und Android (Expo / React Native / TypeScript).

Ein Netzwerk aus farbigen Kugeln hängt an elastischen Verbindungen. Zieh eine Kugel, und das ganze Netz zieht mit. Bring **3 oder mehr gleichfarbige Kugeln** zusammen und **lass los** – dann verschwinden sie. Während des Ziehens zeigt eine Vorschau (pulsierende Ringe und eine kleine Zahl), wie gross die Gruppe gerade ist, damit du bewusst **4er- und 5er-Gruppen** bauen kannst. Nach jedem Zug erscheinen neue Kugeln. Bei **30 Kugeln** ist das Spiel vorbei.

---

## Voraussetzungen

- **Node.js 20 oder neuer** (getestet mit Node 22)
- **Expo Go** auf dem Smartphone, Version für **Expo SDK 58** (aktuelle Version aus App Store / Play Store)
- Oder: iOS-Simulator / Android-Emulator / Browser

## Installation & Start

```bash
cd TUG
npm install
npx expo start
```

Danach:
- **Smartphone:** QR-Code mit Expo Go (Android) bzw. der Kamera-App (iOS) scannen. Handy und Computer müssen im selben WLAN sein. Wenn nicht: `npx expo start --tunnel`.
- **Android-Emulator:** Taste `a`
- **iOS-Simulator (macOS):** Taste `i`
- **Browser:** Taste `w` (gut zum schnellen Ausprobieren, Steuerung mit der Maus)

Es wird **kein Development Build** benötigt. Alle verwendeten nativen Module sind in Expo Go enthalten.

## Skripte

| Befehl | Zweck |
|---|---|
| `npm start` | Expo Dev-Server |
| `npm test` | Automatisierte Tests (Jest, 62 Tests) |
| `npm run typecheck` | TypeScript-Prüfung (`tsc --noEmit`) |
| `npm run lint` | ESLint (eslint-config-expo) |
| `npm run simulate` | Balancing-Simulation: Bot spielt 100 Runden, vergleicht „vorher/nachher“ |
| `python3 scripts/generate-assets.py` | Erzeugt Sounds & Icons neu (braucht numpy + pillow) |

---

## Spielregeln

- **Greifen, ziehen, loslassen.** Die gegriffene Kugel folgt dem Finger exakt, verbundene Kugeln werden über Federn mitgezogen. Beim Loslassen übernimmt die Kugel die Wurfgeschwindigkeit, und das Netz schwingt aus.
- **Merge on Release:** Während des Ziehens löst nichts aus. Erst beim **Loslassen** werden alle Gruppen ab 3 gleichfarbigen, sich berührenden Kugeln (Kette reicht: A berührt B, B berührt C) ausgewertet und aufgelöst – auf Basis der Positionen im Moment des Loslassens. Kettenreaktionen danach und Matches ohne Spielerzug (z. B. nach einem Spawn) lösen weiterhin sofort aus. So kannst du eine Kugel zwischen zwei Paare ziehen und bewusst eine 5er-Gruppe bauen.
- **Punkte pro Gruppe:** 3 → 30 · 4 → 60 · 5 → 100 · 6 → 150 · 7 → 210 · 8 → 280 · 9 → 400 (+100 für jede weitere Kugel)
- **Combo:** Jede weitere Gruppe im selben Zug (gleichzeitig oder als Kettenreaktion, während das Netz noch schwingt) erhöht den Multiplikator: ×1, ×2, ×3, …
- **Zug-Ende:** Sobald das Netz zur Ruhe kommt, erscheinen 2 neue Kugeln. Diese werden mit 1 bis 2 Nachbarn verbunden.
- **Game Over:** 30 Kugeln, oder kein freier Platz mehr für neue Kugeln. Warnungen kommen bei 22 Kugeln (gelb) und 26 Kugeln (pink, pulsierender Rand).
- Kein Timer, keine Leben, keine Werbung, keine In-App-Käufe.

Beim ersten Start erscheint ein interaktives Tutorial mit 4 Schritten. Während des Tutorials erscheinen keine neuen Kugeln. Unter **Settings → Replay tutorial** lässt es sich erneut starten.

---

## Projektstruktur

```
TUG/
├── App.tsx                     Root: Provider, Screen-Wechsel mit Fade-Übergängen
├── index.ts                    Expo-Einstiegspunkt
├── app.json                    Expo-Konfiguration (Portrait, Dark, Icons)
├── assets/                     Icons + sounds/*.wav (selbst synthetisiert)
├── scripts/generate-assets.py  Erzeugt alle Sounds und Icons prozedural
├── simulation/balance.sim.ts   Bot-Simulation fürs Balancing
├── __tests__/                  Jest-Tests
└── src/
    ├── constants/
    │   ├── colors.ts           Farbpalette
    │   └── gameConfig.ts       ALLE Spielwerte zentral (Max-Kugeln, Physik, Spawn …)
    ├── game/                   Reine TypeScript-Logik, kein React → testbar
    │   ├── physics/
    │   │   ├── PhysicsEngine.ts   Fixed-Timestep-Integrator (120 Hz, Akkumulator)
    │   │   ├── Spring.ts          Federkräfte F = -k·(d − L) − c·v, Plastizität
    │   │   └── Collision.ts       weiche Abstossung, weiche + harte Spielfeldgrenze
    │   ├── mechanics/
    │   │   ├── MatchingSystem.ts  getMatchingGroups(nodes) – Union-Find über Kontaktgraph
    │   │   ├── ScoreSystem.ts     Punktetabelle
    │   │   ├── ComboSystem.ts     Combo-Kette pro Zug
    │   │   ├── SpawnSystem.ts     Farb-Bag, freie Position suchen, verbinden
    │   │   ├── GameOverSystem.ts  Warnstufen, Kapazität, Spawn-Anzahl
    │   │   └── NetworkFactory.ts  Startnetz (Poisson-Verteilung + MST + Extra-Links)
    │   ├── state/
    │   │   ├── World.ts           Netzwerk-Topologie (Knoten, Federn, Zusammenhang)
    │   │   └── GameController.ts  Orchestrierung: Input, Züge, Matching, Effekte
    │   ├── render/FrameLayout.ts  Layout des Frame-Puffers (JS → UI-Thread)
    │   └── types/game.types.ts
    ├── components/
    │   ├── game/   NetworkView, GameBoard, Node, Connection, ScoreDisplay,
    │   │           ComboDisplay, NodeCounter, ScorePopup, TutorialOverlay
    │   └── ui/     PrimaryButton, IconButton, Icons, PauseModal, GameOverModal
    ├── screens/    HomeScreen, GameScreen, SettingsScreen
    ├── hooks/      useGameLoop (RAF-Loop), useAppData (Statistiken/Settings)
    └── services/   StorageService (AsyncStorage), AudioService (expo-audio),
                    HapticsService (expo-haptics)
```

## Architektur & Performance

- **Physik auf dem JS-Thread, Rendering auf dem UI-Thread.** Der `GameController` simuliert in festen 1/120-s-Schritten (stabil auch bei schwankender Framerate, max. 12 Sub-Steps pro Frame). Pro Frame wird der komplette visuelle Zustand in **einen** flachen Zahlenpuffer geschrieben und über **ein einziges** Reanimated-Shared-Value übergeben. Die SVG-Kreise und -Linien lesen ihre Positionen per `useAnimatedProps` direkt auf dem UI-Thread.
- **Kein React-Render pro Frame.** React rendert nur, wenn sich die *Struktur* ändert (Kugel entsteht oder verschwindet). Wenn sich nichts bewegt, wird auch nichts übertragen.
- **Simulation stoppt** bei Pause, Game Over und sobald die App in den Hintergrund geht (Auto-Pause). Nach der Rückkehr wird der Zeit-Akkumulator zurückgesetzt, es gibt also keinen Physik-Sprung.
- **Matching und Abstossung sind getrennt.** Die Abstossung wirkt erst bei echter Überlappung (Abstand < r₁ + r₂). Als Kontakt fürs Matching zählt dagegen r₁ + r₂ + 0.5·r. Kugeln können sich also berühren, ohne zu überlappen.
- **Keine Doppelzählung:** Jede Kugel gehört höchstens zu einer Gruppe. Gruppen werden im selben Physik-Schritt erkannt, gewertet und entfernt.
- **Zusammenhang:** Wenn nach dem Entfernen einer Gruppe das Netz zerfällt, wird jeder abgetrennte Teil mit dem nächstgelegenen Knoten des Hauptnetzes verbunden. Der Ruck, der dabei entsteht, kann Kettenreaktionen auslösen.

## Design-Entscheidungen (bewusste Abweichungen / Ergänzungen)

- **Punkteformel:** Die vorgegebene Formel `n·(n−2)·10` widerspricht der Tabelle (4 → 80 statt 60). Umgesetzt ist die **Tabelle** (`5·n·(n−1)` für 3–8, danach 400 + 100 pro weiterer Kugel).
- **Federn sind auf Zug härter als auf Druck** (`compressionFactor: 0.3`), wie elastische Schnüre. Ohne diese Asymmetrie konnten direkt verbundene Kugeln derselben Farbe praktisch nie zusammengeschoben werden. In der Bot-Simulation stieg die durchschnittliche Überlebensdauer dadurch von 16 auf 53 Züge.
- **Leichte Plastizität:** Federn passen ihre Ruhelänge langsam an die aktuelle Länge an. So „merkt“ sich das Netz einen Zug teilweise, statt immer in dieselbe Form zurückzuschnappen.
- **Fairer Zufall:** Neue Farben kommen aus einem gemischten Beutel (jede Farbe 2× pro 8 Ziehungen). In den ersten ~20 Zügen wird zusätzlich mit abnehmender Wahrscheinlichkeit eine hilfreiche Farbe gewählt. Das Spiel garantiert ausserdem, dass immer mindestens eine Farbe 3-mal vorhanden ist.
- **Schwierigkeit steigt langsam:** Die Farbhilfe nimmt ab, und ab Zug 6 werden neue Kugeln zunehmend mit 2 statt 1 Nachbarn verbunden. Das Netz wird dadurch steifer.
- **Mindestbestand:** Fällt das Netz unter 4 Kugeln, wird beim Spawnen auf 4 aufgefüllt, damit immer Kombinationen möglich bleiben. Einstellbar über `minNodesFloor`.
- **Sanfter Druck (v1.1):** Ab Zug 24 kommen bei jedem 2. Zug 3 statt 2 Kugeln, ab Zug 48 immer 3 (`spawnRamp`). Die Farbhilfe läuft nur in den ersten 8 Zügen. Sonst unverändert: 30 Kugeln Maximum, Warnungen bei 22/26, 4 Farben.
- Ein Tap ohne Ziehen (< 12 dp) zählt nicht als Zug.

Alle Werte stehen in `src/constants/gameConfig.ts`.

## Lokale Speicherung

Gespeichert wird per AsyncStorage (Schlüssel `tug:data:v1`): Highscore, gespielte Runden, Kombinationen gesamt, beste Combo, grösste Gruppe, entfernte Kugeln, Züge, Gesamtpunkte, Sound- und Haptik-Einstellung sowie der Tutorial-Status. Geschrieben wird nur bei Rundenende, beim Abbruch einer Runde und bei Änderungen in den Einstellungen, nie pro Frame. Beschädigte Daten werden erkannt und durch Standardwerte ersetzt.

## Sound & Haptik

Alle 10 Sounds (grab, release, connect, match, match-big, match-great, grow, combo, gameover, click) sind **selbst synthetisiert** (`scripts/generate-assets.py`) und damit frei von Lizenzen Dritter. Haptik wird nur auf iOS und Android ausgelöst und schaltet sich auf Geräten ohne Unterstützung automatisch ab. Sound und Haptik lassen sich getrennt in den Settings ausschalten, Sound zusätzlich im Pause-Menü und auf dem Startscreen.

---

## Was wurde geprüft

| Prüfung | Ergebnis |
|---|---|
| `npm install` | ✔ |
| `npx tsc --noEmit` | ✔ 0 Fehler |
| `npx eslint .` | ✔ 0 Fehler, 0 Warnungen |
| `npm test` | ✔ 62/62 Tests (Matching, Score, Combo, Physik, Spawn, Game Over, Pause, Tutorial, Speicherung, **Merge on Release, Vorschau, Rückbau, Migration**) |
| `npm run simulate` | ✔ Zielwerte erfüllt (4+-Gruppen 29 %, Median 65 Züge, 0 % über 150). Zahlen in `BALANCING.md` |
| `npx expo export` (android / ios / web) | ✔ alle drei Bundles inkl. aller 10 Sounds erfolgreich gebaut |
| Browser-Playtest (Chrome, exportierter Web-Build) | ✔ Startscreen (4 Farben), PLAY, Tutorial inkl. neuem Schritt-3-Text, **Merge-on-Release-Vorschau** (3 Ringe + Grössen-Zahl, Screenshot), echter Merge löst auf → Score 30, Auto-Pause/Resume – **0 Konsolenfehler** |

**Wirklich getestet:** alles in der Tabelle oben wurde in dieser Umgebung tatsächlich ausgeführt. Der Browser-Playtest lief auf dem **exportierten Web-Build** (Desktop-Chrome, nicht 390×844). Die Live-Vorschau-Ringe und ein auflösender Merge wurden im Browser bestätigt.

**Nicht geprüft:**
- **Kein echtes Handy / kein Expo Go:** Ein Lauf auf iPhone oder Android war nicht möglich. **Haptik** (inkl. des neuen „grow“-Ticks) und die **Audiowiedergabe auf dem Gerät** sind deshalb nicht verifiziert – nur, dass alle Sounds erzeugt und gebündelt werden.
- Der automatisierte Browser-Test nutzt echte Maus-Drags (atomar). Eine 4er-/5er-Gruppe im Browser wurde **nicht** eigens erzwungen; grosse Gruppen sind über Unit-Tests und die Simulation (29 % 4+-Gruppen) abgedeckt. Das viewport-genaue Format 390×844 wurde nicht gesetzt.

## Fehlerbehebung

- **„Project is incompatible with this version of Expo Go“:** Expo Go aktualisieren. Das Projekt nutzt SDK 58.
- **Paketversionen prüfen/reparieren:** `npx expo install --fix`
- **Cache-Probleme:** `npx expo start -c`
