import Phaser from 'phaser';
import { t, type TextKey } from '../i18n';
import { createNemesisMatch, nemesisDefinitions } from '../nemesis/nemesis';
import { factionEmblemTexture, factionName, type FactionId } from '../profile/factions';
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
import { createMatchStats, insectMatchStats, type InsectMatchStats, type TeamMatchStats } from '../game/matchStats';
import { awardMatchProgress, hasProgressUnlock, PROGRESS_UNLOCKS, rankThreshold, type MatchProgressResult, type RankId } from '../progress/progress';
import { completedDailyChallenges, getDailyChallenges } from '../progress/daily';
import type { TurnAction } from '../game/TurnAction';

const weaponNameKeys: Record<string, TextKey> = {
  bazooka: 'bazooka', gall_grenade: 'gall', egg_sac: 'eggSac', formic_spit: 'spit', hopper_kick: 'kick',
  blast_cocoon: 'cocoon', antlion_pit: 'pit', insecticide: 'insecticide', flamethrower: 'flamethrower', wings: 'wings', skip: 'skip',
};

type ScoreAward = { title: TextKey; reason: TextKey; value: (stats: InsectMatchStats) => number };

const scoreAwards: ScoreAward[] = [
  { title: 'awardSharpshooter', reason: 'awardReasonSharpshooter', value: (stats) => stats.longestHit },
  { title: 'awardDemolisher', reason: 'awardReasonDemolisher', value: (stats) => stats.damageDealt },
  { title: 'awardBadAim', reason: 'awardReasonBadAim', value: (stats) => stats.shotsFired },
  { title: 'awardKamikaze', reason: 'awardReasonKamikaze', value: (stats) => stats.selfDamage },
  { title: 'awardSurvivor', reason: 'awardReasonSurvivor', value: (stats) => stats.turnsSurvived },
  { title: 'awardScavenger', reason: 'awardReasonScavenger', value: (stats) => stats.cratesPicked },
  { title: 'awardBiggestHit', reason: 'awardReasonBiggestHit', value: (stats) => stats.biggestHit },
];
const rankKeys: Record<RankId, TextKey> = { larva: 'rankLarva', pupa: 'rankPupa', worker: 'rankWorker', soldier: 'rankSoldier', queen: 'rankQueen' };

function nextPlanetSeed(previous: number): number {
  const seed = Math.floor(Math.random() * 0x1_0000_0000) >>> 0;
  return seed === previous ? (seed + 1) >>> 0 : seed;
}

