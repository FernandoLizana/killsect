import Phaser from 'phaser';
import { sfx } from '../audio/Sfx';

type Item = { x: number; y: number; panel: Phaser.GameObjects.Graphics; action: () => void };
export abstract class MenuScene extends Phaser.Scene {
  protected layer!: Phaser.GameObjects.Container;
  private items: Item[] = [];
  private selected = 0;
  protected abstract render(): void;
  protected abstract back(): void;
  protected initialSelection(): number { return 0; }
  create(): void {
    if (this.scene.key !== 'Pause' && this.scene.key !== 'Options') sfx.setMusic('menu');
    this.items = []; this.selected = 0;
    this.layer = this.add.container();
    this.render();
    if (this.items.length) this.select(Math.min(this.initialSelection(), this.items.length - 1));
    const keyboard = this.input.keyboard!;
    const handleKey = (event: KeyboardEvent): void => {
      if (event.repeat) return;
      if (event.key === 'Escape') { this.back(); return; }
      if (event.key === 'Enter' || event.key === ' ') { this.items[this.selected]?.action(); return; }
      const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const direction = directions[event.key];
      if (!direction || !this.items.length) return;
      event.preventDefault();
      const current = this.items[this.selected];
      let best = -1; let score = Infinity;
      this.items.forEach((item, index) => {
        const dx = item.x - current.x; const dy = item.y - current.y;
        const forward = dx * direction[0] + dy * direction[1];
        const sideways = Math.abs(dx * direction[1] - dy * direction[0]);
        if (forward > 0 && forward + sideways * 2 < score) { best = index; score = forward + sideways * 2; }
      });
      if (best >= 0) this.select(best);
    };
    keyboard.on('keydown', handleKey);
    this.events.once('shutdown', () => keyboard.off('keydown', handleKey));
  }
  protected refresh(): void {
    const selected = this.selected;
    this.layer.removeAll(true); this.items = []; this.selected = selected; this.render();
    if (this.items.length) this.select(Math.min(this.selected, this.items.length - 1));
  }
  protected background(): void {
    const g = this.add.graphics(); this.layer.add(g);
    g.fillStyle(0x080b14); g.fillRect(0, 0, 1920, 1080);
    const random = new Phaser.Math.RandomDataGenerator(['killsect-menu']);
    for (let i = 0; i < 140; i++) { g.fillStyle(0xb9d3e8, random.realInRange(0.2, 0.7)); g.fillCircle(random.between(0, 1920), random.between(0, 1080), random.realInRange(1, 2)); }
  }
  protected text(x: number, y: number, value: string, size = 32, color = '#e5eaf2'): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, value, { fontFamily: 'sans-serif', fontSize: `${size}px`, color, align: 'center' }).setOrigin(0.5);
    this.layer.add(text); return text;
  }
  protected panel(x: number, y: number, w: number, h: number): void {
    const g = this.add.graphics(); g.fillStyle(0x111c2c, 0.96); g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 18); g.lineStyle(2, 0x52667c); g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, 18); this.layer.add(g);
  }
  protected button(x: number, y: number, w: number, h: number, label: string, action: () => void, hover?: () => void): void {
    const panel = this.add.graphics(); this.layer.add(panel);
    const item = { x, y, panel, action }; const index = this.items.push(item) - 1;
    this.paint(item, index === this.selected);
    this.text(x, y, label, h > 100 ? 38 : 28);
    const hit = this.add.zone(x, y, w, h).setInteractive({ useHandCursor: true }); this.layer.add(hit);
    panel.setData('w', w); panel.setData('h', h); this.paint(item, index === this.selected);
    hit.on('pointerover', () => this.select(index));
    hit.on('pointerdown', () => { sfx.play('click'); action(); });
    panel.setData('hover', hover);
  }
  private paint(item: Item, active: boolean): void {
    const w = item.panel.getData('w') as number | undefined; const h = item.panel.getData('h') as number | undefined;
    if (!w || !h) return;
    item.panel.clear().fillStyle(active ? 0x263e50 : 0x162435).fillRoundedRect(item.x - w / 2, item.y - h / 2, w, h, 14);
    item.panel.lineStyle(active ? 3 : 2, active ? 0x72e0cb : 0x52667c).strokeRoundedRect(item.x - w / 2, item.y - h / 2, w, h, 14);
  }
  private select(index: number): void {
    if (index !== this.selected) sfx.play('hover');
    this.selected = index; this.items.forEach((item, i) => this.paint(item, i === index));
    (this.items[index].panel.getData('hover') as (() => void) | undefined)?.();
  }
}