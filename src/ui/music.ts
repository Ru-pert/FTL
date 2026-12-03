// Hintergrundmusik: ein Stück je Bildschirm, weich überblendet. Browser erlauben Ton erst
// nach der ersten Eingabe, deshalb startet die Musik beim ersten Klick oder Tastendruck.
const TRACKS = {
  basis: 'music/basis.mp3',
  karte: 'music/karte.mp3',
  kampf: 'music/kampf.mp3',
} as const;
export type TrackId = keyof typeof TRACKS;

const KEY = 'sternendrift-musik';
const VOLUME = 0.55;
const FADE_SECONDS = 1.5;

class Music {
  private players = new Map<TrackId, HTMLAudioElement>();
  private wanted: TrackId | null = null;
  private unlocked = false;
  /** Lautstärke-Anteil je Stück, wird jedes Bild Richtung Ziel bewegt. */
  private level = new Map<TrackId, number>();
  muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(KEY) === 'aus';
    } catch {
      // Speicher gesperrt: Musik bleibt an
    }
    const unlock = () => {
      this.unlocked = true;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  private player(id: TrackId): HTMLAudioElement {
    let audio = this.players.get(id);
    if (!audio) {
      audio = new Audio(TRACKS[id]);
      audio.loop = true;
      audio.volume = 0;
      this.players.set(id, audio);
      this.level.set(id, 0);
    }
    return audio;
  }

  /** Welches Stück gerade laufen soll; darf jedes Bild aufgerufen werden. */
  want(id: TrackId): void {
    this.wanted = id;
  }

  toggle(): void {
    this.muted = !this.muted;
    try {
      localStorage.setItem(KEY, this.muted ? 'aus' : 'an');
    } catch {
      // nicht speicherbar: gilt nur für diese Sitzung
    }
  }

  /** Kurzer Einspieler, z. B. nach einem Sieg; die laufende Musik wird kurz leiser. */
  sting(file: string): void {
    if (!this.unlocked || this.muted) return;
    const audio = new Audio(file);
    audio.volume = VOLUME;
    void audio.play().catch(() => undefined);
    this.duckUntil = performance.now() + 5000;
  }
  private duckUntil = 0;

  update(dt: number): void {
    if (!this.unlocked || !this.wanted) return;
    const target = this.muted ? 0 : performance.now() < this.duckUntil ? VOLUME * 0.3 : VOLUME;
    for (const id of Object.keys(TRACKS) as TrackId[]) {
      if (id !== this.wanted && !this.players.has(id)) continue;
      const audio = this.player(id);
      const goal = id === this.wanted ? target : 0;
      let level = this.level.get(id) ?? 0;
      const step = (dt / FADE_SECONDS) * VOLUME;
      level = goal > level ? Math.min(goal, level + step) : Math.max(goal, level - step);
      this.level.set(id, level);
      audio.volume = Math.max(0, Math.min(1, level));
      if (level > 0 && audio.paused) void audio.play().catch(() => undefined);
      if (level === 0 && !audio.paused) audio.pause();
    }
  }
}

export const music = new Music();
