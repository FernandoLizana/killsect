import Phaser from 'phaser';
import { t, type TextKey } from '../i18n';
import { MenuScene } from './menu';
import { saveSettings, state } from '../config/matchConfig';
import { FONT_TITLE, palette } from '../ui/theme';
import { createMenuBackdrop, type MenuBackdrop } from './menuBackdrop';
import { hasGang } from '../assets/gangSprites';
import { getInstallPresentation, onInstallStateChange, promptInstall } from '../pwa/install';
import { createNemesisMatch, nemesisDefinitions, type NemesisId } from '../nemesis/nemesis';
import { getDailyChallenges } from '../progress/daily';
import { hasProgressUnlock, rankThreshold, readProgress, type RankId } from '../progress/progress';

type CardIcon = 'local' | 'online' | 'ranking' | 'how' | 'options' | 'credits';
type IconPixel = [number, number, number, number, number];
const iconPixels: Record<CardIcon, IconPixel[]> = {
  local: [
    [3, 17, 5, 3, 0x5a3d2b], [6, 14, 5, 3, 0x80552f], [9, 11, 5, 3, 0xb47c49], [12, 8, 5, 3, 0x80552f], [15, 5, 5, 3, 0x5a3d2b],
    [4, 4, 4, 3, 0x5a3d2b], [7, 7, 4, 3, 0xb47c49], [10, 10, 4, 3, 0x80552f], [13, 13, 4, 3, 0xb47c49], [16, 16, 4, 3, 0x5a3d2b],
    [2, 2, 6, 3, 0x3f6b3a], [3, 1, 4, 2, 0x8fd16a], [16, 18, 6, 3, 0x3f6b3a], [17, 17, 4, 2, 0x8fd16a],
  ],
  online: [
    [3, 8, 6, 8, 0x18251e], [4, 9, 4, 6, 0x3f6b3a], [15, 8, 6, 8, 0x18251e], [16, 9, 4, 6, 0x3f6b3a],
    [5, 6, 2, 3, 0x8fd16a], [16, 6, 2, 3, 0x8fd16a], [8, 10, 3, 2, 0x72e0cb], [13, 10, 3, 2, 0x72e0cb],
    [9, 9, 2, 2, 0xffcf6b], [13, 13, 2, 2, 0xffcf6b], [8, 17, 3, 2, 0x5a3d2b], [13, 17, 3, 2, 0x5a3d2b],
  ],
  ranking: [
    [2, 17, 6, 5, 0xc99758], [9, 12, 6, 10, 0xffcf6b], [16, 15, 6, 7, 0x8fd16a],
    [1, 21, 22, 2, 0x5a3d2b], [4, 15, 2, 2, 0x18251e], [11, 10, 2, 2, 0x18251e], [18, 13, 2, 2, 0x18251e],
  ],
  how: [
    [2, 5, 10, 15, 0x3f6b3a], [12, 5, 10, 15, 0x5a3d2b], [4, 7, 6, 11, 0xe7dcb6], [14, 7, 6, 11, 0xc4d89b],
    [11, 4, 2, 18, 0x18251e], [5, 10, 4, 2, 0x8fd16a], [15, 10, 4, 2, 0x72e0cb], [6, 13, 3, 2, 0x72e0cb], [15, 14, 3, 2, 0x8fd16a],
  ],
  options: [
    [9, 2, 6, 4, 0x8fd16a], [9, 18, 6, 4, 0x8fd16a], [2, 9, 4, 6, 0x8fd16a], [18, 9, 4, 6, 0x8fd16a],
    [5, 5, 4, 4, 0x3f6b3a], [15, 5, 4, 4, 0x3f6b3a], [5, 15, 4, 4, 0x3f6b3a], [15, 15, 4, 4, 0x3f6b3a],
    [7, 7, 10, 10, 0x5a3d2b], [10, 10, 4, 4, 0xffcf6b],
  ],
  credits: [
    [3, 5, 7, 4, 0xe4514b], [14, 5, 7, 4, 0xe4514b], [2, 8, 20, 6, 0xe4514b],
    [4, 14, 16, 4, 0xe4514b], [7, 18, 10, 3, 0xe4514b], [10, 21, 4, 2, 0x5a3d2b],
    [5, 6, 3, 2, 0xffcf6b], [16, 6, 3, 2, 0xffcf6b],
  ],
};
const rankKeys: Record<RankId, TextKey> = { larva: 'rankLarva', pupa: 'rankPupa', worker: 'rankWorker', soldier: 'rankSoldier', queen: 'rankQueen' };
const rankOrder: RankId[] = ['larva', 'pupa', 'worker', 'soldier', 'queen'];

