import Phaser from 'phaser';
import { state, type MatchConfig } from '../config/matchConfig';
import { t } from '../i18n';
import { textStyle } from './theme';
import { accessibleTextSize, teamDisplayColor, teamPatternMark } from './accessibility';
import { factionEmblemTexture, factionName, type FactionId } from '../profile/factions';

const WIDTH = 1920;
const HEIGHT = 1080;

export class Hud {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly turnLabel: Phaser.GameObjects.Text;
  private readonly windLabel: Phaser.GameObjects.Text;
  private readonly plagaLabel: Phaser.GameObjects.Text;
  private readonly teamLabels: Phaser.GameObjects.Text[] = [];
  private readonly factionLabels: Phaser.GameObjects.Text[] = [];
  private readonly factionImages: Phaser.GameObjects.Image[] = [];
  private lastWindSpeed = Number.NaN;
  private lastWindAngle = Number.NaN;
  private lastAccessibility = '';

  constructor(private readonly scene: Phaser.Scene, private readonly layer: Phaser.GameObjects.Layer) {
    this.turnLabel = scene.add.text(960, 35, '', textStyle(30)).setOrigin(0.5).setDepth(11);
    layer.add(this.turnLabel);
    this.windLabel = scene.add.text(960, 82, '', textStyle(22)).setOrigin(0.5).setDepth(11);
    layer.add(this.windLabel);
    this.plagaLabel = scene.add.text(960, 120, t('plagaThinking'), textStyle(22, { color: '#ffcf6b' })).setOrigin(0.5).setDepth(11).setVisible(false);
    layer.add(this.plagaLabel);
    this.graphics = scene.add.graphics().setDepth(10);
    layer.add(this.graphics);
  }

