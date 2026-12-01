# Review Web-Release Dezember 2026 (merge/vorbereitung)

Stand: 2026-12-01, Basis a30ad70 gegen origin/main. Geprüft wurden 17 Befunde von Codex und 7
von Claudes Reviewer (C1 bis C7). Jeder Codex-Befund wurde gegen den Code geprüft; alle 17 sind
bestätigt. Wo es ging, kam der Test zuerst und war rot.

## Codex-Befunde

| # | Befund | Urteil | Beleg | Fix |
|---|---|---|---|---|
| 1 | export.test.ts löscht EXPORT_CONTRACT rekursiv | BESTÄTIGT | `rmSync(dir)` vor jedem Build, ohne Prüfung des Ziels | 635a498 |
| 2 | web-client: Cookie ohne Herkunft | BESTÄTIGT | Jar speichert nur Name/Wert, anderes `--server` bekam das Cookie | 8031b39 |
| 3 | web-client: seed auf Konto mit Daten | BESTÄTIGT | `removeFood(s.foods[1].id)` löscht den zweiten vorhandenen Eintrag | 8031b39 |
| 4 | store.ts: reset() verwirft syncMeta | BESTÄTIGT | Test: Gerät mit 1 h nachgehender Uhr, Profil kam nach dem Löschen zurück | e51b645 |
| 5 | web-client: ok trotz offline/abgelaufener Sitzung | BESTÄTIGT | `ok: status !== 'error'` | 8031b39 |
| 6 | web-client: stdout vor process.exit nicht geleert | BESTÄTIGT | Pipes sind unter macOS asynchron | 8031b39 |
| 7 | web-client: Dateirechte | BESTÄTIGT | mkdir/writeFile ohne mode, 0644 bei umask 022 | 8031b39 |
| 8 | sw.js: Offline-Shell ohne ihr Bundle | BESTÄTIGT | Einstiegsdateien nur `catch(() => undefined)`; v3 -> v4 löscht beim activate den alten Cache | bc13691 |
| 9 | sw.js: cache.put-Fehler bricht Clip ab | BESTÄTIGT | `await cache.put` in respondWith, Quota-Fehler -> Netzwerkfehler | bc13691 |
| 10 | ExerciseAnimation: abgelehntes Autoplay | BESTÄTIGT | `play().catch(() => undefined)`, Zustand blieb playing | ec82af0 |
| 11 | ExerciseAnimation: reine Clip-Muster ohne Poster | BESTÄTIGT | 30 Muster ohne Lottie-Datei luden nach Clip-Fehler eine fehlende JSON | ec82af0, ea33a6f |
| 12 | playwright: Läufe nicht isoliert | BESTÄTIGT | gemeinsames `.e2e-data`, `mails.log`; dazu `dist` und `.raw` | 19a9d4e |
| 13 | global-teardown: Abschluss nicht erfasst | BESTÄTIGT | ein einziger Matrix-Befund reichte zum Überschreiben | 19a9d4e |
| 14 | ux-audit: Wartebedingung Postfach | BESTÄTIGT | `h1` und letzter Knopf existieren schon auf dem Formular | 19a9d4e |
| 15 | build.py: alte Frames | BESTÄTIGT | rendert 0..END-1, encode.sh liest alle Frames | 505f2ac (in batch.py) |
| 16 | batch.py: nur .mp4 geprüft | BESTÄTIGT | HEVC/Poster fehlten -> nichts zu rendern, trotzdem in clipVersions | 505f2ac |
| 17 | content.ts: index.json als Asset | BESTÄTIGT | `readdirSync('public/anim')` nahm den Katalog mit | f0df822 |

## Claude-Befunde

| # | Befund | Fix |
|---|---|---|
| C1 | Segment-Padding verliert gegen Größen-Padding | ab16f79 (compoundVariant, Test) |
| C2 | alte Frames im Clip | 505f2ac (wie Codex 15) |
| C3 | ein Encode-Fehler bricht batch.py ab | 505f2ac |
| C4 | Autoplay abgelehnt, UI sagt playing | ec82af0 (wie Codex 10) |
| C5 | Pause-Wahl wandert zum nächsten Clip | ec82af0 (Wahl je Clip, key) |
| C6 | `--local` schluckt das nächste Argument | 8031b39 |
| C7 | Datenschutz nennt den Anmelde-Entwurf nicht | d67be93 (de/en/vi, native Fassung unverändert) |

## Was sich geändert hat

- **Sync, „Alle Daten löschen“ (e51b645).** reset() behält syncMeta, wie importData. Der Tracker
  stempelt Löschungen damit `max(now, alter Stempel + 1)`, die HLC-Regel aus merge.ts/track und
  dem Vertrag (wire/README: „new stamp = max(now, previous stamp + 1)“). Kein Wiederherstellungsweg
  übernimmt syncMeta; daran ändert sich nichts.