export interface ScoreEntry {
  teamIndex: number;
  playerName: string;
  teamName: string;
  faction?: FactionId;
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
  private victoryLines: (string | undefined)[] = [];
  private scoreEntries: ScoreEntry[] = [];
  private matchStats: TeamMatchStats[] = [];
  private scoreStatus?: Phaser.GameObjects.Text;
  private scoreGeneration = 0;
  private scoreSaveStatus: 'saving' | 'saved' | 'error' | 'skipped' = 'saving';
  private activeTab = 0;
  private voicePlayed = false;
  private localTeam = 0;
  private levelId?: string;
  private schemeId?: string;
  private playlistOffset = 0;
  private playlistAnchorId = '';
  private nemesisTaunt?: string;
  private progressReward!: MatchProgressResult;
  private actions: TurnAction[] = [];
  constructor() { super('Score'); }
  protected initialSelection(): number { return 5; }
  init(data: { match: MatchConfig; scores: number[]; winner: number; online?: boolean; roomCode?: string; playerToken?: string; finish?: Promise<void>; insectNames?: string[][]; voices?: VoiceId[]; emblems?: TeamProfile['emblem'][]; victoryLines?: (string | undefined)[]; scoreEntries?: ScoreEntry[]; matchStats?: Partial<TeamMatchStats>[]; killCounts?: number[]; topKillerName?: string; localTeam?: number; levelId?: string; schemeId?: string; playlistOffset?: number; playlistAnchorId?: string; nemesisTaunt?: string; finishedMatch?: boolean; actions?: TurnAction[] }): void {
    this.scoreGeneration++; this.scoreStatus = undefined;
    this.activeTab = 4; this.voicePlayed = false; this.scoreSaveStatus = 'saving';
    this.match = data.match; this.scores = data.scores; this.winner = data.winner; this.online = data.online === true;
    if (this.match.teams.every((team) => team.controller === 'cpu')) this.scoreSaveStatus = 'skipped';
    this.roomCode = data.roomCode ?? ''; this.playerToken = data.playerToken ?? ''; this.finish = data.finish;
    this.killCounts = data.killCounts ?? []; this.topKillerName = data.topKillerName ?? '';
    this.nemesisTaunt = data.nemesisTaunt;
    this.insectNames = data.insectNames ?? []; this.voices = data.voices ?? []; this.emblems = data.emblems ?? []; this.victoryLines = data.victoryLines ?? []; this.scoreEntries = data.scoreEntries ?? [];
    this.matchStats = createMatchStats(this.match.teams.length, data.matchStats ?? []);
    this.localTeam = data.localTeam ?? 0; this.levelId = data.levelId ?? data.match.levelId; this.schemeId = data.schemeId;
    this.playlistOffset = data.playlistOffset ?? 0; this.playlistAnchorId = data.playlistAnchorId ?? data.match.levelId;
    this.actions = data.actions ?? [];
    const dailyDone = data.finishedMatch === true ? completedDailyChallenges(getDailyChallenges(), {
      match: this.match, matchStats: this.matchStats, actions: this.actions, localTeam: this.localTeam,
      winner: this.winner, levelId: this.levelId ?? this.match.levelId,
    }) : [];
    this.progressReward = awardMatchProgress({
      finished: data.finishedMatch === true, won: this.winner >= 0 && this.winner === this.localTeam,
      kills: this.matchStats[this.localTeam]?.kills ?? 0,
      awards: this.awardWinners().slice(0, 4).filter((award) => award.teamIndex === this.localTeam).length,
      nemesisBeaten: Boolean(this.match.nemesis && this.winner === this.localTeam), dailyDone,
    });
  }
  create(): void { super.create(); this.events.once('shutdown', () => { this.scoreGeneration++; }); if (this.scoreSaveStatus !== 'skipped') void this.postScores(); }
  protected back(): void { this.startScene('MainMenu'); }
  protected render(): void {
    this.background('bg-victory', 0);
    const team = this.match.teams[this.winner];
    if (team && !this.voicePlayed) {
      const rivalIndex = this.match.nemesis ? this.match.teams.findIndex((item, index) => index > 0 && item.controller === 'cpu') : -1;
      if (this.nemesisTaunt && rivalIndex >= 0) sfx.playVoice(this.match.teams[rivalIndex]!.species, 'taunt', this.voices[rivalIndex] ?? 'croak');
      else sfx.playVoice(team.species, 'victory', this.voices[this.winner] ?? 'chirp');
      this.voicePlayed = true;
    }
    this.text(960, 44, team ? `${t('winner')}: ${teamPatternMark(this.winner)} ${team.name}` : t('draw'), 38,
      team ? `#${teamDisplayColor(team.color, this.winner).toString(16).padStart(6, '0')}` : '#ffffff', FONT_TITLE);
    const victoryLine = this.activeTab === 0 ? this.nemesisTaunt ?? this.victoryLines[this.winner]?.trim() : undefined;
    if (team && victoryLine) {
      const color = teamDisplayColor(team.color, this.winner);
      const bubble = this.add.graphics().fillStyle(0x0b1220, 0.9).lineStyle(2, color, 0.95)
        .fillRoundedRect(640, 77, 640, 45, 10).strokeRoundedRect(640, 77, 640, 45, 10)
        .fillTriangle(944, 122, 976, 122, 960, 140);
      this.layer.add(bubble);
      this.text(960, 99, victoryLine, 20, `#${color.toString(16).padStart(6, '0')}`).setWordWrapWidth(600);
    }
    this.tabs(['scoreTabSummary', 'scoreTabTeams', 'scoreTabInsects', 'scoreTabTimeline', 'scoreTabRewards'], this.activeTab, (index) => {
      this.activeTab = index;
      this.refresh();
    }, victoryLine ? 160 : 145);
    if (this.activeTab === 0) this.renderSummary();
    else if (this.activeTab === 1) this.renderTeamStats();
    else if (this.activeTab === 2) this.renderInsectStats();
    else if (this.activeTab === 3) this.renderTimeline();
    else this.renderRewards();
    if (!this.online) {
      this.button(this.match.nemesis && hasProgressUnlock('nemesis-revenge', this.progressReward.after) ? 570 : 720, 1000, 300, 72, t('anotherMatch'), () => this.startAnotherMatch());
      if (this.match.nemesis && hasProgressUnlock('nemesis-revenge', this.progressReward.after)) {
        this.button(960, 1000, 300, 72, t('nemesisRevengeButton'), () => this.startAnotherMatch());
      }
      this.button(this.match.nemesis && hasProgressUnlock('nemesis-revenge', this.progressReward.after) ? 1350 : 1200, 1000, 300, 72, t('menu'), () => this.back());
    } else this.button(960, 1000, 360, 72, t('menu'), () => this.back());
  }

