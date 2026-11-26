import { t } from '../i18n';
import { OnlineApiError, onlineRequest } from '../online/api';
import { profileState } from '../profile/playerProfile';
import { getSpeciesDef, SPECIES_IDS, type SpeciesId } from '../game/species';
import { MenuScene } from './menu';
import { FONT_TITLE } from '../ui/theme';

interface LeaderboardEntry {
  playerName: string;
  wins: number;
  matches: number;
  kills: number;
  damage: number;
  favouriteSpecies: string | null;
}

export class Leaderboard extends MenuScene {
  private entries: LeaderboardEntry[] = [];
  private loading = true;
  private error: 'offline' | 'failed' | null = null;
  private requestGeneration = 0;

  constructor() { super('Leaderboard'); }

  create(): void {
    super.create();
    this.events.once('shutdown', () => { this.requestGeneration++; });
    void this.loadLeaderboard();
  }

  protected back(): void { this.startScene('MainMenu'); }

  protected render(): void {
    this.background(); this.text(960, 82, t('ranking'), 62, '#72e0cb', FONT_TITLE);
    this.panel(960, 530, 1770, 770);
    if (this.loading) this.text(960, 520, t('loading'), 34);
    else if (this.error) this.text(960, 520, t(this.error === 'offline' ? 'offline' : 'leaderboardError'), 30, '#ffb2a5');
    else if (!this.entries.length) this.text(960, 520, t('leaderboardEmpty'), 30);
    else this.drawRows();
    this.button(600, 985, 300, 75, t('back'), () => this.back());
    this.button(1320, 985, 320, 75, t(this.error ? 'retry' : 'refresh'), () => { void this.loadLeaderboard(); });
  }

  private drawRows(): void {
    const columns = [190, 445, 760, 920, 1080, 1240, 1580];
    const headings = [t('rank'), t('player'), t('wins'), t('matches'), t('kills'), t('damage'), t('favoriteSpecies')];
    headings.forEach((heading, index) => this.text(columns[index], 185, heading, 21, '#72e0cb'));
    const localNames = new Set([profileState.playerName, ...profileState.teams.map((team) => team.name)].map((name) => name.toLocaleLowerCase()));
    this.entries.slice(0, 20).forEach((entry, index) => {
      const y = 225 + index * 34;
      if (localNames.has(entry.playerName.toLocaleLowerCase())) {
        const highlight = this.add.graphics().fillStyle(0x356344, 0.5).fillRoundedRect(95, y - 15, 1730, 31, 8);
        this.layer.add(highlight);
      }
      const species = SPECIES_IDS.includes(entry.favouriteSpecies as SpeciesId)
        ? t(getSpeciesDef(entry.favouriteSpecies as SpeciesId).nameKey)
        : '—';
      const values = [String(index + 1), entry.playerName.slice(0, 22), String(entry.wins), String(entry.matches), String(entry.kills), String(entry.damage), species];
      values.forEach((value, column) => this.text(columns[column], y, value, 19, '#e5eaf2'));
    });
  }

  private async loadLeaderboard(): Promise<void> {
    const generation = ++this.requestGeneration;
    this.loading = true; this.error = null; this.refresh();
    if (!navigator.onLine) {
      this.loading = false; this.error = 'offline'; this.refresh();
      return;
    }
    try {
      const entries = await onlineRequest<LeaderboardEntry[]>('/api/leaderboard?limit=20');
      if (generation !== this.requestGeneration) return;
      this.entries = Array.isArray(entries) ? entries : []; this.loading = false; this.refresh();
    } catch (error) {
      if (generation !== this.requestGeneration) return;
      this.entries = []; this.loading = false;
      this.error = !navigator.onLine || error instanceof OnlineApiError && error.status === 0 ? 'offline' : 'failed';
      this.refresh();
    }
  }
}