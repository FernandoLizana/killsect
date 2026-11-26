import Phaser from 'phaser';
import { Boot } from './scenes/Boot';
import { Title } from './scenes/Title';
import { MainMenu } from './scenes/MainMenu';
import { MatchSetup } from './scenes/MatchSetup';
import { Game } from './scenes/Game';
import { Options } from './scenes/Options';
import { HowToPlay } from './scenes/HowToPlay';
import { Pause } from './scenes/Pause';
import { Score } from './scenes/Score';
import { OnlineLobby } from './scenes/OnlineLobby';
import { Leaderboard } from './scenes/Leaderboard';
import { Controls } from './scenes/Controls';
import { JoystickSetup } from './scenes/JoystickSetup';
import { installDeviceShell } from './ui/deviceShell';
import { registerPwa } from './pwa/register';
import { initializeInstallPrompt } from './pwa/install';
import { NemesisIntro } from './nemesis/NemesisIntro';
import { Training } from './scenes/Training';

initializeInstallPrompt();
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  width: 1920,
  height: 1080,
  backgroundColor: '#080b14',
  render: { maxLights: 8 },
  input: { gamepad: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  dom: { createContainer: true },
  scene: [Boot, Title, MainMenu, MatchSetup, OnlineLobby, Leaderboard, NemesisIntro, Training, Game, Pause, Options, Controls, JoystickSetup, HowToPlay, Score],
});
installDeviceShell(game);
registerPwa(game);