  update(match: MatchConfig, scores: number[], activeTeam: number, turnMs: number, matchMs: number, totals: number[], wind: { x: number; y: number }, kills: number[] = [], aliveCounts: number[] = [], plagaThinking = false, factions: (FactionId | undefined)[] = []): void {
    this.plagaLabel.setVisible(plagaThinking);
    const accessibilityKey = `${state.settings.textSize}:${state.settings.highContrastHud}`;
    if (this.lastAccessibility !== accessibilityKey) {
      this.lastAccessibility = accessibilityKey;
      this.turnLabel.setFontSize(accessibleTextSize(match.teams.length > 2 ? 22 : 30));
      this.windLabel.setFontSize(accessibleTextSize(22));
      this.teamLabels.forEach((label) => label.setFontSize(accessibleTextSize(16)));
    }
    const windSpeed = Math.round(Math.hypot(wind.x, wind.y));
    if (this.lastWindSpeed !== windSpeed) {
      this.lastWindSpeed = windSpeed;
      this.windLabel.setText(`➜ ${windSpeed}`);
    }
    const windAngle = Math.atan2(wind.y, wind.x);
    if (this.lastWindAngle !== windAngle) {
      this.lastWindAngle = windAngle;
      this.windLabel.setRotation(windAngle);
    }
    const clock = match.matchTimeSec ? Math.max(0, Math.ceil(match.matchTimeSec - matchMs / 1000)) : '∞';
    const turnText = match.teams.length > 2
      ? `${teamPatternMark(activeTeam)} ${match.teams[activeTeam]?.name ?? ''} · ${Math.max(0, Math.ceil(match.turnTimeSec - turnMs / 1000))}  |  ${clock}`
      : match.mode === 'deathmatch'
        ? `${match.teams.map((team, index) => `${teamPatternMark(index)} ${team.name} ${kills[index] ?? 0}/${match.killTarget}`).join('       ')}  |  ${clock}`
        : `${teamPatternMark(0)} ${match.teams[0].name} ${scores[0]}       ${teamPatternMark(activeTeam)} ${match.teams[activeTeam].name} · ${Math.max(0, Math.ceil(match.turnTimeSec - turnMs / 1000))}  |  ${clock}       ${scores[1]} ${teamPatternMark(1)} ${match.teams[1].name}`;
    if (this.turnLabel.text !== turnText) this.turnLabel.setText(turnText);
    this.turnLabel.setScale(Math.min(1, (WIDTH - 60) / Math.max(1, this.turnLabel.width)));
    this.graphics.clear();
    match.teams.forEach((_team, index) => {
      const faction = factions[index];
      if (!faction) { this.factionLabels[index]?.setVisible(false); this.factionImages[index]?.setVisible(false); return; }
      const x = match.teams.length > 2 ? 20 + (WIDTH - 40) / match.teams.length * index + 25 : index ? 1450 : 200;
      const y = match.teams.length > 2 ? 100 : 104;
      let label = this.factionLabels[index];
      if (!label) { label = this.scene.add.text(0, 0, '', textStyle(15)).setOrigin(0, 0.5).setDepth(11); this.factionLabels[index] = label; this.layer.add(label); }
      let image = this.factionImages[index];
      if (!image) { image = this.scene.add.image(0, 0, factionEmblemTexture(this.scene, faction)).setDisplaySize(26, 26).setDepth(11); this.factionImages[index] = image; this.layer.add(image); }
      image.setTexture(factionEmblemTexture(this.scene, faction)).setPosition(x, y).setVisible(true);
      label.setText(factionName(faction)).setPosition(x + 19, y).setVisible(true);
    });
    this.factionLabels.slice(match.teams.length).forEach((label) => label.setVisible(false));
    this.factionImages.slice(match.teams.length).forEach((image) => image.setVisible(false));
    if (match.teams.length > 2) {
      this.turnLabel.setPosition(960, 22);
      this.windLabel.setPosition(960, 104);
      this.graphics.fillStyle(0x05080d, state.settings.highContrastHud ? 1 : 0.9).fillRect(0, 0, WIDTH, 84);
      const chipWidth = (WIDTH - 40) / match.teams.length;
      match.teams.forEach((team, index) => {
        let label = this.teamLabels[index];
        if (!label) {
          label = this.scene.add.text(0, 0, '', textStyle(accessibleTextSize(16))).setOrigin(0.5).setDepth(11);
          this.teamLabels[index] = label; this.layer.add(label);
        }
        const x = 20 + index * chipWidth;
        const score = match.mode === 'deathmatch' ? `${kills[index] ?? 0}/${match.killTarget}` : `${scores[index] ?? 0}`;
        const labelText = `${teamPatternMark(index)} ${team.name}  ${score}  ·  ${aliveCounts[index] ?? 0}/${team.insects}`;
        if (label.text !== labelText) label.setText(labelText);
        label.setPosition(x + chipWidth / 2, 60).setVisible(true);
        label.setScale(Math.min(1, (chipWidth - 34) / Math.max(1, label.width)));
        this.graphics.fillStyle(0x172433, 0.95).fillRect(x + 4, 42, chipWidth - 8, 36);
        const teamColor = teamDisplayColor(team.color, index);
        this.graphics.fillStyle(teamColor).fillRect(x + 9, 48, 7, 24);
        this.graphics.lineStyle(index === activeTeam ? 3 : 1, index === activeTeam ? 0xffcf6b : teamColor, 0.95).strokeRect(x + 4, 42, chipWidth - 8, 36);
      });
      this.teamLabels.slice(match.teams.length).forEach((label) => label.setVisible(false));
    } else {
      this.turnLabel.setPosition(960, 35);
      this.windLabel.setPosition(960, 82);
      this.graphics.fillStyle(0x05080d, state.settings.highContrastHud ? 1 : 0.9).fillRect(0, 0, WIDTH, 80);
      match.teams.forEach((team, i) => {
        const x = i ? 1430 : 180;
        this.graphics.fillStyle(0x303b48).fillRect(x, 48, 300, 12)
          .fillStyle(teamDisplayColor(team.color, i)).fillRect(x, 48, 300 * totals[i] / (team.insects * match.hp), 12);
      });
    }
  }

  applyAccessibility(teamCount: number): void {
    this.lastAccessibility = `${state.settings.textSize}:${state.settings.highContrastHud}`;
    this.turnLabel.setFontSize(accessibleTextSize(teamCount > 2 ? 22 : 30));
    this.windLabel.setFontSize(accessibleTextSize(22));
    this.teamLabels.forEach((label) => label.setFontSize(accessibleTextSize(16)));
  }

  turnBanner(name: string, layer: Phaser.GameObjects.Layer): void {
    const banner = this.scene.add.text(-200, HEIGHT / 2, name, {
      ...textStyle(accessibleTextSize(38)), backgroundColor: '#142435',
    }).setOrigin(0.5).setDepth(20);
    layer.add(banner);
    this.scene.tweens.add({ targets: banner, x: WIDTH / 2, duration: 350, ease: 'Cubic.Out', onComplete: () => {
      this.scene.time.delayedCall(700, () => this.scene.tweens.add({
        targets: banner, alpha: 0, duration: 300, onComplete: () => banner.destroy(),
      }));
    } });
  }

  roundBanner(text: string, layer: Phaser.GameObjects.Layer): void {
    const banner = this.scene.add.text(WIDTH / 2, HEIGHT / 2, text, {
      ...textStyle(accessibleTextSize(64)), backgroundColor: '#142435',
    }).setOrigin(0.5).setDepth(20);
    layer.add(banner);
  }

  static roundTitle(round: number, winner: number, teams: MatchConfig['teams']): string {
    return `${t('round')} ${round} — ${winner < 0 ? t('draw') : `${teamPatternMark(winner)} ${teams[winner].name}`}`;
  }
}