import Phaser from 'phaser';
import { state } from '../config/matchConfig';
import { preloadArt } from '../assets/art';
import { bazooka } from '../weapons/bazooka';
import { WeaponRegistry } from '../weapons/registry';

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  create(): void {
    const weapons = new WeaponRegistry(); weapons.register(bazooka);
    this.registry.set('weapons', weapons);
    this.sound.volume = state.settings.volume / 100;
    void preloadArt(this).then(() => this.scene.start('Title')).catch(() => this.scene.start('Title'));
  }
}