  private startAnotherMatch(): void {
    const match = this.match.nemesis
      ? createNemesisMatch(this.match, this.match.nemesis.id, t(nemesisDefinitions[this.match.nemesis.id].nameKey))
      : structuredClone(this.match);
    match.planetSeed = nextPlanetSeed(this.match.planetSeed);
    if (match.nemesis) this.startScene('NemesisIntro', { match, scheme: match.scheme });
    else this.startScene('Game', { match, playlistOffset: this.playlistOffset, playlistAnchorId: this.playlistAnchorId });
  }

  private renderRewards(): void {
    const result = this.progressReward;
    const rank = t(rankKeys[result.after.rank]);
    this.text(960, 242, `${t('scoreNectarEarned')}: +${result.gained}  ✦`, 34, '#ffdc77', FONT_TITLE);
    this.panel(520, 560, 740, 590);
    this.panel(1400, 560, 740, 590);
    this.text(520, 315, t('scoreRewardBreakdown'), 26, '#d6e8d0');
    if (result.lines.length) {
      result.lines.forEach((line, index) => {
        const key: Record<typeof line.reason, TextKey> = {
          finished: 'nectarReasonFinished', win: 'nectarReasonWin', kills: 'nectarReasonKills',
          awards: 'nectarReasonAwards', nemesis: 'nectarReasonNemesis', daily: 'nectarReasonDaily',
        };
        const count = line.count ? ` ×${line.count}` : '';
        this.text(410, 375 + index * 54, `${t(key[line.reason])}${count}`, 20, '#e5eaf2');
        this.text(785, 375 + index * 54, `+${line.amount} ✦`, 20, '#ffdc77');
      });
    } else this.text(520, 430, t('scoreNoNectar'), 21, '#a7c7d8').setWordWrapWidth(600);
    this.text(520, 710, `${t('scoreNectarBalance')}: ${result.after.nectar}`, 24, '#ffdc77');
    const completedDaily = getDailyChallenges(result.after.daily.date).filter((challenge) => result.dailyCompleted.includes(challenge.id));
    if (completedDaily.length) {
      this.text(520, 750, t('scoreDailyCompleted'), 20, '#9ce17b');
      completedDaily.forEach((challenge, index) => this.text(520, 780 + index * 22, t(challenge.labelKey), 15, '#e5eaf2').setWordWrapWidth(620));
    }

    this.text(1400, 315, `${t('scoreRank')}: ${rank}`, 30, '#ffdc77', FONT_TITLE);
    if (result.rankUp) {
      const flourish = this.text(1400, 370, t('scoreRankUp'), 23, '#9ce17b');
      if (!state.settings.reducedMotion) this.tweens.add({ targets: flourish, scale: 1.12, yoyo: true, repeat: 2, duration: 180, ease: 'Sine.InOut' });
    }
    const next = PROGRESS_UNLOCKS.find((unlock) => unlock.at > result.after.total);
    if (next) {
      const previous = PROGRESS_UNLOCKS.filter((unlock) => unlock.at <= result.after.total).at(-1)?.at ?? 0;
      const progress = Math.max(0, Math.min(1, (result.after.total - previous) / (next.at - previous)));
      this.text(1400, 465, t('scoreNextUnlock'), 23, '#d6e8d0');
      this.text(1120, 530, next.icon, 36, '#ffffff');
      this.text(1440, 530, t(next.labelKey), 21, '#e5eaf2').setWordWrapWidth(390);
      const bar = this.add.graphics().fillStyle(0x1d2b35).fillRoundedRect(1080, 605, 640, 24, 10)
        .fillStyle(0xffcf6b).fillRoundedRect(1080, 605, 640 * progress, 24, 10);
      this.layer.add(bar);
      this.text(1400, 655, `${result.after.total} / ${next.at} ${t('nectarUnit')}`, 18, '#a7c7d8');
    } else this.text(1400, 550, t('scoreAllUnlocks'), 22, '#9ce17b').setWordWrapWidth(600);
    this.text(1400, 735, `${t('scoreRank')}: ${rank} · ${rankThreshold(result.after.rank)} ${t('nectarUnit')}`, 19, '#a7c7d8');
  }

