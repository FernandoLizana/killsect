import Phaser from 'phaser';
import { hd2d2Scenes, type Hd2d2SceneId } from './hd2d2Scenes';

export class PostFx {
  private high: boolean;
  private readonly webgl: boolean;
  private reducedMotion = false;
  private enabled = true;
  private heatEffects = true;
  private displacement: Phaser.FX.Displacement | null = null;
  private heatCanvas: Phaser.Textures.CanvasTexture | null = null;
  private heatImage: HTMLImageElement | null = null;
  private heatOffset = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly sceneId: Hd2d2SceneId,
    private readonly mainCamera: Phaser.Cameras.Scene2D.Camera,
    private readonly backgroundCamera: Phaser.Cameras.Scene2D.Camera,
    high: boolean,
    reducedMotion = false,
    enabled = true,
    heatEffects = true,
  ) {
    this.webgl = scene.game.renderer.type === Phaser.WEBGL;
    this.high = high;
    this.reducedMotion = reducedMotion;
    this.enabled = enabled;
    this.heatEffects = heatEffects;
    this.apply();
  }

  setQuality(high: boolean): void {
    this.configure({ high });
  }

  setReducedMotion(reduced: boolean): void {
    this.configure({ reducedMotion: reduced });
  }

  configure(options: { high?: boolean; reducedMotion?: boolean; enabled?: boolean; heatEffects?: boolean }): void {
    const changed = (options.high !== undefined && options.high !== this.high) ||
      (options.reducedMotion !== undefined && options.reducedMotion !== this.reducedMotion) ||
      (options.enabled !== undefined && options.enabled !== this.enabled) ||
      (options.heatEffects !== undefined && options.heatEffects !== this.heatEffects);
    if (!changed) return;
    if (options.high !== undefined) this.high = options.high;
    if (options.reducedMotion !== undefined) this.reducedMotion = options.reducedMotion;
    if (options.enabled !== undefined) this.enabled = options.enabled;
    if (options.heatEffects !== undefined) this.heatEffects = options.heatEffects;
    this.apply();
  }

  update(delta: number): void {
    if (!this.high || this.reducedMotion || !this.displacement || !this.heatCanvas || !this.heatImage) return;
    this.heatOffset = (this.heatOffset + delta * 0.012) % 128;
    this.drawHeatMap();
  }

  private drawHeatMap(): void {
    if (!this.heatCanvas || !this.heatImage) return;
    const context = this.heatCanvas.getContext();
    context.clearRect(0, 0, 128, 128);
    context.drawImage(this.heatImage, 0, this.heatOffset, 128, 128);
    context.drawImage(this.heatImage, 0, this.heatOffset - 128, 128, 128);
    this.heatCanvas.refresh();
  }

  private apply(): void {
    if (!this.webgl) return;
    const data = hd2d2Scenes[this.sceneId];
    this.displacement = null;
    for (const [camera, isMain] of [[this.mainCamera, true], [this.backgroundCamera, false]] as const) {
      try {
        camera.resetPostPipeline();
        if (!this.enabled) continue;
        camera.initPostPipeline();
        if (this.high) this.applyGrade(camera, data.grade);
        if (isMain) camera.postFX.addVignette(0.5, 0.5, 0.82, data.grade.vignette);
        if (this.high && isMain) {
          camera.postFX.addBloom(data.bloom.color, 1, 1, data.bloom.blur, data.bloom.strength, data.bloom.steps);
        }
        if (this.high && !isMain) {
          if (this.sceneId === 'moss' || this.sceneId === 'frost') {
            camera.postFX.addBloom(data.bloom.color, 1, 1, data.bloom.blur, data.bloom.strength * 0.7, data.bloom.steps);
          }
          camera.postFX.addTiltShift(0.18, 0.16, 0.2, 1, 0.45, 0.24);
          if (this.sceneId === 'dust' && this.heatEffects && !this.reducedMotion) this.addHeatDisplacement(camera);
        }
      } catch {
        try { camera.resetPostPipeline(); } catch { /* Keep the unfiltered camera if FX setup fails. */ }
      }
    }
  }

  private addHeatDisplacement(camera: Phaser.Cameras.Scene2D.Camera): void {
    const sourceKey = 'hd2d2-common-heat-noise';
    if (!this.scene.textures.exists(sourceKey)) return;
    const canvasKey = 'hd2d2-common-heat-noise-scroll';
    if (!this.heatImage) this.heatImage = this.scene.textures.get(sourceKey).getSourceImage() as HTMLImageElement;
    if (!this.heatCanvas) {
      this.heatCanvas = this.scene.textures.exists(canvasKey)
        ? this.scene.textures.get(canvasKey) as Phaser.Textures.CanvasTexture
        : this.scene.textures.createCanvas(canvasKey, 128, 128);
    }
    if (!this.heatCanvas || !this.heatImage) return;
    this.drawHeatMap();
    this.displacement = camera.postFX.addDisplacement(canvasKey, 0.0035, 0.0035);
  }

  private applyGrade(camera: Phaser.Cameras.Scene2D.Camera, grade: typeof hd2d2Scenes[Hd2d2SceneId]['grade']): void {
    const matrix = camera.postFX.addColorMatrix();
    matrix.reset().saturate(grade.saturate, true).contrast(grade.contrast, true);
    const brightness = grade.brightness * 255;
    matrix.multiply([
      1, 0, 0, 0, brightness,
      0, 1, 0, 0, brightness,
      0, 0, 1, 0, brightness,
      0, 0, 0, 1, 0,
    ], true);
    const shadow = [grade.shadowTint >> 16 & 0xff, grade.shadowTint >> 8 & 0xff, grade.shadowTint & 0xff];
    const highlight = [grade.highlightTint >> 16 & 0xff, grade.highlightTint >> 8 & 0xff, grade.highlightTint & 0xff];
    const factors = shadow.map((channel, index) => 1 + (((channel + highlight[index]!) / 510) - 0.5) * grade.tintMix);
    const offsets = shadow.map((channel, index) => (highlight[index]! - channel) * grade.tintMix * 0.012);
    matrix.multiply([
      factors[0]!, 0, 0, 0, offsets[0]!,
      0, factors[1]!, 0, 0, offsets[1]!,
      0, 0, factors[2]!, 0, offsets[2]!,
      0, 0, 0, 1, 0,
    ], true);
  }
}