- **Service Worker (bc13691).** precache lädt index.html und alle Einstiegsdateien, verwirft den
  SPA-Rückfall (HTML unter einer Asset-URL) und schreibt erst danach, die HTML zuletzt. Schlägt
  etwas fehl, scheitert die Installation und der alte Worker behält seinen Cache. Manifest, Icon
  und Seiten-Chunks bleiben bestes Bemühen (das Icon wird in einem anderen Arbeitsbaum geändert).
  Clips: Speichern und Aufräumen sind bestes Bemühen. Test: `src/domain/__tests__/sw.test.ts`
  (sw.js in einer vm-Sandbox).
- **Übungsanimation (ec82af0, ea33a6f).** NotAllowedError -> Abspielen; Wahl je
  Clip; Muster ohne Lottie-Datei zeigen das Poster, ohne Poster den Nicht-verfügbar-Zustand.
  Nachtrag: WebKit feuert nicht immer `error` an der fehlgeschlagenen `<source>` (im vollen
  E2E-Lauf etwa jedes sechste Mal); ein Video, das zweimal in Folge ohne Quelle
  (NETWORK_NO_SOURCE) und ohne Daten dasteht, gilt jetzt ebenfalls als fehlgeschlagen.
- **Vertragsexport (635a498).** Ziel muss fehlen, leer sein oder ein früherer Export sein
  (VERSION, SOURCE, README, kein .git); Text- und Binärteil werden vor dem Löschen gebaut.
- **Orakel-CLI (8031b39).** server.json bindet das Zustandsverzeichnis an seinen Server;
  Verzeichnis 0700, Dateien 0600; seed nur auf frischem Konto; ok/Exit 0 bei Abgleich nur mit
  status ok und gebundenem Konto; main() wartet auf stdout; `--local`/`--remote` sind Schalter.
- **anim3d (505f2ac).** Der Frame-Fix steht in batch.py, nicht in build.py/encode.sh: deren Bytes
  gehen in den Pipeline-Hash ein, jede Änderung dort macht alle Clips veraltet und lässt den
  nächsten Batch alles neu rendern.
- **Ratenlimits (4c3db32, 19a9d4e).** `LOGIN_IP_LIMIT`, `LOGIN_EMAIL_LIMIT`, `FORGOT_IP_LIMIT`,
  `RESEND_LIMIT`, `PASSWORD_LIMIT` heben die Kapazität an (Fenster unverändert), gesetzt nur im
  E2E-Webserver. Ohne Variable gelten die eingebauten Werte; ungültige Werte verhindern den Start.

- Vertrag 1.3.1 (2b6ca91): assets ohne `index`, Datenschutzsatz zum Anmeldeentwurf.
- Nachprüfung (Claude, a30ad70..2b6ca91): Auth-Limit-Overrides werden mit NODE_ENV=production abgelehnt,
  REGISTER_LIMIT_PER_HOUR wird wie die übrigen Limits geprüft (config.test.ts).

## Offen

- sw.js: Der Navigations-Handler ersetzt die gecachte Offline-Hülle auch dann, wenn ihr Bundle noch nicht im
  Cache liegt (bestand schon vorher, Nachprüfung Claude). Folge-Fix.
- playwright.config.ts: `outputDir` und `docs/ux-audit/shots` sind zwischen parallelen Läufen noch geteilt.
- scripts/web-client.ts: alte Zustandsordner ohne server.json werden still an den neuen Server gebunden.

- build.py direkt aufgerufen (ohne batch.py) kann weiter alte Frames hinterlassen. Den Fix in
  build.py mit der nächsten Pipeline-Änderung bündeln, die ohnehin alles neu rendert.
- Native Apps: „Alle Daten löschen“ muss dort ebenfalls die Stempel behalten (Vertragsregel ist
  schon beschrieben, ein eigener Golden-Fall fehlt).
- Retries in CI hängen Rohbefunde des fehlgeschlagenen Versuchs mit an (zählt doppelt, ersetzt
  aber nichts Unvollständiges).

## Prüfläufe

- `pnpm verify`: grün (tsc, oxlint, 253 Tests).
- `pnpm --dir server test`: 46 bestanden.
- `pnpm build`: grün.
- `pnpm e2e` voll und parallel auf 8797/4183: 125 bestanden, 1 übersprungen (Autoplay-Test nur
  WebKit). Im ersten vollen Lauf scheiterten der neue Poster-Test auf WebKit (behoben mit
  ea33a6f) und einmal „friends: invite link …“ auf webkit-iphone (Code-Feld nach `goto` leer,
  isoliert 8 von 8 grün; nicht angefasst, beobachten).
- `docs/ux-audit/findings.json` nach den Läufen zurückgesetzt (nur Zeitstempel und Reihenfolge).