  private renderSummary(): void {
    const team = this.match.teams[this.winner];
    const scoreText = this.match.mode === 'deathmatch'
      ? this.match.teams.map((item, i) => `${teamPatternMark(i)} ${item.name}: ${this.killCounts[i] ?? 0} ${t('kills')}`).join('   ·   ')
      : this.match.teams.map((item, i) => `${teamPatternMark(i)} ${item.name}: ${this.scores[i]}`).join('   ·   ');
    const scoreLabel = this.text(960, 225, scoreText, this.match.mode === 'deathmatch' ? 27 : 32);
    scoreLabel.setScale(Math.min(1, 1740 / Math.max(1, scoreLabel.width)));
    if (this.match.teams.length === 2) this.emblems.forEach((emblem, index) => this.drawEmblem(560 + index * 800, 225, emblem, index));
    this.match.teams.forEach((_team, index) => {
      const faction = this.scoreEntries.find((entry) => entry.teamIndex === index)?.faction;
      if (!faction) return;
      if (this.match.teams.length !== 2) return;
      const x = 420 + index * 880;
      this.layer.add(this.add.image(x, 280, factionEmblemTexture(this, faction)).setDisplaySize(34, 34));
      this.text(x + 115, 280, factionName(faction), 16);
    });
    if (this.match.mode === 'deathmatch') this.text(960, 272, `${t('topKiller')}: ${this.topKillerName || t('noTopKiller')}`, 21);
    const insectNames = this.text(960, 310, this.match.teams.map((item, i) => this.insectNames[i]?.length ? `${teamPatternMark(i)} ${item.name}: ${this.insectNames[i].join(' · ')}` : '').filter(Boolean).join('   ·   '), 20);
    insectNames.setScale(Math.min(1, 1740 / Math.max(1, insectNames.width)));
    this.text(960, 350, t(getLevelDef(this.levelId).nameKey as TextKey), 24, '#72e0cb');
    if (team && this.match.teams.length === 2 && state.settings.insectStyle === 'gang' && hasGang(this, team.species)) {
      const sprite = this.add.sprite(1660, 420, `hd2d2-${team.species}`, `${team.species}_victory_0`)
        .setOrigin(0.5, 63 / 64).setScale(GANG_SCALE).play(`${team.species}-victory`);
      this.layer.add(sprite);
    }
    if (this.match.teams.length > 2) this.renderPodium();
    this.renderAwards(this.match.teams.length > 2 ? 660 : 520);
    if (this.scoreSaveStatus !== 'skipped') this.scoreStatus = this.text(960, 946, t(this.scoreSaveStatus === 'saving' ? 'scoreSaving' : this.scoreSaveStatus === 'saved' ? 'scoreSaved' : 'scoreSaveError'), 18, '#a7c7d8');
  }

