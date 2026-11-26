import Phaser from 'phaser';
import { t, type TextKey } from '../i18n';
import { state, type MatchConfig } from '../config/matchConfig';
import { hasGang } from '../assets/gangSprites';
import { GANG_SCALE } from '../game/Insect';
import { getLevelDef } from '../levels/registry';
import { getSpeciesDef } from '../game/species';
import { sfx } from '../audio/Sfx';
import { trimHex, type TeamProfile, type VoiceId } from '../profile/playerProfile';
import { onlineRequest } from '../online/api';
import { MenuScene } from './menu';
import { FONT_TITLE } from '../ui/theme';
import { teamDisplayColor, teamPatternMark } from '../ui/accessibility';

export interface ScoreEntry {
  teamIndex: number;
  playerName: string;
  teamName: string;
  species: string;
  insectNames: string[];
  kills: number;
  damageDealt: number;
  roundsWon: number;
}

export class Score extends MenuScene {
  private match!: MatchConfig;
  private scores!: number[];
  private killCounts: number[] = [];
  private topKillerName = '';
  private winner!: number;
  private online = false;
  private roomCode = '';
  private playerToken = '';
  private finish?: Promise<void>;
  private insectNames: string[][] = [];
  private voices: VoiceId[] = [];
  private emblems: TeamProfile['emblem'][] = [];
  private scoreEntries: ScoreEntry[] = [];
  private scoreStatus!: Phaser.GameObjects.Text;
  private localTeam = 0;
  private levelId?: string;
  private schemeId?: string;
  private playlistOffset = 0;
  private playlistAnchorId = '';
  constructor() { super('Score'); }
  init(data: { match: MatchConfig; scores: number[]; winner: number; online?: boolean; roomCode?: string; playerToken?: string; finish?: Promise<void>; insectNames?: string[][]; voices?: VoiceId[]; emblems?: TeamProfile['emblem'][]; scoreEntries?: ScoreEntry[]; killCounts?: number[]; topKillerName?: string; localTeam?: number; levelId?: string; schemeId?: string; playlistOffset?: number; playlistAnchorId?: string }): void {
    this.match = data.match; this.scores = data.scores; this.winner = data.winner; this.online = data.online === true;
    this.roomCode = data.roomCode ?? ''; this.playerToken = data.playerToken ?? ''; this.finish = data.finish;
    this.killCounts = data.killCounts ?? []; this.topKillerName = data.topKillerName ?? '';
    this.insectNames = data.insectNames ?? []; this.voices = data.voices ?? []; this.emblems = data.emblems ?? []; this.scoreEntries = data.scoreEntries ?? [];
    this.localTeam = data.localTeam ?? 0; this.levelId = data.levelId ?? data.match.levelId; this.schemeId = data.schemeId;
    this.playlistOffset = data.playlistOffset ?? 0; this.playlistAnchorId = data.playlistAnchorId ?? data.match.levelId;
  }
  create(): void { super.create(); void this.postScores(); }
  protected back(): void { this.startScene('MainMenu'); }
  protected render(): void {
    this.background('bg-victory', 0);
    const team = this.match.teams[this.winner];
    if (team) sfx.playVoice(team.species, 'victory', this.voices[this.winner] ?? 'chirp');
    this.text(960, 310, team ? `${t('winner')}: ${teamPatternMark(this.winner)} ${team.name}` : t('draw'), 64,
      team ? `#${teamDisplayColor(team.color, this.winner).toString(16).padStart(6, '0')}` : '#ffffff', FONT_TITLE);
    const showPodium = this.match.teams.length > 2;
    if (!showPodium && team && state.settings.insectStyle === 'gang' && hasGang(this, team.species)) {
      this.add.sprite(1560, 690, `hd2d2-${team.species}`, `${team.species}_victory_0`)
        .setOrigin(0.5, 63 / 64).setScale(GANG_SCALE).play(`${team.species}-victory`);
    }
    if (showPodium) { this.renderPodium(); return; }
    const scoreText = this.match.mode === 'deathmatch'
      ? this.match.teams.map((item, i) => `${teamPatternMark(i)} ${item.name}: ${this.killCounts[i] ?? 0} ${t('kills')}`).join('   ·   ')
      : this.match.teams.map((item, i) => `${teamPatternMark(i)} ${item.name}: ${this.scores[i]}`).join('   ·   ');
    this.text(960, 440, scoreText, this.match.mode === 'deathmatch' ? 34 : 38);
    this.emblems.forEach((emblem, index) => this.drawEmblem(560 + index * 800, 440, emblem, index));
    if (this.match.mode === 'deathmatch') this.text(960, 515, `${t('topKiller')}: ${this.topKillerName || t('noTopKiller')}`, 26);
    this.text(960, this.match.mode === 'deathmatch' ? 565 : 520, this.match.teams.map((item, i) => this.insectNames[i]?.length ? `${teamPatternMark(i)} ${item.name}: ${this.insectNames[i].join(' · ')}` : '').filter(Boolean).join('   ·   '), 24);
    this.text(960, this.match.mode === 'deathmatch' ? 615 : 575, t(getLevelDef(this.levelId).nameKey as TextKey), 30, '#72e0cb');
    this.scoreStatus = this.text(960, this.match.mode === 'deathmatch' ? 665 : 625, t('scoreSaving'), 24, '#a7c7d8');
    if (!this.online) this.button(960, 750, 400, 80, t('rematch'), () => this.startScene('Game', {
      match: structuredClone(this.match), playlistOffset: this.playlistOffset, playlistAnchorId: this.playlistAnchorId,
    }));
    this.button(960, 850, 400, 80, t('menu'), () => this.back());
  }

