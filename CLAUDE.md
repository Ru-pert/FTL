# Sternendrift (Arbeitstitel)

Einzelspieler-Raumschiffspiel im Browser: Echtzeitkampf mit Pause, Energieverteilung,
später Sternenkarte, Homebase und Crew. Eigenes Spiel im Genre, kein Nachbau eines
bestehenden Titels: Name, Fraktionen, Schiffe, Grafik und Texte sind eigene.

## Zusammenarbeit

- Der Nutzer programmiert nicht. Er gibt Richtung und Inhalte vor und testet im Browser.
- Mit dem Nutzer auf Deutsch und ohne Code-Details sprechen, außer er fragt danach.
- Kleine Schritte, jeweils mit Tests und spielbarem Stand. Nach sichtbaren Schritten
  Screenshot zeigen und die Fortschrittsseite aktualisieren.
- Alle Spieltexte sind deutsch. Bezeichner im Code englisch, Kommentare deutsch.

## Technik

- TypeScript, Vite, Canvas 2D, Vitest. Keine Game-Engine.
- Hosting über GitHub Pages; jeder Push auf `main` testet, baut und veröffentlicht
  (`.github/workflows/deploy.yml`). `base: './'` in Vite, damit die Adresse egal ist.
- Nur PC mit Maus und Tastatur, keine Touch-Bedienung.

## Befehle

- `npm run dev` startet den Entwicklungsserver
- `npm test` führt die Tests der Spiellogik aus
- `npm run build` prüft Typen und baut nach `dist/`

## Aufbau

- `src/sim/`: Spiellogik ohne Grafik. Fester Takt (30 Schritte pro Sekunde), Zufall nur
  über `nextRandom(state)`, damit jeder Verlauf mit gleichem Startwert gleich abläuft.
  Der Spielzustand ist ein reines Datenobjekt (speicherbar als JSON).
- `src/data/`: Inhalte als Daten (Schiffe, Waffen). Neue Inhalte hier, nicht in der Logik.
- `src/render/`: Darstellung. Liest den Zustand nur, ändert ihn nie. `layout.ts` legt
  fest, wo Schiffe und Räume stehen, und wird auch für die Mauseingabe genutzt.
- `src/ui/`: Bedienoberfläche als HTML über dem Spielbild.
- `src/main.ts`: Spielschleife und Eingabe. Eingaben werden als Befehle (`Command`)
  an die Simulation gegeben, nie direkt in den Zustand geschrieben.

## Grafik

- Pixel-Art, interne Auflösung 960×540. Das Bild füllt das Fenster; gezeichnet wird in
  einem ganzzahligen Vielfachen der Auflösung, ohne Glättung.
- Schiffskachel 24×24 Pixel. Schiffe liegen in den Daten immer mit Bug nach rechts;
  das gegnerische Schiff wird gespiegelt gezeichnet.
- Aussehen der Schiffe steht als Daten in `src/data/shipArt.ts`: Rumpfteile als
  Vielecke (in Kacheln), Farben, Einrichtung der Räume, Triebwerke, Lichter.
  `src/render/sprites.ts` macht daraus die Pixelgrafik (Kontur, Schattierung, Platten).
- Jedes Schiff hat eine erkennbare Gestalt (Schrotthai = Hai, Rostwespe = Wespe,
  Eisenrochen = Rochen). Neue Schiffe ebenso entwerfen, nicht als Kasten um die Räume.
- Spielerschiff: drei wählbare Entwürfe (`PLAYER_DESIGNS` in `src/data/ships.ts`),
  Donnerkeil (Kanonenboot), Frostbrecher (Eisfrachter), Sonnenwind (Forschungsschiff).
  Intern heißt das Schiff weiter `eisvogel`; Name und Aussehen kommen aus dem Entwurf,
  der im Profil gespeichert ist. Wunsch des Nutzers: realistisch wirkende Raumschiffe,
  nicht wie Flugzeuge, keine Fantasy-Optik. Mittel dafür: gedeckte Farben, Goldfolie,
  Gitterträger, Kühlflächen, Warnstreifen, Kennzeichen, Gebrauchsspuren.
- Geschütze sind sichtbar und drehen sich zum Ziel (`buildTurretSprite`, Drehpunkte in
  `mounts` der Schiffsgrafik; ohne Angabe sitzen sie am Rand des Waffenraums).