  private async postScores(): Promise<void> {
    const generation = this.scoreGeneration;
    const entries = this.scoreEntries.filter((entry) => !this.online || entry.teamIndex === this.localTeam);
    if (!entries.length) { this.scoreSaveStatus = 'error'; this.scoreStatus?.setText(t('scoreSaveError')); return; }
    try {
      await this.finish;
      if (generation !== this.scoreGeneration) return;
      await Promise.all(entries.map((entry) => onlineRequest('/api/scores', {
        playerName: entry.playerName, result: this.winner < 0 ? 'draw' : entry.teamIndex === this.winner ? 'win' : 'loss',
        mode: this.online ? 'online' : 'local', teamName: entry.teamName, species: entry.species,
        ...(this.online ? { roomCode: this.roomCode, playerToken: this.playerToken } : {}),
        insectNames: entry.insectNames, kills: entry.kills, damageDealt: entry.damageDealt, roundsWon: entry.roundsWon,
        ...(this.levelId ? { levelId: this.levelId } : {}), ...(this.schemeId ? { schemeId: this.schemeId } : {}),
      })));
      if (generation !== this.scoreGeneration) return;
      this.scoreSaveStatus = 'saved';
      if (this.scoreStatus?.active) this.scoreStatus.setText(t('scoreSaved'));
    } catch {
      if (generation !== this.scoreGeneration) return;
      this.scoreSaveStatus = 'error';
      if (this.scoreStatus?.active) this.scoreStatus.setText(t('scoreSaveError'));
    }
  }

  private renderPodium(): void {
    const ranking = this.match.teams.map((team, teamIndex) => ({ team, teamIndex, score: (this.match.mode === 'deathmatch' ? this.killCounts : this.scores)[teamIndex] ?? 0 }))
      .sort((left, right) => Number(right.teamIndex === this.winner) - Number(left.teamIndex === this.winner) || right.score - left.score || left.teamIndex - right.teamIndex).slice(0, 3);
    const positions = [{ x: 960, y: 416, base: 502 }, { x: 480, y: 426, base: 512 }, { x: 1440, y: 436, base: 522 }];
    const podium = this.add.graphics();
    this.layer.add(podium);
    ranking.forEach(({ team, teamIndex, score }, rank) => {
      const position = positions[rank]!;
      this.image(getSpeciesDef(team.species).portraitKey, position.x, position.y, 88, 88);
      const emblem = this.emblems[teamIndex];
      if (emblem) this.drawEmblem(position.x + 70, position.y + 10, emblem, teamIndex);
      const faction = this.scoreEntries.find((entry) => entry.teamIndex === teamIndex)?.faction;
      if (faction) this.layer.add(this.add.image(position.x - 70, position.y + 10, factionEmblemTexture(this, faction)).setDisplaySize(30, 30));
      const color = teamDisplayColor(team.color, teamIndex);
      const label = this.text(position.x, position.y + 67, `${teamPatternMark(teamIndex)} ${rank + 1}. ${team.name} · ${score}`, 20, `#${color.toString(16).padStart(6, '0')}`);
      label.setScale(Math.min(1, 420 / Math.max(1, label.width)));
      podium.fillStyle(color, 0.8).fillRect(position.x - 90, position.base, 180, 34);
    });
    const stats = this.match.teams.map((team, teamIndex) => {
      const entry = this.scoreEntries.find((item) => item.teamIndex === teamIndex);
      return `${teamPatternMark(teamIndex)} ${team.name}: ${t('rounds')} ${entry?.roundsWon ?? this.scores[teamIndex] ?? 0} · ${t('kills')} ${entry?.kills ?? 0} · ${t('damage')} ${entry?.damageDealt ?? 0}`;
    }).join('\n');
    this.text(960, 578, stats, 11).setWordWrapWidth(1780);
  }

