// Textereignisse als Daten. Jede Wahl hat eine oder mehrere mögliche Folgen; welche eintritt,
// entscheidet der Zufall nach Gewicht. Neue Ereignisse einfach hier anfügen.

export interface Effects {
  hull?: number;
  crystals?: number;
  fuel?: number;
  torpedoes?: number;
}

export interface Outcome {
  /** Wahrscheinlichkeitsgewicht (Standard 1). */
  weight?: number;
  text: string;
  effects?: Effects;
  /** Danach kommt es zum Kampf: Gegner-ID oder 'nearby' für einen Gegner passend zur Gegend. */
  fight?: string;
}

export interface Choice {
  label: string;
  /** Kosten, die sofort fällig werden (positiv angegeben). Ohne genug davon ist die Wahl gesperrt. */
  cost?: Effects;
  outcomes: Outcome[];
}

export interface EventDef {
  id: string;
  title: string;
  text: string;
  choices: Choice[];
}

export const EVENTS: EventDef[] = [
  {
    id: 'notruf',
    title: 'Notruf im Nebel',
    text: 'Ein schwaches Notsignal: Ein Erzfrachter meldet Antriebsschaden und treibt auf eine Sonne zu.',
    choices: [
      {
        label: 'Andocken und helfen',
        outcomes: [
          { weight: 3, text: 'Die Besatzung ist gerettet. Zum Dank überlassen sie dir einen Teil ihrer Ladung.', effects: { crystals: 14 } },
          { weight: 2, text: 'Der „Frachter“ ist ein Köder. Schrottsammler fallen aus dem Nebel über dich her!', fight: 'nearby' },
        ],
      },
      { label: 'Weiterfliegen', outcomes: [{ text: 'Das Signal wird schwächer und verstummt.' }] },
    ],
  },
  {
    id: 'wrack',
    title: 'Treibendes Wrack',
    text: 'Die ausgebrannte Hülle eines Kanonenboots dreht sich langsam um die eigene Achse. Die Munitionskammer scheint intakt.',
    choices: [
      {
        label: 'Ausschlachten',
        outcomes: [
          { weight: 2, text: 'Im Magazin liegen noch zwei unbeschädigte Torpedos.', effects: { torpedoes: 2 } },
          { weight: 2, text: 'Du birgst verwertbare Kristallzellen aus dem Reaktor.', effects: { crystals: 9 } },
          { weight: 1, text: 'Eine Restladung zündet beim Abtrennen und reißt ein Loch in deine Hülle.', effects: { hull: -4 } },
        ],
      },
      { label: 'In Ruhe lassen', outcomes: [{ text: 'Manche Wracks sollte man nicht anrühren.' }] },
    ],
  },
  {
    id: 'tankhaendler',
    title: 'Fliegender Tankwart',
    text: 'Ein klappriger Tanker funkt dich an: „Treibstoff, frisch gereinigt! Drei Einheiten für acht Kristalle.“',
    choices: [
      {
        label: 'Kaufen (8 Kristalle)',
        cost: { crystals: 8 },
        outcomes: [{ text: 'Der Treibstoff riecht seltsam, aber er brennt.', effects: { fuel: 3 } }],
      },
      { label: 'Ablehnen', outcomes: [{ text: '„Euer Verlust!“ Der Tanker dreht ab.' }] },
    ],
  },
  {
    id: 'eisfeld',
    title: 'Eisfeld',
    text: 'Ein Feld aus Eisbrocken liegt auf deinem Kurs. Eis lässt sich zu Treibstoff aufbereiten, doch die Brocken treiben schnell.',
    choices: [
      {
        label: 'Eis abbauen',
        outcomes: [
          { weight: 3, text: 'Die Tanks füllen sich mit aufbereitetem Wasserstoff.', effects: { fuel: 2 } },
          { weight: 1, text: 'Ein Brocken schrammt über die Hülle, bevor du genug Eis geladen hast.', effects: { hull: -3, fuel: 1 } },
        ],
      },
      {
        label: 'Außen herum fliegen',
        cost: { fuel: 1 },
        outcomes: [{ text: 'Der Umweg kostet Treibstoff, aber die Hülle bleibt heil.' }],
      },
    ],
  },
  {
    id: 'maut',
    title: 'Wegzoll',
    text: 'Drei Schrottsammler versperren den Sprungpunkt. „Zehn Kristalle, und ihr dürft weiter.“',
    choices: [
      {
        label: 'Zahlen (10 Kristalle)',
        cost: { crystals: 10 },
        outcomes: [{ text: 'Sie machen den Weg frei und johlen dir hinterher.' }],
      },
      { label: 'Kämpfen', outcomes: [{ text: 'Du fährst die Waffen hoch.', fight: 'nearby' }] },
      {
        label: 'Bluffen: „Die Grenzwacht ist direkt hinter mir.“',
        outcomes: [
          { weight: 1, text: 'Nach kurzem Funkverkehr ziehen sie sich zurück.' },
          { weight: 1, text: '„Netter Versuch.“ Sie eröffnen das Feuer.', fight: 'nearby' },
        ],
      },
    ],
  },
  {
    id: 'sonde',
    title: 'Alte Messsonde',
    text: 'Eine Sonde aus der Zeit der ersten Siedler sendet noch immer Daten. Ihre Speicher könnten wertvoll sein.',
    choices: [
      {
        label: 'Daten auslesen',
        outcomes: [
          { weight: 3, text: 'Kartendaten und alte Schürfrechte. Ein Händler wird dafür zahlen.', effects: { crystals: 10 } },
          { weight: 1, text: 'Ein Virus legt kurz die Bordsysteme lahm. Ein Kurzschluss beschädigt die Hülle.', effects: { hull: -2 } },
        ],
      },
      {
        label: 'Sonde an Bord holen',
        outcomes: [{ text: 'Ihre Triebwerkszellen passen in deine Torpedos.', effects: { torpedoes: 1, crystals: 4 } }],
      },
    ],
  },
  {
    id: 'sonnensturm',
    title: 'Sonnensturm',
    text: 'Ein Strahlungssturm rollt auf dich zu. Die Instrumente schlagen aus.',
    choices: [
      {
        label: 'Durchfliegen',
        outcomes: [
          { weight: 1, text: 'Der Sturm streift dich nur.' },
          { weight: 1, text: 'Die Strahlung brennt Löcher in die äußeren Platten.', effects: { hull: -6 } },
        ],
      },
      { label: 'Schilde verstärken', outcomes: [{ text: 'Die Schilde halten das meiste ab.', effects: { hull: -2 } }] },
      {
        label: 'Ausweichen',
        cost: { fuel: 1 },
        outcomes: [{ text: 'Du wartest den Sturm hinter einem Mond ab.' }],
      },
    ],
  },
  {
    id: 'station',
    title: 'Verlassene Station',
    text: 'Eine kleine Handelsstation, Lichter aus, Andockklammern offen. Niemand antwortet.',
    choices: [
      {
        label: 'Andocken',
        outcomes: [
          { weight: 2, text: 'Im Lager findest du Ersatzplatten für die Hülle.', effects: { hull: 6 } },
          { weight: 2, text: 'Der Tresor ist offen. Jemand hatte es eilig.', effects: { crystals: 15 } },
          { weight: 1, text: 'Die Wachdrohnen der Station halten dich für einen Plünderer.', fight: 'rostwespe' },
        ],
      },
      { label: 'Weiterfliegen', outcomes: [{ text: 'Ein ungutes Gefühl bleibt.' }] },
    ],
  },
  {
    id: 'fluechtlinge',
    title: 'Flüchtlinge',
    text: 'Ein überladener Transporter bittet um zwei Einheiten Treibstoff, um die nächste Kolonie zu erreichen.',
    choices: [
      {
        label: 'Treibstoff abgeben',
        cost: { fuel: 2 },
        outcomes: [
          { weight: 1, text: 'Ihre Technikerin flickt zum Dank deine Hülle.', effects: { hull: 8 } },
          { weight: 1, text: 'Sie geben dir alles, was sie entbehren können.', effects: { crystals: 12 } },
        ],
      },
      { label: 'Ablehnen', outcomes: [{ text: 'Der Transporter treibt schweigend zurück.' }] },
    ],
  },
  {
    id: 'kristallader',
    title: 'Kristallader',
    text: 'Ein Asteroid glitzert im Scheinwerferlicht: eine offene Kristallader.',
    choices: [
      {
        label: 'Abbauen',
        outcomes: [
          { weight: 3, text: 'Reiche Ausbeute.', effects: { crystals: 12 } },
          { weight: 1, text: 'Der Asteroid bricht auseinander. Trümmer treffen das Schiff.', effects: { hull: -3, crystals: 5 } },
        ],
      },
      { label: 'Weiterfliegen', outcomes: [{ text: 'Zeit ist auch etwas wert.' }] },
    ],
  },
  {
    id: 'schmuggler',
    title: 'Schmuggler',
    text: 'Ein schnelles Schiff bietet dir vier Torpedos an, Herkunft unbekannt, für zehn Kristalle.',
    choices: [
      {
        label: 'Kaufen (10 Kristalle)',
        cost: { crystals: 10 },
        outcomes: [{ text: 'Die Ware ist erstaunlich gut gepflegt.', effects: { torpedoes: 4 } }],
      },
      {
        label: 'Der Grenzwacht melden',
        outcomes: [
          { weight: 1, text: 'Die Grenzwacht zahlt eine Belohnung für den Hinweis.', effects: { crystals: 8 } },
          { weight: 1, text: 'Der Schmuggler hört mit und greift an.', fight: 'giftwespe' },
        ],
      },
      { label: 'Ablehnen', outcomes: [{ text: 'Der Schmuggler verschwindet so schnell, wie er kam.' }] },
    ],
  },
  {
    id: 'stille',
    title: 'Stille Zone',
    text: 'Kein Funk, keine Schiffe, nur Sterne. Die Besatzung atmet durch.',
    choices: [
      { label: 'Reparaturen erledigen', outcomes: [{ text: 'Ein paar Platten sitzen wieder fest.', effects: { hull: 4 } }] },
      { label: 'Gleich weiter', outcomes: [{ text: 'Du nutzt die Ruhe für einen schnellen Sprung.' }] },
    ],
  },
];