  private async postScores(): Promise<void> {
    const entries = this.scoreEntries.filter((entry) => !this.online || entry.teamIndex === this.localTeam);
    if (!entries.length) { this.scoreStatus.setText(t('scoreSaveError')); return; }
    try {
      await this.finish;
      await Promise.all(entries.map((entry) => onlineRequest('/api/scores', {
        playerName: entry.playerName, result: this.winner < 0 ? 'draw' : entry.teamIndex === this.winner ? 'win' : 'loss',
        mode: this.online ? 'online' : 'local', teamName: entry.teamName, species: entry.species,
        ...(this.online ? { roomCode: this.roomCode, playerToken: this.playerToken } : {}),
        insectNames: entry.insectNames, kills: entry.kills, damageDealt: entry.damageDealt, roundsWon: entry.roundsWon,
        ...(this.levelId ? { levelId: this.levelId } : {}), ...(this.schemeId ? { schemeId: this.schemeId } : {}),
      })));
      if (this.scoreStatus.active) this.scoreStatus.setText(t('scoreSaved'));
    } catch {
      if (this.scoreStatus.active) this.scoreStatus.setText(t('scoreSaveError'));
    }
  }

  private renderPodium(): void {
    const ranking = this.match.teams.map((team, teamIndex) => ({ team, teamIndex, score: (this.match.mode === 'deathmatch' ? this.killCounts : this.scores)[teamIndex] ?? 0 }))
      .sort((left, right) => Number(right.teamIndex === this.winner) - Number(left.teamIndex === this.winner) || right.score - left.score || left.teamIndex - right.teamIndex).slice(0, 3);
    const positions = [{ x: 960, y: 440, base: 575 }, { x: 480, y: 475, base: 605 }, { x: 1440, y: 500, base: 625 }];
    const podium = this.add.graphics();
    this.layer.add(podium);
    ranking.forEach(({ team, teamIndex, score }, rank) => {
      const position = positions[rank]!;
      this.image(getSpeciesDef(team.species).portraitKey, position.x, position.y, 100, 100);
      const color = teamDisplayColor(team.color, teamIndex);
      this.text(position.x, position.y + 72, `${teamPatternMark(teamIndex)} ${rank + 1}. ${team.name} · ${score}`, 24, `#${color.toString(16).padStart(6, '0')}`);
      podium.fillStyle(color, 0.8).fillRect(position.x - 100, position.base, 200, 54);
    });
    const stats = this.match.teams.map((team, teamIndex) => {
      const entry = this.scoreEntries.find((item) => item.teamIndex === teamIndex);
      return `${teamPatternMark(teamIndex)} ${team.name}: ${t('rounds')} ${entry?.roundsWon ?? this.scores[teamIndex] ?? 0} · ${t('kills')} ${entry?.kills ?? 0} · ${t('damage')} ${entry?.damageDealt ?? 0}`;
    }).join('\n');
    this.text(960, 715, stats, 19);
    if (this.match.mode === 'deathmatch') this.text(960, 785, `${t('topKiller')}: ${this.topKillerName || t('noTopKiller')}`, 22);
    this.text(960, 820, t(getLevelDef(this.levelId).nameKey as TextKey), 28, '#72e0cb');
    this.scoreStatus = this.text(960, 860, t('scoreSaving'), 22, '#a7c7d8');
    if (!this.online) this.button(960, 945, 400, 72, t('rematch'), () => this.startScene('Game', {
      match: structuredClone(this.match), playlistOffset: this.playlistOffset, playlistAnchorId: this.playlistAnchorId,
    }));
    this.button(960, 1030, 400, 72, t('menu'), () => this.back());
  }

  private drawEmblem(x: number, y: number, emblem: TeamProfile['emblem'], teamIndex: number): void {
    const graphics = this.add.graphics(); const color = teamDisplayColor(trimHex(emblem.color), teamIndex);
    graphics.lineStyle(3, 0x172125).fillStyle(color);
    if (emblem.icon === 'leaf') graphics.fillEllipse(x, y, 34, 20).lineBetween(x - 12, y + 7, x + 12, y - 7);
    else if (emblem.icon === 'flower') {
      for (let index = 0; index < 5; index++) { const angle = index * Math.PI * 2 / 5; graphics.fillCircle(x + Math.cos(angle) * 9, y + Math.sin(angle) * 9, 6); }
      graphics.fillStyle(0xf6d66b).fillCircle(x, y, 5);
    } else if (emblem.icon === 'star') {
      graphics.fillTriangle(x, y - 16, x - 5, y - 2, x + 5, y - 2).fillTriangle(x - 15, y - 6, x + 15, y - 6, x, y + 3).fillTriangle(x - 11, y + 12, x, y + 2, x + 10, y + 12);
    } else if (emblem.icon === 'moon') {
      graphics.fillCircle(x, y, 14).fillStyle(0x111c2c).fillCircle(x + 7, y - 5, 13);
    } else if (emblem.icon === 'sun') {
      graphics.fillCircle(x, y, 9);
      for (let index = 0; index < 8; index++) { const angle = index * Math.PI / 4; graphics.lineBetween(x + Math.cos(angle) * 13, y + Math.sin(angle) * 13, x + Math.cos(angle) * 18, y + Math.sin(angle) * 18); }
    } else graphics.fillEllipse(x, y + 2, 20, 24).fillEllipse(x, y - 8, 25, 10).lineBetween(x, y - 13, x + 2, y - 19);
    this.layer.add(graphics);
  }
}