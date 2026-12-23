import Phaser from 'phaser';
import { CAM_BACK, CAM_HEIGHT, FOV_BASE, FOV_NITRO, MAX_FRAME_DT, MAX_SUBSTEP, VIEW_H, VIEW_W } from '../config';
import { CARS } from '../core/cars';
import { DIFFICULTIES } from '../core/difficulty';
import { clamp, damp } from '../core/math';
import { focalPx, type Camera } from '../core/projection';
import { Race } from '../core/race';
import { THEMES } from '../core/themes';
import { elevationAt, segmentIndexAt } from '../core/track';
import { TRACKS, buildTrack } from '../core/tracks';
import type { Car, CarSpec, InputState, Track } from '../core/types';
import { getWorldAssets } from '../render/assets';
import type { EffectsState } from '../render/effects';
import { WorldRenderer, type CarView } from '../render/worldRenderer';
import { Hud, TIER_COLOURS } from './Hud';
import { t } from './i18n';
import { PauseMenu } from './PauseMenu';
import { readDebugParams } from './debugParams';
import { bindKeys, readKeys, type KeyMap } from './keyboard';

export class RaceScene extends Phaser.Scene {
  private race!: Race;
  private track!: Track;
  private spec!: CarSpec;
  private worldRenderer!: WorldRenderer;
  private texture!: Phaser.Textures.CanvasTexture;
  private keys!: KeyMap;
  private readonly cam: Camera = { x: 0, y: 0, z: 0, depth: 1 };
  private readonly controls: InputState = { steer: 0, throttle: false, brake: false, drift: false, nitro: false };
  private readonly fx: EffectsState = { speed: 0, nitro: false, drifting: false, driftTier: 0, driftDir: 0, flash: 0 };
  private fov = FOV_BASE;
  private skyOffset = 0;
  private timescale = 1;
  private elapsed = 0;
  private lastDt = 0;
  private nitroDebug = false;
  private hud!: Hud;
  private hudCam!: Phaser.Cameras.Scene2D.Camera;
  private worldImage!: Phaser.GameObjects.Image;
  private pauseMenu!: PauseMenu;
  private paused = false;