  private insectRows(): { teamIndex: number; stats: InsectMatchStats; name: string }[] {
    const rows: { teamIndex: number; stats: InsectMatchStats; name: string }[] = [];
    const ids: string[][] = this.match.teams.map(() => []);
    let actorId = 0;
    const maximum = Math.max(0, ...this.match.teams.map((team) => team.insects));
    for (let slot = 0; slot < maximum; slot++) {
      this.match.teams.forEach((team, teamIndex) => {
        if (slot < team.insects) ids[teamIndex]!.push(String(actorId++));
      });
    }
    this.match.teams.forEach((team, teamIndex) => {
      const count = Math.max(0, team.insects ?? 4);
      for (let slot = 0; slot < count; slot++) {
        const stats = insectMatchStats(this.matchStats[teamIndex]!, ids[teamIndex]![slot]!);
        rows.push({ teamIndex, stats, name: this.insectNames[teamIndex]?.[slot] || team.name });
      }
    });
    return rows;
  }

  private renderAwards(y: number): void {
    const awards = this.awardWinners();
    if (!awards.length) {
      this.text(960, y, t('scoreNoAwards'), 20, '#a7c7d8');
      return;
    }
    this.text(960, y - 32, t('scoreAwardsHeading'), 23, '#f4d883');
    const width = 386; const height = 126; const gap = 18; const rowGap = 6; const columns = 4;
    awards.forEach(({ teamIndex, name, value, award }, index) => {
      const row = Math.floor(index / columns);
      const column = index % columns;
      const rowCount = Math.min(columns, awards.length - row * columns);
      const totalWidth = rowCount * width + (rowCount - 1) * gap;
      const x = 960 - totalWidth / 2 + width / 2 + column * (width + gap);
      const cardY = y + row * (height + rowGap);
      const card = this.add.graphics();
      card.fillStyle(0x0b1220, 0.86).fillRect(x - width / 2, cardY, width, height);
      card.lineStyle(2, teamDisplayColor(this.match.teams[teamIndex]!.color, teamIndex), 0.9).strokeRect(x - width / 2, cardY, width, height);
      this.layer.add(card);
      this.image(getSpeciesDef(this.match.teams[teamIndex]!.species).portraitKey, x, cardY + 17, 34, 34);
      this.text(x, cardY + 44, t(award.title), 17, '#f4d883');
      const nameLabel = this.text(x, cardY + 65, name, 15, '#e5eaf2');
      nameLabel.setScale(Math.min(1, (width - 28) / Math.max(1, nameLabel.width)));
      const suffix = award.title === 'awardSharpshooter' ? ` ${t('scorePixels')}` : award.reason === 'awardReasonBadAimAccuracy' ? '%' : '';
      const reason = this.text(x, cardY + 94, `${t(award.reason)} · ${Math.round(value)}${suffix}`, 13, '#a7c7d8').setWordWrapWidth(width - 24);
      reason.setScale(Math.min(1, 28 / Math.max(1, reason.height)));
    });
  }

  private awardWinners(): { teamIndex: number; name: string; value: number; award: ScoreAward }[] {
    const candidates = this.insectRows();
    return scoreAwards.flatMap((award) => {
      if (award.title === 'awardBadAim') {
        const shooters = candidates.filter((candidate) => candidate.stats.shotsFired > 0);
        const misses = shooters.filter((candidate) => candidate.stats.hits === 0);
        const ranked = (misses.length ? misses : shooters).sort((left, right) => misses.length
          ? right.stats.shotsFired - left.stats.shotsFired
          : left.stats.accuracy - right.stats.accuracy || right.stats.shotsFired - left.stats.shotsFired);
        const winner = ranked[0];
        if (!winner) return [];
        return [{ ...winner, value: misses.length ? winner.stats.shotsFired : winner.stats.accuracy * 100,
          award: misses.length ? award : { ...award, reason: 'awardReasonBadAimAccuracy' as TextKey } }];
      }
      const values = candidates.map((candidate) => ({ ...candidate, value: award.value(candidate.stats) }));
      const highest = Math.max(0, ...values.map((entry) => entry.value));
      const leaders = values.filter((entry) => entry.value === highest);
      return highest > 0 && leaders.length === 1 ? [{ ...leaders[0]!, award }] : [];
    });
  }