- Die Heimatbasis ist eine große Ringstation; das Schiff liegt klein am Dock, damit die
  Station groß wirkt (Wunsch des Nutzers). Sie soll räumlich wirken, nicht flach: Sie wird
  als kleine 3D-Szene gezeichnet (`src/render/station3d.ts`: Torus, Drehkörper, Kugel,
  Zylinder, Kasten; Tiefenpuffer, Schattenwurf, Licht von links oben, Randlicht vom Planeten),
  danach auf Pixel-Art-Farbstufen gerundet. Nicht gebaute Module zeigt sie als Hologramm.
- Die Bedienoberfläche ist für 640×360 gebaut und wird per CSS um 1,5 vergrößert.
- Schrift: VT323. Text gehört in die HTML-Oberfläche, nicht ins Canvas.

## Musik

- Liegt in `public/music/` (Basis, Karte, Kampf, Sieg-Jingle), alle Stücke CC0 von
  opengameart.org; Quellen in `public/music/LIZENZEN.txt`. Neue Musik nur mit freier
  Lizenz (CC0 bevorzugt) und Eintrag in dieser Datei.
- Wunsch des Nutzers: richtige Musik mit Melodie, keine Klangteppiche oder Geräusche.
  Ich kann nicht hören; Kandidaten deshalb nach Messwerten (Tonwechsel, Tonart,
  Rhythmus) und Beschreibung auswählen und das dem Nutzer so sagen.
- Steuerung in `src/ui/music.ts`: startet nach der ersten Eingabe (Browser-Regel),
  blendet zwischen Basis und Kampf über, Taste M oder Knopf schaltet stumm.

## Spielregeln

- Systeme: Schilde (2 Energie je Schicht), Waffen (Energie über einzelne Waffen),
  Antrieb (5 % Ausweichen je Energie).
- Noch keine Crew: Beschädigte Systeme reparieren sich langsam selbst, freie
  Reaktorenergie beschleunigt das. Das Kachelraster ist für die spätere Crew ausgelegt.
- Durchlauf (`src/sim/run.ts`): Reise über die Sternenkarte eines Sektors
  (`src/sim/map.ts`, 8 Spalten, zufällig erzeugt, Endgegner ganz rechts). Knoten: Kampf,
  Ereignis, Händler, Endgegner. Jeder Sprung kostet 1 Treibstoff; ohne Treibstoff gibt
  es einen Notsprung, der Hülle kostet. Gegner werden nach rechts stärker.
  Hülle, Torpedos, Treibstoff und Kristalle bleiben erhalten. Nach jedem Sieg eine von
  drei Belohnungen, oft auch Treibstoff als Beute. Kristalle sind die Währung (auch beim
  Händler); bei einer Niederlage behält man die Hälfte.
- Textereignisse stehen als Daten in `src/data/events.ts` (Wahlmöglichkeiten mit Kosten,
  Folgen nach Gewicht ausgelost, auch Kämpfe).
- Homebase (`src/data/modules.ts`, `src/meta/profile.ts`): sechs Module mit Stufen,
  bezahlt mit Kristallen. Sie ändern die Startausrüstung (`Loadout`) des Spielerschiffs.
  Die Station (`src/render/station.ts`) zeigt jede Stufe sichtbar.
- Zwei Spielstände: Der Durchlauf lebt nur im Speicher (ein Neuladen bricht ihn ab),
  das Profil liegt in `localStorage` und lässt sich als Datei sichern und laden.
- Schwierigkeit (Simulation mit einfachem Testspieler über die Karte): Ohne Ausbau
  scheitert man am Endgegner, mit halbem Ausbau gewinnt man etwa 3 von 5, voll ausgebaut
  immer. Normale Gegner machen kaum Schaden, das ist noch zu leicht.

## Meilensteine

1. Kampf: ein Schiff gegen einen Gegner (fertig)
2. Kleiner Durchlauf (Kette von Kämpfen) mit Homebase (fertig)
3. Sternenkarte und Textereignisse (spielbar: ein Sektor, 12 Ereignisse, Händler)
4. Crew
5. Inhalte, Balancing, Sound, schönere Grafik

## Offene Wünsche und Ideen

- Powerups als einmalige Verbrauchsgegenstände für den nächsten Durchlauf (vom Nutzer
  gewünscht, noch nicht gebaut).
- Gegner pro Sektor stärker machen, sobald es Sektoren gibt.
- Name der Währung ("Kristalle") und Spieltitel sind Platzhalter.