function prepareMenuIcons(scene: Phaser.Scene): void {
  for (const [name, pixels] of Object.entries(iconPixels) as [CardIcon, IconPixel[]][]) {
    const key = `menu-icon-${name}`;
    if (scene.textures.exists(key)) continue;
    const graphics = scene.add.graphics();
    for (const [x, y, width, height, color] of pixels) graphics.fillStyle(color).fillRect(x, y, width, height);
    graphics.generateTexture(key, 24, 24);
    graphics.destroy();
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
}

export class MainMenu extends MenuScene {
  private showingCredits = false;
  private showTrainingOffer = false;
  private menuBackdrop: MenuBackdrop | null = null;
  private removeInstallListener: (() => void) | null = null;
  constructor() { super('MainMenu'); }
  create(): void {
    this.showingCredits = false; this.showTrainingOffer = !state.settings.trainingSeen; this.menuBackdrop = null; super.create();
    this.removeInstallListener = onInstallStateChange(() => { if (this.scene.isActive()) this.refresh(); });
    this.events.once('shutdown', () => { this.removeInstallListener?.(); this.removeInstallListener = null; });
  }
  protected back(): void {
    if (this.showTrainingOffer) this.skipTrainingOffer();
    else if (this.showingCredits) { this.showingCredits = false; this.refresh(); }
    else this.startScene('Title');
  }
  protected render(): void {
    this.menuBackdrop ??= createMenuBackdrop(this);
    if (this.showingCredits) {
      this.panel(960, 530, 900, 400); this.text(960, 450, t('credits'), 50, palette.teal, FONT_TITLE); this.text(960, 540, t('creditsText'), 32);
      this.button(960, 650, 260, 70, t('close'), () => this.back()); return;
    }
    this.drawTitle();
    if (this.showTrainingOffer) {
      this.renderDailyChallenges();
      this.panel(960, 535, 760, 390);
      this.text(960, 435, t('trainingOffer'), 36, palette.amber, FONT_TITLE).setWordWrapWidth(680);
      this.text(960, 510, t('trainingOfferDesc'), 25, '#d7e4ca').setWordWrapWidth(650);
      this.button(770, 635, 270, 70, t('trainingStart'), () => this.startTraining(), undefined, true);
      this.button(1150, 635, 220, 70, t('trainingSkip'), () => this.skipTrainingOffer(), undefined, true);
      return;
    }
    this.addWalkingInsect();
    this.renderDailyChallenges();
    prepareMenuIcons(this);
    let activeDescription: TextKey = 'localDesc';
    const description = this.text(960, 890, t(activeDescription), 28);
    const updateDescription = (key: TextKey): void => {
      if (key === activeDescription) return;
      activeDescription = key;
      this.tweens.killTweensOf(description);
      this.tweens.add({ targets: description, alpha: 0, duration: 90, onComplete: () => {
        if (!description.active) return;
        description.setText(t(activeDescription));
        this.tweens.add({ targets: description, alpha: 1, duration: 110 });
      } });
    };
    const nemesisCard = this.button(960, 255, 720, 78, t('nemesisCard'), () => this.startNemesisDuel(),
      () => updateDescription('nemesisCardDesc'), true);
    nemesisCard.add(this.add.image(-310, 0, 'menu-icon-local').setDisplaySize(36, 36));
    if (hasProgressUnlock('nemesis-avispa')) {
      this.button(1740, 340, 300, 58, t('nemesisAvispa'), () => this.startNemesisDuel('avispa'), undefined, true);
    }
    const trainingCard = this.button(1530, 255, 360, 78, t('trainingMenu'), () => this.startTraining(),
      () => updateDescription('trainingMenuDesc'), true);
    trainingCard.add(this.add.image(-145, 0, 'menu-icon-how').setDisplaySize(34, 34));
    const cards: { key: TextKey; desc: TextKey; action: () => void }[] = [
      { key: 'local', desc: 'localDesc', action: () => this.startScene('MatchSetup') },
      { key: 'online', desc: 'onlineDesc', action: () => this.startScene('OnlineLobby') },
      { key: 'ranking', desc: 'rankingDesc', action: () => this.startScene('Leaderboard') },
      { key: 'how', desc: 'howDesc', action: () => this.startScene('HowToPlay') },
      { key: 'options', desc: 'optionsDesc', action: () => this.startScene('Options', { caller: 'MainMenu' }) },
      { key: 'credits', desc: 'creditsDesc', action: () => { this.showingCredits = true; this.refresh(); } },
    ];
    cards.forEach((card, i) => {
      const x = 550 + i % 3 * 410; const y = 420 + Math.floor(i / 3) * 230;
      const cardButton = this.button(x, y, 350, 180, t(card.key), card.action, () => updateDescription(card.desc));
      cardButton.add(this.add.image(0, -64, `menu-icon-${card.key as CardIcon}`).setDisplaySize(48, 48));
      cardButton.setAlpha(0);
      if (!state.settings.reducedMotion) cardButton.y = y + 28;
      this.tweens.add({ targets: cardButton, y, alpha: 1, duration: 220, delay: i * 40, ease: 'Sine.Out' });
    });
    this.button(1710, 985, 270, 75, t('exit'), () => this.back());
    const install = getInstallPresentation();
    if (install === 'prompt') this.button(960, 985, 540, 70, t('installGame'), () => { void promptInstall(); });
    else if (install === 'ios') {
      const hint = this.text(760, 980, t('installIos'), 20, palette.amber);
      hint.setScale(Math.min(1, 830 / Math.max(1, hint.width)));
      this.button(1280, 980, 150, 54, t('dismiss'), () => {
        state.settings.iosInstallHintDismissed = true;
        saveSettings();
        this.refresh();
      });
    }
  }
  update(time: number, delta: number): void { this.menuBackdrop?.update(time, delta); }
  applyGraphicsSettings(): void { this.menuBackdrop?.applySettings(); }

  private startNemesisDuel(id: NemesisId = 'carnicero'): void {
    const scheme = structuredClone(state.scheme);
    const match = createNemesisMatch({ ...structuredClone(state.match), scheme }, id, t(nemesisDefinitions[id].nameKey));
    this.startScene('NemesisIntro', { match, scheme: match.scheme });
  }

  private renderDailyChallenges(): void {
    const { progress, available } = readProgress();
    this.panel(190, 560, 350, 430);
    this.text(190, 390, t('dailyHeading'), 24, palette.amber, FONT_TITLE);
    const challenges = getDailyChallenges(progress.daily.date);
    const nextRank = rankOrder[rankOrder.indexOf(progress.rank) + 1];
    const rankProgress = nextRank
      ? `${progress.total}/${rankThreshold(nextRank)} ${t('nectarUnit')}`
      : `${progress.total} ${t('nectarUnit')}`;
    const summary = available
      ? t('dailySummaryLine').replace('{done}', String(challenges.filter((challenge) => progress.daily.done.includes(challenge.id)).length))
        .replace('{total}', String(challenges.length)).replace('{rank}', t(rankKeys[progress.rank]))
        .replace('{progress}', rankProgress).replace('{reset}', t('dailyResetsMidnight'))
      : t('progressReadError');
    const summaryText = this.text(190, 425, summary, 14, available ? '#a7c7d8' : '#ffb7a8');
    summaryText.setScale(Math.min(1, 326 / Math.max(1, summaryText.width)));
    challenges.forEach((challenge, index) => {
      const y = 470 + index * 100;
      const done = available && progress.daily.done.includes(challenge.id);
      this.text(48, y, done ? '✓' : '○', 25, done ? '#9ce17b' : '#a7c7d8');
      this.text(218, y, t(challenge.labelKey), 14, '#e5eaf2').setWordWrapWidth(265);
      this.text(218, y + 50, `+${challenge.reward} ${t('nectarUnit')}`, 14, '#ffdc77');
    });
  }

  private startTraining(): void {
    state.settings.trainingSeen = true;
    saveSettings();
    this.showTrainingOffer = false;
    this.startScene('Training');
  }

  private skipTrainingOffer(): void {
    state.settings.trainingSeen = true;
    saveSettings();
    this.showTrainingOffer = false;
    this.refresh();
  }


  private drawTitle(): void {
    const letters = [...'KILLSECT'].map((letter) => this.text(0, 130, letter, 96, palette.amber, FONT_TITLE));
    const gap = 4;
    const width = letters.reduce((total, letter) => total + letter.width, 0) + gap * (letters.length - 1);
    let x = 960 - width / 2;
    letters.forEach((letter, index) => {
      letter.setX(Math.round(x + letter.width / 2));
      x += letter.width + gap;
      const gradient = letter.context.createLinearGradient(0, 0, 0, letter.height);
      gradient.addColorStop(0, palette.amber); gradient.addColorStop(1, palette.leaf);
      letter.setFill(gradient as unknown as string).setStroke(palette.bark, 2).setShadow(0, 2, palette.deepNight, 0);
      letter.updateText();
      if (state.settings.reducedMotion) return;
      letter.setScale(0);
      this.tweens.add({ targets: letter, scale: 1, duration: 180, delay: index * 60, ease: 'Back.Out' });
    });
  }

  private addWalkingInsect(): void {
    const species = hasGang(this, 'beetle') ? 'beetle' : hasGang(this, 'ant') ? 'ant' : null;
    if (!species) return;
    const x = state.settings.reducedMotion ? 960 : -60;
    const insect = this.add.sprite(x, 1018, `hd2d2-${species}`, `${species}_idle_0`).setOrigin(0.5, 0.984375).setScale(1.7);
    this.menuBackdrop?.detailLayer.add(insect);
    const animation = !state.settings.reducedMotion && this.anims.exists(`${species}-walk`) ? `${species}-walk` : `${species}-idle`;
    if (this.anims.exists(animation)) insect.play(animation);
    if (!state.settings.reducedMotion) this.tweens.add({
      targets: insect, x: 1980, duration: 26000, yoyo: true, repeat: -1, ease: 'Linear',
      onYoyo: () => insect.setFlipX(true), onRepeat: () => insect.setFlipX(false),
    });
  }
}