  private renderTeamStats(): void {
    const columns: { label: TextKey; value: (stats: TeamMatchStats) => string }[] = [
      { label: 'kills', value: (stats) => String(stats.kills) },
      { label: 'scoreDeaths', value: (stats) => String(stats.deaths) },
      { label: 'damage', value: (stats) => String(Math.round(stats.damageDealt)) },
      { label: 'scoreDamageTaken', value: (stats) => String(Math.round(stats.damageTaken)) },
      { label: 'scoreSelfDamage', value: (stats) => String(Math.round(stats.selfDamage)) },
      { label: 'scoreShots', value: (stats) => String(stats.shotsFired) },
      { label: 'scoreAccuracy', value: (stats) => `${Math.round(stats.accuracy * 100)}%` },
      { label: 'scoreLongestHit', value: (stats) => String(Math.round(stats.longestHit)) },
      { label: 'scoreBiggestHit', value: (stats) => String(Math.round(stats.biggestHit)) },
      { label: 'scoreCrates', value: (stats) => String(stats.cratesPicked) },
      { label: 'scoreDrownings', value: (stats) => String(stats.drownings) },
      { label: 'scoreFalls', value: (stats) => String(stats.fallsOutOfWorld) },
      { label: 'scoreTurnsSurvived', value: (stats) => String(stats.turnsSurvived) },
    ];
    const firstX = 510; const step = 101;
    columns.forEach((column, index) => this.text(firstX + index * step, 255, t(column.label), 13).setWordWrapWidth(98));
    const rules = this.add.graphics().lineStyle(1, 0x829185, 0.35);
    for (let row = 0; row <= this.match.teams.length; row++) rules.lineBetween(42, 300 + row * 135, 1878, 300 + row * 135);
    this.layer.add(rules);
    this.match.teams.forEach((team, teamIndex) => {
      const stats = this.matchStats[teamIndex]!;
      const y = 340 + teamIndex * 135;
      this.image(getSpeciesDef(team.species).portraitKey, 75, y, 56, 56);
      this.text(230, y - 9, `${teamPatternMark(teamIndex)} ${team.name}`, 19, `#${teamDisplayColor(team.color, teamIndex).toString(16).padStart(6, '0')}`).setWordWrapWidth(290);
      const weaponKey = weaponNameKeys[stats.favouriteWeapon];
      this.text(230, y + 19, `${t('scoreFavouriteWeapon')}: ${weaponKey ? t(weaponKey) : '—'}`, 13, '#a7c7d8').setWordWrapWidth(300);
      columns.forEach((column, index) => this.text(firstX + index * step, y, column.value(stats), 16));
    });
  }

  private renderInsectStats(): void {
    const columns = [
      { x: 310, label: 'profileInsectNames' as TextKey },
      { x: 850, label: 'kills' as TextKey },
      { x: 1080, label: 'damage' as TextKey },
      { x: 1320, label: 'scoreAccuracy' as TextKey },
    ];
    columns.forEach(({ x, label }) => this.text(x, 245, t(label), 18));
    const rows = this.insectRows();
    const lines = this.add.graphics().lineStyle(1, 0x829185, 0.3);
    rows.forEach((_row, index) => lines.lineBetween(120, 280 + index * 38, 1800, 280 + index * 38));
    this.layer.add(lines);
    rows.forEach(({ teamIndex, stats, name }, index) => {
      const team = this.match.teams[teamIndex]!;
      const y = 300 + index * 38;
      this.image(getSpeciesDef(team.species).portraitKey, 135, y, 30, 30);
      const color = teamDisplayColor(team.color, teamIndex);
      this.text(310, y, `${teamPatternMark(teamIndex)} ${name}`, 17, `#${color.toString(16).padStart(6, '0')}`).setWordWrapWidth(460);
      this.text(850, y, String(stats.kills), 17);
      this.text(1080, y, String(Math.round(stats.damageDealt)), 17);
      this.text(1320, y, `${Math.round(stats.accuracy * 100)}%`, 17);
    });
  }

