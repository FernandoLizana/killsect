import type Phaser from 'phaser';
import { MatchSetup } from './MatchSetup';
import { Game } from './Game';
import { Options } from './Options';
import { HowToPlay } from './HowToPlay';
import { Pause } from './Pause';
import { Score } from './Score';
import { OnlineLobby } from './OnlineLobby';
import { Leaderboard } from './Leaderboard';
import { Controls } from './Controls';
import { JoystickSetup } from './JoystickSetup';
import { NemesisIntro } from '../nemesis/NemesisIntro';
import { Training } from './Training';
import { MatchLoading } from './MatchLoading';

export function registerLazyScenes(game: Phaser.Game): void {
  for (const scene of [MatchSetup, OnlineLobby, Leaderboard, NemesisIntro, Training, Game, MatchLoading, Pause, Options, Controls, JoystickSetup, HowToPlay, Score]) {
    const instance = new scene();
    game.scene.add(instance.sys.settings.key!, instance);
  }
}