  create(): void {
    const params = readDebugParams();
    const def = TRACKS[clamp(params.track ?? 0, 0, TRACKS.length - 1)];
    this.track = buildTrack(def);
    if (params.laps !== null) this.track.laps = clamp(params.laps, 1, 9);
    this.spec = CARS[clamp(params.car ?? 0, 0, CARS.length - 1)];
    this.race = new Race({
      track: this.track,
      car: this.spec,
      difficulty: DIFFICULTIES[clamp(params.difficulty ?? 1, 0, DIFFICULTIES.length - 1)],
      seed: 1,
      autopilot: params.autopilot,
    });
    this.timescale = params.timescale;
    this.nitroDebug = params.nitro;
    const texture = this.textures.exists('world')
      ? (this.textures.get('world') as Phaser.Textures.CanvasTexture)
      : this.textures.createCanvas('world', VIEW_W, VIEW_H);
    if (!texture) throw new Error('cannot create canvas texture');
    this.texture = texture;
    this.worldRenderer = new WorldRenderer(texture.getContext(), getWorldAssets(this.track.id));
    this.worldImage = this.add.image(0, 0, 'world').setOrigin(0, 0);
    this.hud = new Hud(this, this.track);
    this.hudCam = this.cameras.add(0, 0, VIEW_W, VIEW_H);
    this.hudCam.ignore(this.worldImage);
    this.cameras.main.ignore(this.hud.objects);
    this.keys = bindKeys(this);
    this.snapCamera();
    this.pauseMenu = new PauseMenu(
      this,
      { title: t('pause.title'), items: [t('pause.resume'), t('pause.restart'), t('pause.quit')] },
      (i) => this.pick(i),
    );
    const onBlur = (): void => {
      if (this.race.state.phase === 'racing' && !this.paused) this.pauseGame();
    };
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.BLUR, onBlur));
    if (import.meta.env.DEV || params.debug) {
      const hook = (window as unknown as { __neon?: Record<string, unknown> }).__neon ?? {};
      hook.scene = this;
      hook.race = this.race;
      (window as unknown as { __neon?: Record<string, unknown> }).__neon = hook;
    }
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, MAX_FRAME_DT) * this.timescale;
    this.lastDt = dt;
    const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
    readKeys(this.keys, this.controls);
    const just = Phaser.Input.Keyboard.JustDown;
    if (just(this.keys.p) || just(this.keys.esc)) {
      if (this.paused) this.resume();
      else this.pauseGame();
    }
    if (this.pauseMenu.handle(this.keys) || this.paused) return;
    for (let i = 0; i < steps; i++) {
      if (this.nitroDebug) this.player.nitro.amount = this.spec.nitroCap;
      this.race.step(dt / steps, this.controls);
    }
    for (const e of this.race.drainEvents()) {
      switch (e.type) {
        case 'countdown':
          this.hud.flash(String(e.value), '#fde047');
          break;
        case 'go':
          this.hud.flash(t('msg.go'), '#4ade80');
          break;
        case 'collision-car':
        case 'collision-scenery':
          this.cameras.main.shake(180, 0.012);
          this.fx.flash = 1;
          break;
        case 'best-lap':
          this.hud.flash(t('msg.bestLap'), '#22d3ee');
          break;
        case 'final-lap':
          this.hud.flash(t('msg.finalLap'), '#ff2a85');
          break;
        case 'drift-boost':
          this.hud.flash(`${t('msg.driftBoost')} ×${e.value}`, TIER_COLOURS[e.value ?? 0]);
          break;
        case 'near-miss':
          this.hud.flash(t('msg.nearMiss'), '#fde047');
          break;
        case 'finish':
          this.hud.flash(t('msg.finish'), '#ffffff');
          break;
        default:
          break;
      }
    }
    this.updateCamera(dt);
    const p = this.player;
    this.elapsed += dt;
    this.fx.speed = p.speed / this.spec.topSpeed;
    this.fx.nitro = p.nitro.active;
    this.fx.drifting = p.drift.active;
    this.fx.driftTier = p.drift.tier;
    this.fx.driftDir = p.drift.dir;
    this.fx.flash = Math.max(0, this.fx.flash - dt * 4);
    this.hud.update(this.race, this.spec, dt);
    this.draw();
  }

  private pauseGame(): void {
    this.paused = true;
    this.pauseMenu.show();
    this.cameras.main.ignore(this.pauseMenu.objects);
  }

  private resume(): void {
    this.paused = false;
    this.pauseMenu.hide();
  }

  private pick(index: number): void {
    if (index === 0) this.resume();
    else if (index === 1 || !this.scene.get('MenuScene')) this.scene.restart();
    else this.scene.start('MenuScene');
  }

  private get player(): Car {
    return this.race.state.cars[0];
  }

  private snapCamera(): void {
    const p = this.player;
    this.cam.z = p.z - CAM_BACK;
    this.cam.x = p.x * 0.9;
    this.cam.y = elevationAt(this.track, this.cam.z) + CAM_HEIGHT;
    this.fov = FOV_BASE;
    this.cam.depth = 1 / Math.tan((this.fov * Math.PI) / 360);
  }

  private updateCamera(dt: number): void {
    const p = this.player;
    this.fov = damp(this.fov, p.nitro.active ? FOV_NITRO : FOV_BASE, 4, dt);
    this.cam.depth = 1 / Math.tan((this.fov * Math.PI) / 360);
    this.cam.z = p.z - CAM_BACK;
    this.cam.x = damp(this.cam.x, p.x * 0.9, 8, dt);
    this.cam.y = damp(this.cam.y, elevationAt(this.track, this.cam.z) + CAM_HEIGHT, 6, dt);
    // The horizon slides against the bend, faster at speed.
    const curve = this.track.segments[segmentIndexAt(this.track, p.z)].curve;
    this.skyOffset += curve * p.speed * dt * 14;
  }

  private draw(): void {
    const cars: CarView[] = this.race.state.cars.map((c) => ({
      id: c.id,
      z: c.z,
      x: c.x,
      model: c.model,
      color: c.color,
      yaw: c.drift.angle + clamp(Math.atan2(c.vx, Math.max(c.speed, 10)) * 1.2, -0.2, 0.2),
    }));
    this.worldRenderer.render(
      {
        track: this.track,
        theme: THEMES[this.track.id],
        backdrop: getWorldAssets(this.track.id).backdrop,
        camera: this.cam,
        focal: focalPx(this.cam.depth),
        skyOffset: this.skyOffset,
        cars,
        playerId: 0,
      },
      this.fx,
      this.lastDt,
      this.elapsed,
    );
    this.texture.refresh();
  }
}