  private renderTimeline(): void {
    const chart = { x: 250, y: 290, width: 1430, height: 455 };
    const timeline = this.matchStats.map((stats) => stats.timeline);
    const maxLength = Math.max(0, ...timeline.map((series) => series.length));
    if (!maxLength) { this.text(960, 500, t('scoreNoTimeline'), 24, '#a7c7d8'); return; }
    const maxHp = Math.max(1, ...timeline.flatMap((series) => series));
    const graphics = this.add.graphics();
    graphics.lineStyle(1, 0x8192a3, 0.32);
    for (let step = 0; step <= 4; step++) {
      const y = chart.y + chart.height - chart.height * step / 4;
      graphics.lineBetween(chart.x, y, chart.x + chart.width, y);
      this.text(chart.x - 58, y, String(Math.round(maxHp * step / 4)), 14, '#a7c7d8');
    }
    graphics.lineStyle(2, 0xd7e2e8, 0.8).lineBetween(chart.x, chart.y, chart.x, chart.y + chart.height).lineBetween(chart.x, chart.y + chart.height, chart.x + chart.width, chart.y + chart.height);
    timeline.forEach((series, teamIndex) => {
      if (!series.length) return;
      const color = teamDisplayColor(this.match.teams[teamIndex]!.color, teamIndex);
      graphics.lineStyle(4, color, 1);
      series.forEach((value, turn) => {
        const x = chart.x + chart.width * turn / Math.max(1, maxLength - 1);
        const y = chart.y + chart.height - chart.height * value / maxHp;
        if (turn) {
          const previousX = chart.x + chart.width * (turn - 1) / Math.max(1, maxLength - 1);
          const previousY = chart.y + chart.height - chart.height * series[turn - 1]! / maxHp;
          graphics.lineBetween(previousX, previousY, x, y);
        } else graphics.fillRect(Math.round(x) - 2, Math.round(y) - 2, 5, 5);
      });
      this.matchStats[teamIndex]!.killMarkers.forEach((marker) => {
        const turn = Math.min(maxLength - 1, Math.max(0, marker.turn));
        const value = series[turn];
        if (value === undefined) return;
        const x = Math.round(chart.x + chart.width * turn / Math.max(1, maxLength - 1));
        const y = Math.round(chart.y + chart.height - chart.height * value / maxHp);
        graphics.fillStyle(color).fillRect(x - 6, y - 6, 12, 12);
      });
    });
    this.layer.add(graphics);
    this.text(chart.x + chart.width / 2, 785, `${t('scoreTurn')} · 1–${maxLength}`, 19, '#d7e2e8');
    this.text(118, chart.y + chart.height / 2, t('hp'), 17, '#d7e2e8');
    this.match.teams.forEach((team, index) => {
      const x = 270 + index * 350;
      const color = teamDisplayColor(team.color, index);
      const marker = this.add.graphics().fillStyle(color).fillRect(x, 830, 18, 12);
      this.layer.add(marker);
      this.text(x + 140, 836, `${teamPatternMark(index)} ${team.name}`, 17, `#${color.toString(16).padStart(6, '0')}`);
    });
    const marker = this.add.graphics().fillStyle(0xffffff).fillRect(1580, 826, 12, 12);
    this.layer.add(marker);
    this.text(1705, 836, t('scoreTimelineKill'), 16, '#e5eaf2');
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
    } else if (emblem.icon === 'cocoon') {
      graphics.fillEllipse(x, y, 20, 28).lineBetween(x - 5, y - 9, x + 5, y + 9).lineBetween(x + 5, y - 9, x - 5, y + 9);
    } else if (emblem.icon === 'firefly') {
      graphics.fillCircle(x, y, 7).fillTriangle(x - 5, y - 3, x - 16, y - 10, x - 13, y + 2).fillTriangle(x + 5, y - 3, x + 16, y - 10, x + 13, y + 2);
      graphics.fillStyle(0xffed91).fillCircle(x, y + 8, 5);
    } else graphics.fillEllipse(x, y + 2, 20, 24).fillEllipse(x, y - 8, 25, 10).lineBetween(x, y - 13, x + 2, y - 19);
    this.layer.add(graphics);
  }
}