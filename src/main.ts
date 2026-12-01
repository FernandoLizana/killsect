import Phaser from 'phaser';
import { Boot } from './scenes/Boot';
import { Title } from './scenes/Title';
import { MainMenu } from './scenes/MainMenu';
import { installDeviceShell } from './ui/deviceShell';
import { registerPwa } from './pwa/register';
import { initializeInstallPrompt } from './pwa/install';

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
  scene: [Boot, Title, MainMenu],
});
installDeviceShell(game);
registerPwa(game);