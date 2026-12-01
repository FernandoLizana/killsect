import Phaser from 'phaser';
import { SPECIES_IDS, type SpeciesId } from '../game/species';

interface GangAnimation {
  frames: string[];
  frameRate: number;
  repeat: number;
}

interface GangAnimationData {
  species: Partial<Record<SpeciesId, Record<string, GangAnimation>>>;
}

export function queueGangAssets(scene: Phaser.Scene, speciesIds: readonly SpeciesId[] = SPECIES_IDS): void {
  const warned = new Set<string>();
  scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
    const url = typeof file.url === 'string' ? file.url : '';
    const species = SPECIES_IDS.find((id) => file.key.includes(`hd2d2-${id}`) || url.includes(`/sprites/${id}`));
    const failedAsset = species ?? (file.key === 'hd2d2-anims' ? 'anims' : null);
    if (failedAsset === null || warned.has(failedAsset)) return;
    warned.add(failedAsset);
    console.warn(`Optional HD-2D sprite asset failed to load: ${failedAsset}.`);
  });

  for (const species of speciesIds) {
    if (scene.textures.exists(`hd2d2-${species}`)) continue;
    scene.load.atlas({
      key: `hd2d2-${species}`,
      textureURL: `/assets/hd2d2/sprites/${species}.png`,
      normalMap: `/assets/hd2d2/sprites/${species}_n.png`,
      atlasURL: `/assets/hd2d2/sprites/${species}.json`,
    });
    scene.load.atlas(`hd2d2-${species}-e`, `/assets/hd2d2/sprites/${species}_e.png`, `/assets/hd2d2/sprites/${species}.json`);
  }
  if (!scene.cache.json.exists('hd2d2-anims')) scene.load.json('hd2d2-anims', '/assets/hd2d2/sprites/anims.json');
}

export function prepareGangAssets(scene: Phaser.Scene): void {
  const animationData = scene.cache.json.get('hd2d2-anims') as GangAnimationData | undefined;
  for (const species of SPECIES_IDS) {
    const textureKey = `hd2d2-${species}`;
    if (!scene.textures.exists(textureKey)) continue;
    const texture = scene.textures.get(textureKey);
    texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    const emissiveKey = `${textureKey}-e`;
    if (scene.textures.exists(emissiveKey)) scene.textures.get(emissiveKey).setFilter(Phaser.Textures.FilterMode.NEAREST);
    const animations = animationData?.species[species];
    if (!animations) continue;
    const frameNames = new Set(texture.getFrameNames());
    for (const [key, animation] of Object.entries(animations)) {
      if (scene.anims.exists(key) || !animation.frames.every((frame) => frameNames.has(frame))) continue;
      scene.anims.create({
        key,
        frames: animation.frames.map((frame) => ({ key: textureKey, frame })),
        frameRate: animation.frameRate,
        repeat: animation.repeat,
      });
    }
    const jump = animations[`${species}-jump`];
    const hoverFrame = jump?.frames[2];
    const hoverKey = `${species}-hover`;
    if (hoverFrame && frameNames.has(hoverFrame) && !scene.anims.exists(hoverKey)) {
      scene.anims.create({ key: hoverKey, frames: [{ key: textureKey, frame: hoverFrame }], frameRate: jump.frameRate, repeat: -1 });
    }
  }
}

export function hasGang(scene: Phaser.Scene, species: SpeciesId): boolean {
  return scene.textures.exists(`hd2d2-${species}`) && scene.anims.exists(`${species}-idle`);
}