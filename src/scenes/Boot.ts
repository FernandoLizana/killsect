import Phaser from 'phaser';
import { state } from '../config/matchConfig';
import { preloadArt } from '../assets/art';
import { prepareGangAssets, queueGangAssets } from '../assets/gangSprites';
import { bazooka } from '../weapons/bazooka';
import { gall, eggSac, skip, spit, kick, cocoon, pit, insecticide, flamethrower, wings } from '../weapons/arsenal';
import { WeaponRegistry } from '../weapons/registry';

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload(): void { queueGangAssets(this); }
  create(): void {
    prepareGangAssets(this);
    const weapons = new WeaponRegistry(); [bazooka, gall, eggSac, skip, spit, kick, cocoon, pit, insecticide, flamethrower, wings].forEach((weapon) => weapons.register(weapon));
    this.registry.set('weapons', weapons);
    this.sound.volume = state.settings.volume / 100;
    const firstScene = new URLSearchParams(window.location.search).has('room') ? 'OnlineLobby' : 'Title';
    void preloadArt(this).then(() => this.scene.start(firstScene)).catch(() => this.scene.start(firstScene));
  }
}