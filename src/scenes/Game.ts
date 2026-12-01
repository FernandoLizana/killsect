import Phaser from 'phaser';
import { applyFpsLimit, effectiveQuality, saveSettings, state, teamDefaults, type MatchConfig, type PlanetPreset } from '../config/matchConfig';
import { applySchemeToMatch, sanitizeScheme } from '../config/scheme';
import { artKey, type ArtKey } from '../assets/art';
import { t, type TextKey } from '../i18n';
import { baseRadius, surfaceRadius } from '../planet';
import { TerrainBitmap } from '../terrain/TerrainBitmap';
import { TerrainWorld, type FlatWorldState, type TerrainCarve } from '../terrain/TerrainWorld';
import { flatBendOffset } from '../terrain/flat';
import { getLevelDef, playlistLevelId } from '../levels/registry';
import type { LevelDef } from '../levels/LevelDef';
import { dueMotions, type LevelMotionState } from '../levels/motion';
import { ProjectileSystem, type ProjectileSnapshot } from '../weapons/projectile-system';
import { WeaponRegistry } from '../weapons/registry';
import type { Vec2, WeaponDef } from '../weapons/types';
import { TurnManager, type TurnManagerSnapshot } from '../game/TurnManager';
import { stateHash, type InputState, type TurnAction } from '../game/TurnAction';
import { presets } from '../terrain/presets';
import { sfx } from '../audio/Sfx';
import type { WeaponSoundEvent } from '../audio/weaponSounds';
import { createInsect, createTombstone, drawInsectView, updateHeldWeaponView, type InsectActor } from '../game/Insect';
import { findSurface, stepInsect } from '../game/InsectPhysics';
import { getSpeciesDef } from '../game/species';
import { InputSource, ReplayInputSource, type KeyBindings, type InputProvider } from '../game/InputSource';
import { PlagaInput } from '../ai/PlagaInput';
import { PlagaPlanner } from '../ai/planner';
import { previewShot } from '../ai/shotPreview';
import { actions, bindingsFor, codeKeyCode, type Action } from '../input/bindings';
import { weaponCategories } from '../input/weaponCategories';
import { copyPadSnapshot, createPadSnapshot, livePads, padActionDown, padBindingsFor, padInUse, readJoystickProfiles, readStandardPad, type PadSnapshot } from '../input/gamepad';
import { claimJoystickPrompt, deviceProfileKey, joystickLabel, markLastUsedDevice } from '../input/joystick';
import { MatchFlow, type FlowEvent, type MatchModeSnapshot } from '../game/MatchFlow';
import { CameraRig, type CameraFrame } from '../game/CameraRig';
import { Hud } from '../ui/Hud';
import { WeaponMenu } from '../ui/WeaponMenu';
import { createControlsHelp, deviceActionGlyph, formatKeyCode } from '../ui/ControlsHelp';
import { Particles } from '../fx/Particles';
import { InsectGoo } from '../fx/InsectGoo';
import { WeaponFx } from '../fx/weaponFx';
import { viewRandom } from '../fx/viewRandom';
import { LightRig } from '../fx/LightRig';
import { BlobShadows } from '../fx/BlobShadows';
import { Backdrop } from '../fx/Backdrop';
import { biomeForLevel, resolveBiomeForLevel } from '../fx/biomes';
import { weatherForBiome } from '../fx/biomeWeather';
import { prepareBiomeAssets } from '../fx/biomeDerive';
import { SurfaceProps } from '../fx/SurfaceProps';
import { PostFx } from '../fx/PostFx';
import { isTouchDevice } from '../ui/device';
import { textStyle } from '../ui/theme';
import { accessibleTextSize, shakeScale, teamDisplayColor, teamPatternMark } from '../ui/accessibility';
import { matchRandom } from '../game/Random';
import { WorldObjects, type WorldObjectsSnapshot } from '../game/WorldObjects';
import { createBiomeHazards, type BiomeHazardState } from '../game/BiomeHazards';
import { hitscan } from '../weapons/hitscan';
import { meleeContains } from '../weapons/melee';
import { SimParticles, type SimParticle } from '../sim/SimParticles';
import { applyBurn, applyChill, applyOil, applyPoison, applyWet, tickStatus, type Status } from '../sim/Status';
import { OnlineApiError, onlineRequest, type OnlineStartPayload } from '../online/api';
import { ACCESSORY_IDS, EMBLEM_ICONS, TEAM_TRIMS, TOMBSTONE_IDS, VOICE_IDS, profileState, teamFromPayload, type TeamProfile } from '../profile/playerProfile';
import { createMatchStats, insectMatchStats, recordMatchDamage, recordMatchKill, recordMatchTurn, registerMatchShot, type TeamMatchStats } from '../game/matchStats';
import { nemesisDefinitions, nemesisProfile, recordNemesisResult, sanitizeNemesisMatch, type NemesisWeaponCategory } from '../nemesis/nemesis';
import { selectNemesisTaunt, type NemesisTauntEvent } from '../nemesis/taunts';
import { selectFactionBark } from '../profile/factions';
import type { ScoreEntry } from './Score';

const WIDTH = 1920;
const HEIGHT = 1080;
const CENTER = new Phaser.Math.Vector2(WIDTH / 2, HEIGHT / 2);
const WORLD_HALF = 1600;
const WALK_SPEED = 220;
const JUMP_SPEED = 420;
const STEP = 1 / 120;
const SILK_LINE_MAX_LENGTH = 360;
const RALLY_RADIUS = 180;
const RALLY_HEAL = 8;
const barkKeys: Record<string, TextKey> = {
  bazooka: 'barkBazooka', gall_grenade: 'barkGall', egg_sac: 'barkEgg', skip: 'barkSkip', formic_spit: 'barkSpit',
  hopper_kick: 'barkKick', blast_cocoon: 'barkCocoon', antlion_pit: 'barkPit', insecticide: 'barkInsecticide',
  flamethrower: 'barkFlamethrower', wings: 'barkWings',
};

type Actor = InsectActor;
type SilkLineState = { anchor: Vec2; length: number; attached: boolean };
type Star = { x: number; y: number; radius: number; alpha: number; twinkle: boolean; phase: number };
type StarLayer = { graphics: Phaser.GameObjects.Graphics; stars: Star[] };
type WorldObjectView = { image: Phaser.GameObjects.Image; x: number; y: number; up: Vec2; falling: boolean; invalidated: boolean };
type Replay = { actions: TurnAction[]; failed: boolean; ticks: number };
type OnlineSnapshot = {
  seq: number; hash: string;
  actors: { id: string; position: Vec2; velocity: Vec2; hp: number; aimAngle: number; grounded: boolean; planetIndex: number; localUp: Vec2; deadAt: number | null; waitingToRespawn?: boolean; spawnShield?: boolean }[];
  turnManager: TurnManagerSnapshot;
  flow: { round: number; scores: number[]; matchMs: number; roundMs: number; turnMs: number; shotMs: number; settledMs: number; endWaitMs: number; killRepeatAvailable: boolean; killRepeatSpent: boolean; repeatShotActive: boolean; modeState?: MatchModeSnapshot };
  carves: TerrainCarve[];
  statuses: Record<string, Status>;
  inventory: Record<string, { ammo: number | 'infinite'; delay: number }>[];
  wind: Vec2; drag?: number; simParticles: (SimParticle | null)[]; worldObjects: WorldObjectsSnapshot; projectiles: ProjectileSnapshot;
  sprayHits: Record<string, Record<string, number>>; fireCooldown: Record<string, number>;
  scorches: { pos: Vec2; team: number }[]; wingEnergy: number; wingActive: boolean; silkLines?: Record<string, SilkLineState>;
  silkAmmo?: (number | 'infinite')[]; rallyUsed?: boolean; rallyHeld?: boolean; sprayMs: number; emitted: number;
  simTicks: number; tick: number; hitStop: number; charging: boolean; chargeMs: number; fireHeld: boolean; jumpHeld: boolean; backflipHeld?: boolean;
  shotCount: number;
  currentAction: TurnAction;
  matchStats?: TeamMatchStats[];
  damageSources?: Record<string, number>;
  damageActorSources?: Record<string, string>;
  actorKills?: Record<string, number>;
  statusSources?: Record<string, number>;
  statusActorSources?: Record<string, string>;
  suddenDeathStarted: boolean; worldHalf: number; flatWaterLevel?: number; levelMotion?: LevelMotionState; biomeHazards?: BiomeHazardState[];
};
type PendingSnapshot = { seq: number; hash: string; state: OnlineSnapshot };
export class Game extends Phaser.Scene {
  private match!: MatchConfig;
  private level!: LevelDef;
  private activeBiome!: ReturnType<typeof biomeForLevel>;
  private levelMotion: LevelMotionState = { turn: -1, steps: [], offsets: [], acidRadius: 0 };
  private motionWarning!: Phaser.GameObjects.Text;
  private respawnSamples: { point: Vec2; up: Vec2; planetIndex: number }[] = [];
  private schemeSurfaceSamples: { point: Vec2; up: Vec2 }[][] = [];
  private roundSeedBase = 0;
  private playlistOffset = 0;
  private playlistAnchorId = '';
  private terrain!: TerrainWorld;
  private hint!: Phaser.GameObjects.Text;
  private controlsHelp!: Phaser.GameObjects.Container;
  private controlsHelpVisible = false;
  private controlsEditorOpen = false;
  private capturedMatchKeyCodes: number[] = [];
  private padSnapshot: PadSnapshot = createPadSnapshot();
  private previousPad: PadSnapshot = createPadSnapshot();
  private padDevices = new Set<number>();
  private sparePadDevices = new Set<number>();
  private joystickDevices = new Set<string>();
  private spareJoystickDevices = new Set<string>();
  private polledGamepads: readonly (Gamepad | null)[] = [];
  private joystickWizardOpen = false;
  private lastInputPad = false;
  private lastInputDeviceKey = '';
  private readonly onUncalibratedJoystick = (key: string): void => {
    if (!claimJoystickPrompt(key)) return;
    const id = key.slice(key.indexOf('|') + 1);
    this.showPadToast(`${t('joystick')} ${joystickLabel(id)} · ${t('joystickNeedsCalibration')}`, () => this.scene.launch('JoystickSetup', { caller: 'Game' }));
  };
  private inputSource!: InputProvider;
  private liveInput!: InputSource;
  private liveKeys!: KeyBindings;
  private replay: Replay | null = null;
  private replaySession = false;
  private jumpHeld = false;
  private backflipHeld = false;
  private weapon!: WeaponDef;
  private weapons!: WeaponRegistry;
  private weaponMenu!: WeaponMenu;
  private weaponToast: Phaser.GameObjects.Container | null = null;
  private inventory: Record<string, { ammo: number | 'infinite'; delay: number }>[] = [];
  private pendingWeapon: string | null = null;
  private uiPointer = false;
  private menuInputLatch = false;
  private fuseMs = 3000;
  private bounceMode: 'low' | 'high' = 'low';
  private pendingSkip = false;
  private carriedInventory: Record<string, { ammo: number | 'infinite'; delay: number }>[] | null = null;
  private turnRandom: () => number = () => 0;
  private shotCount = 0;
  private scorches: { pos: Vec2; team: number }[] = [];
  private projectiles!: ProjectileSystem;
  private impactProjectileId: string | null = null;
  private splitShotByOwner: Record<string, string> = {};
  private lightRig!: LightRig;
  private shadowRig!: BlobShadows;
  private objects = new WorldObjects();
  private biomeHazards: BiomeHazardState[] = [];
  private readonly objectViews = new Map<number, WorldObjectView>();
  private simParticles = new SimParticles();
  private statuses: Record<string, Status> = {};
  private wind: Vec2 = { x: 0, y: 0 };
  private weatherDrag = 0;
  private sprayMs = -1;
  private emitted = 0;
  private sprayHits: Record<string, Record<string, number>> = {};
  private fireCooldown: Record<string, number> = {};
  private readonly sprayWeaponByTurn = new Map<number, 'insecticide' | 'flamethrower'>();
  private sprayImpactAt = Number.NEGATIVE_INFINITY;
  private wingEnergy = 0;
  private wingActive = false;
  private silkLines: Record<string, SilkLineState> = {};
  private silkTrackedAction = false;
  private rallyUsed = false;
  private rallyHeld = false;
  private touchFly = false;
  private touchWalk = 0;
  private touchFire = false;
  private touchUi = false;
  private touchUiCreated = false;
  private autoTouchActivated = false;
  private touchUiLayer: Phaser.GameObjects.Container | null = null;
  private wingLabel!: Phaser.GameObjects.Text;
  private hazardGraphics!: Phaser.GameObjects.Graphics;
  private weaponGraphics!: Phaser.GameObjects.Graphics;
  private charging = false;
  private cancelCharge = false;
  private fireHeld = false;
  private toggleChargeHeld = false;
  private toggleFireDown = false;
  private chargeMs = 0;
  private walkDirection = 0;
  private trailBuffer = Array.from({ length: 512 }, () => ({ x: 0, y: 0, life: 0 }));
  private trailStart = 0;
  private trailCount = 0;
  private readonly glowSources: Vec2[] = [];
  private pendingTurnBanner: string | null = null;
  private pendingRoundBanner: { title: string; outcome: FlowEvent } | null = null;
  private pendingDamageNumbers: { x: number; y: number; amount: number }[] = [];
  private pendingDeaths: Actor[] = [];
  private pendingFlashes: Actor[] = [];
  private actors: Actor[] = [];
  private voiceHp = new Map<string, number>();
  private voiceTurnId: string | null = null;
  private voiceShotActorId: string | null = null;
  private voiceShotHit = false;
  private voiceActionTurn = -1;
  private barkAction: TurnAction | null = null;
  private barkSelectCount = 0;
  private barkFireSeen = false;
  private barkTurn = -1;
  private barkUntil = 0;
  private barkBubble!: Phaser.GameObjects.Text;
  private nemesisStartTauntShown = false;
  private nemesisTauntTurn = -1;
  private nemesisMemoryUpdated = false;
  private nemesisBubbleActorId: string | null = null;
  private gangObservedAction: TurnAction | null = null;
  private gangObservedShotCount = 0;
  private gangVictoryTeam = -1;
  private turns!: TurnManager;
  private flow!: MatchFlow;
  private hud!: Hud;
  private cameraRig!: CameraRig;
  private backgroundCamera!: Phaser.Cameras.Scene2D.Camera;
  private particles!: Particles;
  private goo!: InsectGoo;
  private weaponFx!: WeaponFx;
  private scores: number[] = [0, 0];
  private matchStats: TeamMatchStats[] = [];
  private damageSources: Record<string, number> = {};
  private damageActorSources: Record<string, string> = {};
  private actorKills: Record<string, number> = {};
  private statusSources: Record<string, number> = {};
  private statusActorSources: Record<string, string> = {};
  private round = 1;
  private matchMs = 0;
  private ending = false;
  private matchEndHandled = false;
  private suddenDeathStarted = false;
  private worldHalf = WORLD_HALF;
  private handoffBanner!: Phaser.GameObjects.Text;
  private atmosphereGraphics!: Phaser.GameObjects.Graphics;
  private waterGraphics: Phaser.GameObjects.Graphics | null = null;
  private waterCameraX = Number.NaN;
  private waterCameraY = Number.NaN;
  private waterCameraZoom = Number.NaN;
  private roundMs = 0;
  private worldLayer!: Phaser.GameObjects.Layer;
  private uiLayer!: Phaser.GameObjects.Layer;
  private hitStop = 0;
  private footstepAt = 0;
  private frameAccumulator = 0;
  private guardianClock = 0;
  private guardianIgnoreUntil = Number.POSITIVE_INFINITY;
  private guardianSamples: { at: number; ms: number }[] = [];
  private guardianLastCheck = 0;
  private lowFpsMs = 0;
  private autoQualityDowngraded = false;
  private perfEnabled = false;
  private perfOverlay: Phaser.GameObjects.Text | null = null;
  private perfClock = 0;
  private perfLastUpdate = 0;
  private perfSamples: { at: number; ms: number }[] = [];
  private tick = 0;
  private simTicks = 0;
  private actions: TurnAction[] = [];
  private action!: TurnAction;
  private starLayers: StarLayer[] = [];
  private backdrop!: Backdrop;
  private postFx!: PostFx;
  private surfaceProps!: SurfaceProps;
  private readonly legacyBackdropObjects: (Phaser.GameObjects.Graphics | Phaser.GameObjects.Image)[] = [];
  private online = false;
  private onlineRoomCode = '';
  private onlineStart: OnlineStartPayload | null = null;
  private onlinePlayerId = '';
  private onlinePlayerToken = '';
  private onlineTeam = 0;
  private onlineForfeitSeqs = new Map<number, number>();
  private onlineLastSeq = -1;
  private onlineReplayAction: TurnAction | null = null;
  private pendingOnlineActions: TurnAction[] = [];
  private pendingOnlineSnapshots: PendingSnapshot[] = [];
  private onlinePollTimer = 0;
  private onlineGeneration = 0;
  private onlinePolling = false;
  private onlinePosting = false;
  private onlineStatus!: Phaser.GameObjects.Text;
  private onlineExitButton!: Phaser.GameObjects.Text;
  private onlineConfirmText!: Phaser.GameObjects.Text;
  private onlineConfirmButton!: Phaser.GameObjects.Text;
  private onlineCancelButton!: Phaser.GameObjects.Text;
  private onlineExitConfirm = false;
  private onlineNotice = '';
  private onlineDesyncText!: Phaser.GameObjects.Text;
  private onlineDisconnectTitle!: Phaser.GameObjects.Text;
  private onlineWinButton!: Phaser.GameObjects.Text;
  private onlineDisconnectButton!: Phaser.GameObjects.Text;
  private onlineRecoverySeq: number | null = null;
  private onlineRecoveryDeadline = 0;
  private onlineSnapshotAppliedSeq = -1;
  private onlineRemoteWaitSince = 0;
  private onlineDisconnected = false;
  private warnedUnknownWeapons = new Set<string>();
  private onlineSnapshotPosting = false;
  private onlineResultHandled = false;
  private onlineClaiming = false;
  private onlineServerEnded = false;
  private pendingOnlineTerminal: FlowEvent | null = null;
  private onlineRecoveryNeedsNextAction = false;
  private sceneReady = false;
  private creationGeneration = 0;
  private gravityAt = (pos: Vec2): Vec2 => this.terrain.gravityAt(pos);
  private get roundSeed(): number { return this.roundSeedBase + (this.round - 1) * 7919; }

  constructor() {
    super('Game');
  }

  init(data: { match?: MatchConfig; scheme?: unknown; scores?: number[]; round?: number; playlistOffset?: number; playlistAnchorId?: string; matchMs?: number; roundMs?: number; worldHalf?: number; suddenDeathStarted?: boolean; inventory?: Record<string, { ammo: number | 'infinite'; delay: number }>[]; actions?: TurnAction[]; replay?: Replay; replaySession?: boolean; stats?: TeamMatchStats[]; online?: boolean; roomCode?: string; playerToken?: string; playerId?: string; startPayload?: OnlineStartPayload; pendingOnlineActions?: TurnAction[]; pendingOnlineSnapshots?: PendingSnapshot[]; performanceLow?: boolean }): void {
    this.sceneReady = false;
    this.creationGeneration++;
    this.onlineGeneration++;
    this.match = structuredClone(data.match ?? state.match);
    const nemesis = sanitizeNemesisMatch(this.match.nemesis);
    if (nemesis) this.match.nemesis = nemesis; else delete this.match.nemesis;
    if (!['classic', 'deathmatch', 'ffa'].includes(this.match.mode)) this.match.mode = 'classic';
    if (![5, 10, 15].includes(this.match.killTarget)) this.match.killTarget = 10;
    this.match.teams = this.match.mode === 'classic' ? this.match.teams.slice(0, 2) : this.match.teams.slice(0, 4);
    if (this.match.mode === 'ffa' && this.match.teams.length < 3) {
      const teams = this.match.teams.slice(0, 2);
      teams.push(...teamDefaults.slice(teams.length, 2).map((team) => structuredClone(team)));
      this.match.mode = 'classic'; this.match.teams = teams;
    }
    if (data.online === true) {
      this.match.teams.forEach((team) => { team.controller = 'human'; });
    }
    this.match.scheme = sanitizeScheme(data.scheme ?? this.match.scheme ?? state.scheme);
    applySchemeToMatch(this.match, this.match.scheme);
    this.online = data.online === true; this.onlineRoomCode = data.roomCode ?? ''; this.onlineStart = data.startPayload ?? null;
    this.match.playlist = this.onlineStart?.playlist ?? this.match.playlist;
    this.round = data.round ?? 1; this.playlistOffset = data.playlistOffset ?? 0;
    this.roundSeedBase = this.onlineStart?.roundSeed ?? this.match.planetSeed;
    this.playlistAnchorId = data.playlistAnchorId ?? this.onlineStart?.levelId ?? this.match.levelId;
    this.match.levelId = this.match.playlist
      ? playlistLevelId(this.roundSeedBase, this.round + this.playlistOffset, this.playlistAnchorId)
      : this.onlineStart?.levelId ?? this.match.levelId;
    this.level = getLevelDef(this.match.levelId);
    this.activeBiome = resolveBiomeForLevel(this.level, this.match.scheme.biome, this.match.planetSeed);
    this.match.planetPreset = this.level.planets[0]?.preset ?? this.match.planetPreset;
    this.onlinePlayerId = data.playerId ?? ''; this.onlinePlayerToken = data.playerToken ?? (this.online ? sessionStorage.getItem('killsect.online.token') ?? '' : '');
    this.onlineTeam = this.onlineStart?.roster.find((player) => player.id === this.onlinePlayerId)?.team ?? this.onlineStart?.roster.findIndex((player) => player.id === this.onlinePlayerId) ?? 0;
    this.scores = data.scores ?? this.match.teams.map(() => 0); this.matchMs = data.matchMs ?? 0; this.roundMs = data.roundMs ?? 0; this.ending = false; this.matchEndHandled = false;
    this.worldHalf = data.worldHalf ?? this.level.worldHalf ?? WORLD_HALF; this.suddenDeathStarted = data.suddenDeathStarted ?? false;
    this.carriedInventory = data.inventory ? structuredClone(data.inventory) : null;
    this.matchStats = createMatchStats(this.match.teams.length, data.stats ?? []);
    this.damageSources = {}; this.damageActorSources = {}; this.actorKills = {}; this.statusSources = {}; this.statusActorSources = {};
    this.jumpHeld = false; this.backflipHeld = false;
    this.menuInputLatch = false;
    this.charging = false; this.fireHeld = true; this.cancelCharge = false; this.toggleChargeHeld = false; this.toggleFireDown = false;
    this.chargeMs = 0; this.starLayers = []; this.waterGraphics = null;
    this.waterCameraX = Number.NaN; this.waterCameraY = Number.NaN; this.waterCameraZoom = Number.NaN;
    this.actors = []; this.biomeHazards = []; this.respawnSamples = []; this.hitStop = 0; this.pendingTurnBanner = null; this.pendingRoundBanner = null;
    this.levelMotion = { turn: -1, steps: (this.level.motion ?? []).map(() => 0), offsets: this.level.planets.map(() => ({ x: 0, y: 0 })), acidRadius: 0 };
    this.pendingDamageNumbers = []; this.pendingDeaths = []; this.pendingFlashes = [];
    this.frameAccumulator = 0; this.tick = 0; this.simTicks = 0; this.actions = data.actions ?? [];
    this.onlineForfeitSeqs = new Map((this.onlineStart?.roster ?? []).flatMap((player) =>
      player.team !== undefined && player.forfeitedAtSeq !== undefined ? [[player.team, player.forfeitedAtSeq] as const] : []));
    this.onlineLastSeq = this.actions.length - 1; this.onlineReplayAction = null; this.pendingOnlineActions = data.pendingOnlineActions ?? [];
    this.pendingOnlineSnapshots = data.pendingOnlineSnapshots ?? [];
    this.onlinePolling = false; this.onlinePosting = false; this.onlineExitConfirm = false;
    this.onlineNotice = '';
    this.onlineRecoverySeq = null; this.onlineRecoveryDeadline = 0; this.onlineSnapshotAppliedSeq = -1;
    this.onlineRemoteWaitSince = 0; this.onlineDisconnected = false; this.onlineSnapshotPosting = false;
    this.onlineResultHandled = false; this.onlineClaiming = false;
    this.onlineServerEnded = false;
    this.pendingOnlineTerminal = null;
    this.onlineRecoveryNeedsNextAction = false;
    this.autoQualityDowngraded = state.settings.quality === 'auto' && (data.performanceLow === true ||
      (state.settings.graphicsPreset === 'auto' && isTouchDevice() && effectiveQuality(this.game) === 'low'));
    this.guardianClock = 0; this.guardianIgnoreUntil = Number.POSITIVE_INFINITY; this.guardianSamples = []; this.guardianLastCheck = 0; this.lowFpsMs = 0;
    this.perfOverlay = null; this.perfClock = 0; this.perfLastUpdate = 0; this.perfSamples = [];
    this.trailStart = 0; this.trailCount = 0; this.glowSources.length = 0;
    this.replay = data.replay ?? null;
    this.replaySession = this.replay !== null || data.replaySession === true;
    this.objects = new WorldObjects();
    this.clearObjectViews();
    this.simParticles = new SimParticles(); this.statuses = {}; this.sprayHits = {}; this.fireCooldown = {}; this.sprayMs = -1;
    this.sprayWeaponByTurn.clear(); this.sprayImpactAt = Number.NEGATIVE_INFINITY;
    this.wingEnergy = 0; this.wingActive = false; this.silkLines = {}; this.silkTrackedAction = false;
    this.rallyUsed = false; this.rallyHeld = false;
    this.touchFly = false; this.touchWalk = 0; this.touchFire = false;
    this.touchUi = false; this.touchUiCreated = false; this.autoTouchActivated = false; this.touchUiLayer = null;
    this.voiceHp.clear(); this.voiceTurnId = null; this.voiceShotActorId = null; this.voiceShotHit = false; this.voiceActionTurn = -1;
    this.barkAction = null; this.barkSelectCount = 0; this.barkFireSeen = false; this.barkTurn = -1; this.barkUntil = 0;
    this.nemesisStartTauntShown = false; this.nemesisTauntTurn = -1; this.nemesisMemoryUpdated = false; this.nemesisBubbleActorId = null;
    this.gangObservedAction = null; this.gangObservedShotCount = 0; this.gangVictoryTeam = -1;
    this.scorches = [];
    this.pendingWeapon = null; this.uiPointer = false; this.fuseMs = 3000; this.bounceMode = 'low'; this.pendingSkip = false;
    this.registry.set('turnActions', this.actions);
  }

  create(): void {
    const generation = this.creationGeneration;
    this.cameras.main.fadeOut(0);
    this.events.once('shutdown', () => { this.creationGeneration++; this.sceneReady = false; });
    void this.createMatchScene(generation);
  }

  private async createMatchScene(generation: number): Promise<void> {
    const biome = this.activeBiome;
    await prepareBiomeAssets(this, biome, effectiveQuality(this.game) === 'high' && !this.autoQualityDowngraded);
    if (generation !== this.creationGeneration) return;
    sfx.setMusic('game'); sfx.stopAllWeaponFlights(); sfx.setReplayMuted(this.replay !== null); sfx.setAmbience(biome.ambientSound, biome.ambientAccent); this.footstepAt = 0;
    this.events.once('shutdown', () => { sfx.stopAllWeaponFlights(); sfx.setAmbience(null); sfx.setReplayMuted(false); });
    this.legacyBackdropObjects.length = 0;
    this.worldLayer = this.add.layer();
    this.barkBubble = this.add.text(0, 0, '', { ...textStyle(18, { color: '#172132' }), backgroundColor: '#fff2d6', padding: { x: 8, y: 5 }, align: 'center' }).setOrigin(0.5, 1).setDepth(10000).setVisible(false);
    this.worldLayer.add(this.barkBubble);
    this.uiLayer = this.add.layer();
    const nebula = this.add.graphics();
    const nebulaColor = this.level.id === 'hollow-world' || this.level.id === 'asteroid-belt' || this.level.id === 'archipelago' ? 0x182c48 :
      this.level.id === 'gravity-well' ? 0x32183e : this.match.planetPreset === 'large' ? 0x332333 : 0x162d31;
    nebula.fillGradientStyle(0x080d1a, nebulaColor, nebulaColor, 0x080d1a, 1);
    const nebulaHalf = this.level.worldHalf === undefined ? 3000 : this.level.worldHalf * 2;
    nebula.fillRect(CENTER.x - nebulaHalf, CENTER.y - nebulaHalf, nebulaHalf * 2, nebulaHalf * 2);
    this.worldLayer.add(nebula);
    this.legacyBackdropObjects.push(nebula);
    const levelArt: Record<PlanetPreset, ArtKey> = { small: 'bg-pebble', medium: 'bg-moss-moon', large: 'bg-dust-giant' };
    const backgroundKey = artKey(this, this.level.backgroundArtKey ?? levelArt[this.match.planetPreset]);
    let background: Phaser.GameObjects.Image | null = null;
    if (backgroundKey) {
      const source = this.textures.get(backgroundKey).getSourceImage();
      const scale = Math.max(3800 / source.width, 2400 / source.height);
      background = this.add.image(CENTER.x, CENTER.y, backgroundKey).setDisplaySize(source.width * scale, source.height * scale).setAlpha(0.9);
      this.worldLayer.add(background);
      this.legacyBackdropObjects.push(background);
    }
    const random = new Phaser.Math.RandomDataGenerator(['stars']);
    const starHalfX = this.level.gravity?.kind === 'flat' ? (this.level.bounds?.width ?? WORLD_HALF * 2) / 2 : this.level.worldHalf ?? WORLD_HALF;
    const starHalfY = this.level.gravity?.kind === 'flat' ? (this.level.bounds?.height ?? WORLD_HALF * 2) / 2 : this.level.worldHalf ?? WORLD_HALF;
    for (const layer of [{ factor: 0.12, count: 100 }, { factor: 0.36, count: 72 }, { factor: 0.72, count: 48 }]) {
      const graphics = this.add.graphics().setScrollFactor(layer.factor);
      this.worldLayer.add(graphics);
      const stars = Array.from({ length: layer.count }, () => ({
        x: random.between(CENTER.x - starHalfX, CENTER.x + starHalfX),
        y: random.between(CENTER.y - starHalfY, CENTER.y + starHalfY),
        radius: random.realInRange(0.8, 2.2),
        alpha: random.realInRange(0.25, 0.75),
        twinkle: random.between(0, 4) === 0,
        phase: random.realInRange(0, Math.PI * 2),
      }));
      this.starLayers.push({ graphics, stars });
      this.legacyBackdropObjects.push(graphics);
    }

    const gravityWells = (this.level.hazards ?? []).flatMap((hazard) => hazard.type === 'gravity-well' ? [{
      center: { x: CENTER.x + hazard.offset.x, y: CENTER.y + hazard.offset.y }, radius: hazard.radius,
      gravityStrength: hazard.gravityStrength, softening: hazard.softening,
    }] : []);
    if (this.level.gravity?.kind === 'flat') {
      const bounds = this.level.bounds ?? { width: 1600, height: 900 };
      const flatBounds = { left: CENTER.x - bounds.width / 2, top: CENTER.y - bounds.height / 2, ...bounds };
      const waterLevel = flatBounds.top + (this.level.waterLevel ?? bounds.height);
      const flatWorld: FlatWorldState = { bounds: flatBounds, waterLevel, gravityStrength: this.level.gravity.strength };
      const terrain = new TerrainBitmap(this, CENTER, this.roundSeed, this.match.planetPreset, 1, 1,
        { gravityStrength: this.level.gravity.strength, flat: { bounds, pieces: this.level.terrain ?? [] }, biome });
      this.terrain = new TerrainWorld([terrain], gravityWells, flatWorld);
    } else {
      this.terrain = new TerrainWorld(this.level.planets.map((definition) => new TerrainBitmap(this,
        { x: CENTER.x + definition.offset.x, y: CENTER.y + definition.offset.y }, this.roundSeed + definition.seedOffset, definition.preset, 1, 1,
        { gravityStrength: definition.gravityStrength, caveDensity: definition.caveDensity, cavePocket: definition.cavePocket, radiusScale: definition.radiusScale, shape: definition.shape, biome })), gravityWells);
    }
    if (this.match.mode === 'deathmatch') this.respawnSamples = this.level.gravity?.kind === 'flat'
      ? this.terrain.surfaceSamples(360, this.roundSeed).map(({ point, up, planetIndex }) => ({ point, up, planetIndex }))
      : this.terrain.planets.flatMap((planet, planetIndex) => planet.surfaceSamples(360, this.roundSeed)
        .map((sample) => ({ point: sample.point, up: sample.up, planetIndex })));
    this.terrain.planets.forEach((planet) => {
      const atmosphere = this.add.graphics();
      const atmosphereColor = planet.preset === 'medium' ? 0x82e0a1 : planet.preset === 'large' ? 0xe7ad65 : 0xb9a99a;
      if (!planet.isFlat && planet.shape.kind === 'round') {
        atmosphere.lineStyle(36, atmosphereColor, 0.045).strokeCircle(planet.center.x, planet.center.y, planet.gravityRadius + 24);
        atmosphere.lineStyle(20, atmosphereColor, 0.08).strokeCircle(planet.center.x, planet.center.y, planet.gravityRadius + 12);
        atmosphere.lineStyle(8, atmosphereColor, 0.14).strokeCircle(planet.center.x, planet.center.y, planet.gravityRadius + 4);
      }
      this.worldLayer.add(atmosphere);
      this.worldLayer.add(planet.image);
    });
    if (this.level.gravity?.kind === 'flat') this.drawFlatWater();
    this.lightRig = new LightRig(this, this.worldLayer, this.level, this.terrain.planets, CENTER, state.settings.dynamicLights, biome);
    this.events.once('shutdown', () => this.lightRig.destroy());
    this.terrain.planets.forEach((planet) => this.lightRig.apply(planet.image));
    this.createWorldObjectTextures();
    this.spawnSchemeWorld(this.roundSeed);
    const propHazards = this.objects.bodies.filter((body) => body.kind === 'antlion_pit').map((body) => body.pos);
    for (const hazard of this.level.hazards ?? []) {
      if (hazard.type === 'gravity-well') propHazards.push({ x: CENTER.x + hazard.offset.x, y: CENTER.y + hazard.offset.y });
    }
    this.surfaceProps = new SurfaceProps(this, this.worldLayer, this.terrain.planets, this.lightRig, propHazards, this.terrain.waterLevel, biome);
    const cameraFrame = this.getCameraFrame();

    const count = this.match.teams.reduce((sum, team) => sum + team.insects, 0);
    this.shadowRig = new BlobShadows(this, this.worldLayer, count, state.settings.shadows);
    this.events.once('shutdown', () => this.shadowRig.destroy());
    const remaining = this.match.teams.map((team) => team.insects);
    const spawnTeams: number[] = [];
    while (spawnTeams.length < count) {
      this.match.teams.forEach((_team, teamIndex) => {
        if (remaining[teamIndex] > 0) { spawnTeams.push(teamIndex); remaining[teamIndex]--; }
      });
    }
    const spawnRandom = matchRandom(this.roundSeed, 0, 29);
    const spreadTeams = this.level.spawnRules.spreadTeams || (this.match.teams.length > 2 && this.terrain.planets.length === 1);
    const spawnSamples = this.terrain.planets.map((planet) => this.level.gravity?.kind === 'flat'
      ? planet.surfaceSamples(360, this.roundSeed, this.terrain.waterLevel)
      : planet.shape.kind === 'round' && this.level.worldHalf === undefined && this.match.teams.length === 2 ? [] : planet.surfaceSamples(360, this.roundSeed));
    const teamSpawnCounts = this.match.teams.map(() => 0);
    spawnTeams.forEach((teamIndex, index) => {
      const team = this.match.teams[teamIndex];
      const profile = this.profileForTeam(teamIndex);
      const teamSlot = teamSpawnCounts[teamIndex]++;
      const planets = this.terrain.planets;
      const preferredPlanet = this.level.spawnRules.spreadTeams && planets.length > 1 ? (teamIndex + teamSlot) % planets.length : 0;
      let spawn: { position: Phaser.Math.Vector2; localUp: Phaser.Math.Vector2; planetIndex: number } | null = null;
      for (let planetOffset = 0; planetOffset < planets.length && !spawn; planetOffset++) {
        const planetIndex = (preferredPlanet + planetOffset) % planets.length;
        const planet = planets[planetIndex];
        if (!planet) continue;
        for (let attempt = 0; attempt < 48 && !spawn; attempt++) {
          let surface: Phaser.Math.Vector2 | null;
          let localUp: Phaser.Math.Vector2;
          if (this.level.gravity?.kind === 'flat') {
            const samples = spawnSamples[planetIndex] ?? [];
            const random = spawnRandom();
            const teamFraction = (teamIndex + (teamSlot + 0.5) / team.insects) / this.match.teams.length;
            const fraction = spreadTeams && attempt < 24 ? (teamFraction + (random - 0.5) * 0.08 / this.match.teams.length + 1) % 1 : random;
            const sample = samples[Math.floor(fraction * samples.length)];
            if (!sample) continue;
            surface = new Phaser.Math.Vector2(sample.point.x, sample.point.y);
            localUp = new Phaser.Math.Vector2(sample.up.x, sample.up.y);
          } else if (planet.shape.kind === 'round' && this.level.worldHalf === undefined && this.match.teams.length === 2) {
            const angle = spawnRandom() * Math.PI * 2;
            const up = new Phaser.Math.Vector2(Math.cos(angle), Math.sin(angle));
            const start = new Phaser.Math.Vector2(planet.center.x, planet.center.y).add(up.clone().scale(planet.gravityRadius + 48));
            surface = findSurface(start, up, 0, 100, planet);
            if (!surface) continue;
            const expected = surfaceRadius(angle, planet.seed, planet.preset, planet.radiusScale);
            if (Math.abs(Phaser.Math.Distance.Between(surface.x, surface.y, planet.center.x, planet.center.y) - expected) > 24) continue;
            localUp = planet.normalAt(surface);
          } else {
            const samples = spawnSamples[planetIndex] ?? [];
            const random = spawnRandom();
            const teamFraction = (teamIndex + (teamSlot + 0.5) / team.insects) / this.match.teams.length;
            const fraction = spreadTeams && attempt < (this.match.teams.length > 2 ? 40 : 24)
              ? this.match.teams.length > 2
                ? (teamFraction + (random - 0.5) * 0.08 / this.match.teams.length + 1) % 1
                : (index / count + (random - 0.5) / count + 1) % 1
              : random;
            const sample = samples[Math.floor(fraction * samples.length)];
            if (!sample) continue;
            surface = new Phaser.Math.Vector2(sample.point.x, sample.point.y);
            localUp = new Phaser.Math.Vector2(sample.up.x, sample.up.y);
          }
          const position = surface.clone().add(localUp.clone().scale(2));
          const tooCloseToActor = this.actors.some((actor) => Phaser.Math.Distance.Between(actor.position.x, actor.position.y, position.x, position.y) < this.level.spawnRules.minSeparation);
          const tooCloseToObject = this.objects.bodies.some((body) => Phaser.Math.Distance.Between(body.pos.x, body.pos.y, position.x, position.y) < 70);
          if (tooCloseToActor || tooCloseToObject || !this.isHazardSpawnSafe(position)) continue;
          spawn = { position, localUp, planetIndex };
        }
      }
      const planet = planets[preferredPlanet] ?? planets[0];
      const fallbackUp = new Phaser.Math.Vector2(0, -1);
      const fallbackSample = this.level.gravity?.kind === 'flat' ? spawnSamples[0]?.[index % Math.max(1, spawnSamples[0]?.length ?? 0)] : undefined;
      const position = spawn?.position ?? (fallbackSample ? new Phaser.Math.Vector2(fallbackSample.point.x, fallbackSample.point.y - 2) : new Phaser.Math.Vector2(planet?.center.x ?? CENTER.x, (planet?.center.y ?? CENTER.y) - (planet?.gravityRadius ?? baseRadius[this.match.planetPreset]) - 30));
      const localUp = spawn?.localUp ?? fallbackUp;
      const actor = createInsect(this, {
        id: String(index), team: teamIndex, hp: this.match.hp, species: team.species, color: teamDisplayColor(team.color, teamIndex),
        displayName: profile.insectNames[teamSlot] || `${team.name.slice(0, 14)} ${teamSlot + 1}`,
        accessory: profile.insectAccessories?.[teamSlot] ?? profile.accessory, tombstone: profile.tombstone, position, localUp, planetIndex: spawn?.planetIndex ?? this.terrain.planetIndexAt(position), respawnable: this.match.mode === 'deathmatch',
      });
      const stats = insectMatchStats(this.matchStats[teamIndex]!, actor.id);
      delete stats.lastDamageSource; delete stats.statusShotKey; delete stats.statusActorId;
      this.worldLayer.add(actor.insect); this.worldLayer.add(actor.marker); this.worldLayer.add(actor.label);
      this.lightRig.apply(actor.gangSprite);
      this.actors.push(actor);
    });
    this.biomeHazards = createBiomeHazards(this.activeBiome.id, this.roundSeed, this.terrain, this.actors,
      this.objects.bodies.map((body) => body.pos));
    this.surfaceProps.excludePositions(this.actors.map((actor) => ({ x: actor.position.x, y: actor.position.y, planetIndex: actor.planetIndex })));
    this.turns = new TurnManager(this.actors, (this.round - 1) % this.match.teams.length);
    this.flow = new MatchFlow(this.match, this.actors, this.turns, this.round, this.scores, this.matchMs, this.roundMs);
    this.hud = new Hud(this, this.uiLayer);
    this.handoffBanner = this.add.text(WIDTH / 2, 135, '', { ...textStyle(38), backgroundColor: '#182b3d', padding: { x: 24, y: 14 } }).setOrigin(0.5).setVisible(false);
    this.uiLayer.add(this.handoffBanner);
    this.atmosphereGraphics = this.add.graphics(); this.uiLayer.add(this.atmosphereGraphics);
    this.liveKeys = new Set();
    this.controlsEditorOpen = false; this.capturedMatchKeyCodes = [];
    const matchKeyboard = this.input.keyboard!;
    const onMatchKeyDown = (event: KeyboardEvent): void => {
      if (!event.ctrlKey && !event.metaKey && !event.altKey) this.liveKeys.add(event.code);
      if (this.lastInputPad && !this.controlsEditorOpen) {
        this.lastInputPad = false; this.lastInputDeviceKey = ''; markLastUsedDevice(null); this.refreshControlsHelp(); this.updateGameHint();
      }
    };
    const onMatchKeyUp = (event: KeyboardEvent): void => { this.liveKeys.delete(event.code); };
    this.updateMatchKeyCapture(state.settings.controls);
    matchKeyboard.on('keydown', onMatchKeyDown); matchKeyboard.on('keyup', onMatchKeyUp);
    this.events.once('shutdown', () => {
      matchKeyboard.off('keydown', onMatchKeyDown); matchKeyboard.off('keyup', onMatchKeyUp);
      matchKeyboard.removeCapture(this.capturedMatchKeyCodes); this.capturedMatchKeyCodes = []; this.liveKeys.clear();
    });
    this.padDevices.clear(); this.sparePadDevices.clear(); this.joystickDevices.clear(); this.spareJoystickDevices.clear(); this.lastInputPad = false; this.lastInputDeviceKey = '';
    this.padSnapshot = createPadSnapshot();
    this.previousPad = createPadSnapshot();
    this.liveInput = new InputSource(this.liveKeys, () => this.touchFire || (!this.uiPointer && this.input.activePointer.leftButtonDown()), state.settings.controls, () => this.padSnapshot);
    this.inputSource = this.liveInput;
    this.events.on('joystick-wizard-open', () => { this.joystickWizardOpen = true; this.liveInput.suspended = true; });
    this.events.on('joystick-wizard-close', () => { this.joystickWizardOpen = false; this.liveInput.suspended = false; });
    this.events.on('device-shell-portrait', this.handleDeviceShellPortrait, this);
    this.events.once('shutdown', () => { this.events.off('joystick-wizard-open'); this.events.off('joystick-wizard-close'); });
    this.events.once('shutdown', () => this.events.off('device-shell-portrait', this.handleDeviceShellPortrait, this));
    if (isTouchDevice() && window.innerHeight > window.innerWidth) this.handleDeviceShellPortrait(true);
    this.weapons = this.registry.get('weapons') as WeaponRegistry;
    this.inventory = this.match.teams.map((_team, teamIndex) => Object.fromEntries(this.weapons.all().map((weapon) => {
      const rule = this.match.scheme.weapons[weapon.id as keyof typeof this.match.scheme.weapons];
      const saved = this.carriedInventory?.[teamIndex]?.[weapon.id];
      const schemeAmmo = rule?.enabled && this.match.scheme.startingAmmo === 'infinite' ? 'infinite'
        : rule?.enabled && this.match.scheme.startingAmmo === 'one-each' ? weapon.id === 'skip' ? 'infinite' : 1
          : rule?.ammo ?? weapon.ammo;
      return [weapon.id, { ammo: this.match.scheme.ammoBetweenRounds === 'accumulate' && saved ? saved.ammo : schemeAmmo,
        delay: rule?.delay ?? weapon.delayTurns }];
    })));
    this.carriedInventory = null;
    this.weapon = this.weapons.get(this.defaultWeaponId())!;
    this.weaponMenu = new WeaponMenu(this, this.uiLayer, this.availableWeapons(), (id) => { if (this.canOpenWeaponMenu()) this.pendingWeapon = id; }, (value) => {
      if (!this.canOpenWeaponMenu()) return;
      if (typeof value === 'number') this.fuseMs = value * 1000; else this.bounceMode = value;
    }, () => { if (this.canOpenWeaponMenu()) this.pendingSkip = true; }, () => this.canOpenWeaponMenu(),
    () => state.settings.reducedMotion, (open) => { if (!open) this.menuInputLatch = true; });
    const uiDown = (_pointer: Phaser.Input.Pointer, object: Phaser.GameObjects.GameObject): void => {
      this.uiPointer = true;
      if (object.getData('touchFire') !== true && object.getData('weaponMenuButton') !== true && !this.weaponMenu.isOpen) this.cancelCharge = true;
    };
    const uiUp = (): void => { this.uiPointer = false; this.touchFly = false; this.touchWalk = 0; this.touchFire = false; };
    this.input.on('gameobjectdown', uiDown); this.input.on('pointerup', uiUp);
    this.events.once('shutdown', () => { this.input.off('gameobjectdown', uiDown); this.input.off('pointerup', uiUp); });
    this.updateTouchUi();
    const touchPointer = (pointer: Phaser.Input.Pointer): void => {
      if (pointer.wasTouch && state.settings.touchControls !== 'off' && !this.touchUi) {
        this.autoTouchActivated = true;
        this.updateTouchUi();
      }
    };
    this.input.on('pointerdown', touchPointer);
    this.events.once('shutdown', () => this.input.off('pointerdown', touchPointer));
    this.wingLabel = this.add.text(1630, 120, '', textStyle(24));
    this.uiLayer.add(this.wingLabel);
    this.motionWarning = this.add.text(WIDTH / 2, 195, '', textStyle(22)).setOrigin(0.5).setVisible(false);
    this.uiLayer.add(this.motionWarning);
    this.startAction();
    this.hazardGraphics = this.add.graphics();
    this.worldLayer.add(this.hazardGraphics);
    this.drawStaticHazards();
    this.weaponGraphics = this.add.graphics();
    this.worldLayer.add(this.weaponGraphics);
    this.goo = new InsectGoo(this, this.worldLayer, this.uiLayer, this.terrain, { left: CENTER.x - this.worldHalf, top: CENTER.y - this.worldHalf, size: this.worldHalf * 2 });
    this.particles = new Particles();
    this.particles.setReplaySuppressed(this.replay !== null);
    this.particles.setDensity(state.settings.particleDensity);
    this.particles.setImpactFlashes(state.settings.impactFlashes);
    this.cameraRig = new CameraRig(this.cameras.main, cameraFrame);
    this.weaponFx = new WeaponFx(this.particles, this.lightRig, this.cameraRig);
    this.projectiles = new ProjectileSystem({
      gravityAt: this.gravityAt,
      solids: { isSolid: (pos) => this.terrain.isSolid(pos), normalAt: (pos) => this.terrain.normalAt(pos) },
      actorHitTest: (pos, radius) => this.actorHitTest(pos, radius),
      hazardAt: (pos, radius) => this.gravityWellNormalAt(pos, radius),
    }, (pos) => this.terrain.isFlat && this.terrain.flatWorld
      ? pos.x >= this.terrain.flatWorld.bounds.left - 400 && pos.x <= this.terrain.flatWorld.bounds.left + this.terrain.flatWorld.bounds.width + 400 &&
        pos.y <= this.terrain.flatWorld.waterLevel
      : Math.abs(pos.x - CENTER.x) <= this.worldHalf && Math.abs(pos.y - CENTER.y) <= this.worldHalf,
    (pos, radius) => {
      if (this.replay || this.lightRig.high && !this.autoQualityDowngraded) return;
      this.cameraRig.impact(pos, radius, this.time.now, this.actors[this.turns.active]?.position ?? pos);
      this.particles.impact(pos, radius);
      this.particles.emit(pos, 36, 260, 'explosion', presets[this.match.planetPreset].palette);
      this.lightRig.flash('explosion', pos, radius);
    }, { carve: (pos, radius) => this.carveTerrain(pos, radius) },
    { damageInRadius: (pos, radius, max, ownerId) => {
      const owner = this.actors.find((actor) => actor.id === ownerId);
      const stats = owner ? this.matchStats[owner.team] : undefined;
      const sourceKey = this.impactProjectileId ? stats?.projectileShots[`${this.round}:${this.impactProjectileId}`] : undefined;
      this.damage(pos, radius, max, 520, owner?.team ?? this.action.team, undefined, undefined, sourceKey, 'explosion');
    } }, () => this.turnRandom(), {
      onBounce: (body) => this.playWeaponSound(body.weaponId, 'bounce', body.pos),
      onImpact: (body, position) => {
        this.impactProjectileId = body.id;
        if (body.weaponId === 'egg_sac') {
          const owner = this.actors.find((actor) => actor.id === body.ownerId);
          const shotKey = owner ? this.matchStats[owner.team]?.projectileShots[`${this.round}:${body.id}`] : undefined;
          if (shotKey) this.splitShotByOwner[body.ownerId] = shotKey;
        }
        this.playWeaponSound(body.weaponId, 'impact', position); this.weaponImpactFx(body.weaponId, position);
      },
      onEnd: (body) => {
        sfx.stopWeaponFlight(Number(body.id));
        const key = `${this.round}:${body.id}`;
        this.matchStats.forEach((stats) => { delete stats.projectileShots[key]; });
        if (this.impactProjectileId === body.id) this.impactProjectileId = null;
      },
    });
    this.hint = this.add.text(35, 35, this.gameHintText(), textStyle(28));
    this.hint.setWordWrapWidth(WIDTH - 70);
    this.uiLayer.add(this.hint);
    this.hint.setVisible(state.settings.showHints);
    this.hint.setPosition(35, 90);
    const cameraMarginX = WIDTH / this.cameraRig.fitZoom / 2;
    const cameraMarginY = HEIGHT / this.cameraRig.fitZoom / 2;
    if (background) {
      const source = this.textures.get(background.texture.key).getSourceImage();
      const scale = this.terrain.isFlat && this.terrain.flatWorld
        ? Math.max((this.terrain.flatWorld.bounds.width + 2 * cameraMarginX) / source.width, (this.terrain.flatWorld.bounds.height + 2 * cameraMarginY) / source.height)
        : Math.max(2 * (this.worldHalf + cameraMarginX) / source.width, 2 * (this.worldHalf + cameraMarginY) / source.height);
      background.setDisplaySize(source.width * scale, source.height * scale);
    }
    if (this.terrain.isFlat && this.terrain.flatWorld) {
      const bounds = this.terrain.flatWorld.bounds;
      this.cameras.main.setBounds(bounds.left - cameraMarginX, bounds.top - cameraMarginY,
        bounds.width + cameraMarginX * 2, bounds.height + cameraMarginY * 2).ignore(this.uiLayer);
    } else this.cameras.main.setBounds(CENTER.x - this.worldHalf - cameraMarginX, CENTER.y - this.worldHalf - cameraMarginY,
      (this.worldHalf + cameraMarginX) * 2, (this.worldHalf + cameraMarginY) * 2).ignore(this.uiLayer);
    const backdropLayer = this.add.layer();
    const foregroundLayer = this.add.layer();
    this.backdrop = new Backdrop(this, biome, backdropLayer, foregroundLayer);
    this.backdrop.setReducedMotion(state.settings.reducedMotion);
    this.backdrop.setParallaxEnabled(state.settings.backgroundParallax);
    this.backdrop.setParticleDensity(state.settings.particleDensity);
    if (this.backdrop.available) this.legacyBackdropObjects.forEach((object) => object.setVisible(false));
    const backgroundCamera = this.cameras.add(0, 0, WIDTH, HEIGHT).setZoom(1);
    this.backgroundCamera = backgroundCamera;
    backgroundCamera.ignore([this.worldLayer, this.uiLayer, foregroundLayer]);
    const cameras = this.cameras.cameras;
    const backgroundCameraIndex = cameras.indexOf(backgroundCamera);
    if (backgroundCameraIndex > 0) cameras.unshift(...cameras.splice(backgroundCameraIndex, 1));
    const highQuality = effectiveQuality(this.game) === 'high';
    this.postFx = new PostFx(this, biome, this.cameras.main, backgroundCamera,
      highQuality && !this.autoQualityDowngraded, state.settings.reducedMotion, state.settings.postProcessing, state.settings.heatEffects);
    this.cameraRig.setReducedMotion(state.settings.reducedMotion);
    if (!highQuality) this.backdrop.applyLowTint(biome.lighting.grade.highlightTint);
    if (this.autoQualityDowngraded) {
      this.backdrop.setQuality(false);
      this.lightRig.setQuality(false);
      this.particles.setPerformanceLow();
    }
    this.applyGraphicsSettings();
    this.applyAccessibilitySettings();
    this.cameras.main.ignore([backdropLayer, foregroundLayer]);
    const foregroundCamera = this.cameras.add(0, 0, WIDTH, HEIGHT).setZoom(1);
    foregroundCamera.ignore([this.worldLayer, this.uiLayer, backdropLayer]);
    const uiCamera = this.cameras.add(0, 0, WIDTH, HEIGHT);
    uiCamera.ignore([this.worldLayer, backdropLayer, foregroundLayer]);
    const revealCover = this.add.graphics().fillStyle(0x000000, 1).fillRect(0, 0, WIDTH, HEIGHT).setScrollFactor(0).setDepth(100000);
    this.uiLayer.add(revealCover);
    this.armCameraReveal([this.cameras.main, backgroundCamera, foregroundCamera], revealCover);
    this.perfEnabled = this.perfEnabled || new URLSearchParams(window.location.search).has('perf');
    if (this.perfEnabled) this.setPerfOverlay(true);
    const zoomKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey || this.controlsEditorOpen || this.weaponMenu.isOpen) return;
      if (this.liveInput.isBound('frame', event.code)) this.cameraRig.key('z');
      if (this.liveInput.isBound('zoomIn', event.code)) this.cameraRig.key('+');
      if (this.liveInput.isBound('zoomOut', event.code)) this.cameraRig.key('-');
      if (this.liveInput.isBound('centerCamera', event.code)) this.cameraRig.centerOnActive();
    };
    const wheel = (_pointer: Phaser.Input.Pointer, _objects: Phaser.GameObjects.GameObject[], _dx: number, dy: number): void => { if (!this.controlsEditorOpen && !this.weaponMenu.isOpen) this.cameraRig.wheel(dy); };
    this.input.keyboard!.on('keydown', zoomKey); this.input.on('wheel', wheel);
    this.events.once('shutdown', () => { this.input.keyboard!.off('keydown', zoomKey); this.input.off('wheel', wheel); });
    const keyboard = matchKeyboard;
    const panelKey = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey || this.controlsEditorOpen || (event.repeat && this.liveInput.isBound('weaponPanel', event.code))) return;
      if (this.weaponMenu.isOpen) {
        if (this.liveInput.isBound('weaponPanel', event.code)) { event.preventDefault(); this.weaponMenu.close(); }
        else this.weaponMenu.handleKey(event, this.liveInput.isBound('nextWeapon', event.code));
        return;
      }
      if (this.liveInput.isBound('weaponPanel', event.code)) { event.preventDefault(); this.weaponMenu.toggle(); }
      else if (this.liveInput.isBound('nextWeapon', event.code)) { event.preventDefault(); this.cycleWeapon(1); }
    };
    const weaponShortcut = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || this.controlsEditorOpen) return;
      const category = weaponCategories.find((item) => this.liveInput.isBound(item.action, event.code));
      if (category) { event.preventDefault(); this.selectWeaponCategory(category.action); return; }
      const fuse = [1, 2, 3, 4, 5].find((seconds) => this.liveInput.isBound(`fuse${seconds}` as Action, event.code));
      if (fuse && this.canOpenWeaponMenu() && this.match.scheme.fuseChoice !== 'fixed' && this.weapon.fuse?.selectable) {
        event.preventDefault(); this.fuseMs = fuse * 1000; return;
      }
      if (this.liveInput.isBound('bounceToggle', event.code) && this.canOpenWeaponMenu() &&
        this.match.scheme.fuseChoice !== 'fixed' && this.weapon.fuse?.selectable) {
        event.preventDefault(); this.bounceMode = this.bounceMode === 'low' ? 'high' : 'low';
      }
    };
    const rightClick = (pointer: Phaser.Input.Pointer): void => {
      if (!this.controlsEditorOpen && pointer.button === 2) this.weaponMenu.toggle();
    };
    const contextMenu = (event: MouseEvent): void => event.preventDefault();
    keyboard.on('keydown', panelKey); keyboard.on('keydown', weaponShortcut);
    this.input.on('pointerdown', rightClick);
    this.game.canvas.addEventListener('contextmenu', contextMenu);
    this.events.once('shutdown', () => {
      keyboard.off('keydown', panelKey); keyboard.off('keydown', weaponShortcut);
      this.input.off('pointerdown', rightClick); this.game.canvas.removeEventListener('contextmenu', contextMenu);
    });
    const toggleControlsHelp = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey || this.controlsEditorOpen || event.repeat || !this.liveInput.isBound('help', event.code)) return;
      event.preventDefault();
      this.controlsHelpVisible = !this.controlsHelpVisible;
      this.controlsHelp.setVisible(this.controlsHelpVisible);
    };
    keyboard.on('keydown', toggleControlsHelp);
    this.events.once('shutdown', () => keyboard.off('keydown', toggleControlsHelp));
    const pause = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey || this.controlsEditorOpen || event.defaultPrevented || !this.liveInput.isBound('pause', event.code)) return;
      if (this.weaponMenu.close()) return;
      if (this.online) { this.requestOnlineExit(); return; }
      this.charging = false; this.fireHeld = true; this.cancelCharge = true; this.toggleChargeHeld = false; this.toggleFireDown = true;
      this.scene.pause(); this.scene.launch('Pause');
    };
    const resume = (): void => {
      this.liveInput.setControls(state.settings.controls);
      this.updateMatchKeyCapture(state.settings.controls);
      this.refreshControlsHelp();
      this.weaponMenu.refreshBindings(); this.updateTouchUi(); this.updateGameHint(); this.hint.setVisible(state.settings.showHints);
    };
    const controlsClosed = (): void => {
      this.controlsEditorOpen = false;
      this.menuInputLatch = true;
      this.liveInput.setControls(state.settings.controls);
      this.updateMatchKeyCapture(state.settings.controls);
      this.weaponMenu.refreshBindings(); this.refreshControlsHelp(); this.updateGameHint();
    };
    this.events.on('controls-closed', controlsClosed);
    keyboard.on('keydown', pause);
    const togglePerf = (event: KeyboardEvent): void => {
      if (!event.ctrlKey && !event.metaKey && !event.altKey && !this.liveInput.hasBinding(event.code) && !this.controlsEditorOpen && !this.weaponMenu.isOpen) this.setPerfOverlay(!this.perfEnabled);
    };
    if (import.meta.env.DEV) keyboard.on('keydown-F9', togglePerf);
    const replay = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey || this.liveInput.hasBinding(event.code) || this.controlsEditorOpen || this.weaponMenu.isOpen || this.online || !this.actions.length || this.replay) return;
      this.scene.restart({ match: this.match, playlistOffset: this.playlistOffset, playlistAnchorId: this.playlistAnchorId,
        replay: { actions: structuredClone(this.actions), failed: false, ticks: 0 } });
    };
    if (import.meta.env.DEV) keyboard.on('keydown-R', replay);
    this.events.on('resume', resume);
    this.events.once('shutdown', () => {
      keyboard.off('keydown', pause); keyboard.off('keydown-R', replay); keyboard.off('keydown-F9', togglePerf);
      this.events.off('resume', resume); this.events.off('controls-closed', controlsClosed);
    });
    this.refreshControlsHelp();
    this.showControlsFirstHint();
    this.sceneReady = true;
    this.renderFrame(0, 0);
    if (this.online) {
      this.drawOnlineControls();
      const generation = this.onlineGeneration;
      this.events.once('shutdown', () => { window.clearInterval(this.onlinePollTimer); this.onlineGeneration++; });
      this.onlinePollTimer = window.setInterval(() => { if (generation === this.onlineGeneration) void this.pollOnline(); }, 1000);
      void this.pollOnline();
    }
  }

  private spawnSchemeWorld(roundSeed: number): void {
    const scheme = this.match.scheme;
    const random = matchRandom(roundSeed, 0, 17);
    const available = (pos: Vec2, gap: number): boolean =>
      this.actors.every((actor) => Math.hypot(actor.position.x - pos.x, actor.position.y - pos.y) >= gap) &&
      this.objects.bodies.every((body) => Math.hypot(body.pos.x - pos.x, body.pos.y - pos.y) >= gap);
    this.schemeSurfaceSamples = this.terrain.planets.map((planet) => this.level.gravity?.kind === 'flat'
      ? planet.surfaceSamples(360, roundSeed, this.terrain.waterLevel)
      : planet.shape.kind === 'round' ? [] : planet.surfaceSamples(360, roundSeed));
    const surfaceSamples = this.schemeSurfaceSamples;
    const surfacePoint = (gap: number): Vec2 | null => {
      for (let attempt = 0; attempt < 32; attempt++) {
        const planet = this.terrain.planets[Math.floor(random() * this.terrain.planets.length)];
        if (!planet) continue;
        let surface: Phaser.Math.Vector2 | null;
        let normal: Phaser.Math.Vector2;
        if (this.level.gravity?.kind === 'flat') {
          const samples = surfaceSamples[this.terrain.planets.indexOf(planet)] ?? [];
          const sample = samples[Math.floor(random() * samples.length)];
          if (!sample) continue;
          surface = new Phaser.Math.Vector2(sample.point.x, sample.point.y);
          normal = new Phaser.Math.Vector2(sample.up.x, sample.up.y);
        } else if (planet.shape.kind === 'round') {
          const angle = random() * Math.PI * 2;
          const up = new Phaser.Math.Vector2(Math.cos(angle), Math.sin(angle));
          const start = new Phaser.Math.Vector2(planet.center.x, planet.center.y).add(up.clone().scale(planet.gravityRadius + 35));
          surface = findSurface(start, up, 0, 100, planet);
          if (!surface) continue;
          const expected = surfaceRadius(angle, planet.seed, planet.preset, planet.radiusScale);
          if (Math.abs(Phaser.Math.Distance.Between(surface.x, surface.y, planet.center.x, planet.center.y) - expected) > 24) continue;
          normal = planet.normalAt(surface);
        } else {
          const samples = surfaceSamples[this.terrain.planets.indexOf(planet)] ?? [];
          const sample = samples[Math.floor(random() * samples.length)];
          if (!sample) continue;
          surface = new Phaser.Math.Vector2(sample.point.x, sample.point.y);
          normal = new Phaser.Math.Vector2(sample.up.x, sample.up.y);
        }
        const pos = { x: surface.x + normal.x * 10, y: surface.y + normal.y * 10 };
        if (!available(pos, gap) || !this.isHazardSpawnSafe(pos)) continue;
        return pos;
      }
      return null;
    };
    const delay = (): number => scheme.pitDelay === 'random' ? Math.floor(random() * 3) * 1000 : scheme.pitDelay * 1000;
    const crateCount = scheme.crates === 'storm' ? 0 : { none: 0, few: 2, normal: 4, many: 6 }[scheme.crates];
    for (let index = 0; index < crateCount; index++) {
      const pos = surfacePoint(64);
      if (pos) this.objects.spawn('crate', pos, '', -1, { static: true, ...this.cratePayload(random) });
    }
    for (let index = 0; index < scheme.mushrooms; index++) {
      const pos = surfacePoint(54);
      if (pos) this.objects.spawn('mushroom', pos, '', -1, { static: true });
    }
    const pitCount = scheme.antlionPits + (scheme.dummyPits ? Math.ceil(scheme.antlionPits / 2) : 0);
    for (let index = 0; index < pitCount; index++) {
      const pos = surfacePoint(48);
      if (pos) this.objects.spawn('antlion_pit', pos, '', -1, { static: true, dummy: index >= scheme.antlionPits, delayMs: delay() });
    }
  }

  private cratePayload(random: () => number): { crateType: 'weapon' | 'utility' | 'health'; cratePayload: string | null; crateAmount: number } {
    const choose = <T>(items: { item: T; weight: number }[]): T | null => {
      const eligible = items.filter((entry) => entry.weight > 0);
      const total = eligible.reduce((sum, entry) => sum + entry.weight, 0);
      if (!total) return null;
      let value = random() * total;
      for (const entry of eligible) { value -= entry.weight; if (value < 0) return entry.item; }
      return eligible.at(-1)?.item ?? null;
    };
    const scheme = this.match.scheme;
    const category = choose([
      { item: 'weapon' as const, weight: scheme.crateWeights.weapon },
      { item: 'utility' as const, weight: scheme.crateWeights.utility },
      { item: 'health' as const, weight: scheme.crateWeights.health },
    ]) ?? 'health';
    if (category === 'health') return { crateType: category, cratePayload: null, crateAmount: scheme.crateHealth };
    const utilityIds = new Set(['skip', 'wings', 'antlion_pit', 'blast_cocoon']);
    const eligible = Object.entries(scheme.weapons).filter(([id, weapon]) => weapon.enabled && weapon.crateWeight > 0 && (category === 'utility' ? utilityIds.has(id) : !utilityIds.has(id)));
    const payload = choose(eligible.map(([id, weapon]) => ({ item: id, weight: weapon.crateWeight }))) ?? eligible[0]?.[0] ?? null;
    if (!payload) return { crateType: 'health', cratePayload: null, crateAmount: scheme.crateHealth };
    const ammo = scheme.weapons[payload as keyof typeof scheme.weapons].ammo;
    return { crateType: category, cratePayload: payload, crateAmount: ammo === 'infinite' ? 3 : Math.max(1, ammo) };
  }

  private spawnStormCrate(): void {
    if (this.match.scheme.crates !== 'storm') return;
    const random = this.turnRandom;
    const planets = this.terrain.planets;
    let fallback: Vec2 | null = null;
    for (let attempt = 0; attempt < 32; attempt++) {
      const planet = planets[Math.floor(random() * planets.length)];
      if (!planet) continue;
      let surface: Phaser.Math.Vector2 | null;
      let normal: Phaser.Math.Vector2;
      if (this.level.gravity?.kind === 'flat') {
        const samples = this.schemeSurfaceSamples[planets.indexOf(planet)] ?? [];
        const sample = samples[Math.floor(random() * samples.length)];
        if (!sample) continue;
        surface = new Phaser.Math.Vector2(sample.point.x, sample.point.y);
        normal = new Phaser.Math.Vector2(sample.up.x, sample.up.y);
      } else if (planet.shape.kind === 'round') {
        const angle = random() * Math.PI * 2;
        const up = new Phaser.Math.Vector2(Math.cos(angle), Math.sin(angle));
        const start = new Phaser.Math.Vector2(planet.center.x, planet.center.y).add(up.clone().scale(planet.gravityRadius + 35));
        surface = findSurface(start, up, 0, 100, planet);
        if (!surface) continue;
        const expected = surfaceRadius(angle, planet.seed, planet.preset, planet.radiusScale);
        if (Math.abs(Phaser.Math.Distance.Between(surface.x, surface.y, planet.center.x, planet.center.y) - expected) > 24) continue;
        normal = planet.normalAt(surface);
      } else {
        const samples = this.schemeSurfaceSamples[planets.indexOf(planet)] ?? [];
        const sample = samples[Math.floor(random() * samples.length)];
        if (!sample) continue;
        surface = new Phaser.Math.Vector2(sample.point.x, sample.point.y);
        normal = new Phaser.Math.Vector2(sample.up.x, sample.up.y);
      }
      const pos = { x: surface.x + normal.x * 10, y: surface.y + normal.y * 10 };
      if (!this.isHazardSpawnSafe(pos)) continue;
      fallback ??= pos;
      const tooCloseToActor = this.actors.some((actor) => Phaser.Math.Distance.Between(actor.position.x, actor.position.y, pos.x, pos.y) < 64);
      const tooCloseToObject = this.objects.bodies.some((body) => Phaser.Math.Distance.Between(body.pos.x, body.pos.y, pos.x, pos.y) < 64);
      if (tooCloseToActor || tooCloseToObject) continue;
      this.objects.spawn('crate', pos, '', -1, { static: true, ...this.cratePayload(random) });
      return;
    }
    if (fallback) this.objects.spawn('crate', fallback, '', -1, { static: true, ...this.cratePayload(random) });
  }

  private isHazardSpawnSafe(pos: Vec2): boolean {
    for (const hazard of this.level.hazards ?? []) {
      if (hazard.type === 'gravity-well') {
        const center = { x: CENTER.x + hazard.offset.x, y: CENTER.y + hazard.offset.y };
        if (Phaser.Math.Distance.Between(pos.x, pos.y, center.x, center.y) < hazard.killRadius + 40) return false;
      } else if (Phaser.Math.Distance.Between(pos.x, pos.y, CENTER.x, CENTER.y) > hazard.radius - 50) return false;
    }
    return true;
  }

  private gravityWellNormalAt(pos: Vec2, radius: number): Vec2 | null {
    for (const hazard of this.level.hazards ?? []) {
      if (hazard.type !== 'gravity-well') continue;
      const dx = pos.x - CENTER.x - hazard.offset.x;
      const dy = pos.y - CENTER.y - hazard.offset.y;
      const distance = Math.hypot(dx, dy);
      if (distance > hazard.killRadius + radius) continue;
      return distance > 0 ? { x: dx / distance, y: dy / distance } : { x: 0, y: -1 };
    }
    return null;
  }

  private outsideBoundaryRing(pos: Vec2): boolean {
    return (this.level.hazards ?? []).some((hazard) => hazard.type === 'boundary-ring' &&
      Phaser.Math.Distance.Between(pos.x, pos.y, CENTER.x, CENTER.y) > hazard.radius);
  }

  private outsidePlayableWorld(pos: Vec2): boolean {
    if (this.terrain.isFlat && this.terrain.flatWorld) {
      const { left, width } = this.terrain.flatWorld.bounds;
      return Boolean(this.gravityWellNormalAt(pos, 0)) || this.outsideBoundaryRing(pos) || pos.x < left - 400 || pos.x > left + width + 400;
    }
    return Boolean(this.gravityWellNormalAt(pos, 0)) || this.outsideBoundaryRing(pos) ||
      Math.abs(pos.x - CENTER.x) > this.worldHalf || Math.abs(pos.y - CENTER.y) > this.worldHalf;
  }

  private getCameraFrame(): CameraFrame {
    if (this.level.gravity?.kind === 'flat' && this.terrain.flatWorld) {
      const bounds = this.terrain.flatWorld.bounds;
      return {
        center: { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 },
        bounds: { left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height },
        padding: this.level.cameraFrame.padding,
        initialFit: true,
      };
    }
    let left = Infinity; let right = -Infinity; let top = Infinity; let bottom = -Infinity;
    for (const planet of this.terrain.planets) {
      if (planet.shape.kind === 'round') {
        const radius = planet.gravityRadius + 26 * presets[planet.preset].noise * planet.radiusScale;
        left = Math.min(left, planet.center.x - radius); right = Math.max(right, planet.center.x + radius);
        top = Math.min(top, planet.center.y - radius); bottom = Math.max(bottom, planet.center.y + radius);
      } else {
        left = Math.min(left, planet.center.x - planet.shapeBounds.halfWidth); right = Math.max(right, planet.center.x + planet.shapeBounds.halfWidth);
        top = Math.min(top, planet.center.y - planet.shapeBounds.halfHeight); bottom = Math.max(bottom, planet.center.y + planet.shapeBounds.halfHeight);
      }
    }
    for (const hazard of this.level.hazards ?? []) {
      const x = CENTER.x + (hazard.type === 'gravity-well' ? hazard.offset.x : 0);
      const y = CENTER.y + (hazard.type === 'gravity-well' ? hazard.offset.y : 0);
      left = Math.min(left, x - hazard.radius); right = Math.max(right, x + hazard.radius);
      top = Math.min(top, y - hazard.radius); bottom = Math.max(bottom, y + hazard.radius);
    }
    if (!Number.isFinite(left)) { left = CENTER.x - WORLD_HALF; right = CENTER.x + WORLD_HALF; top = CENTER.y - WORLD_HALF; bottom = CENTER.y + WORLD_HALF; }
    const padding = this.level.cameraFrame.padding;
    if (this.level.worldHalf === undefined) {
      this.worldHalf = Math.max(this.worldHalf, Math.max(CENTER.x - left, right - CENTER.x, CENTER.y - top, bottom - CENTER.y) + padding + 120);
    }
    return { center: { x: (left + right) / 2, y: (top + bottom) / 2 }, bounds: { left, top, width: right - left, height: bottom - top }, padding, legacyFraming: this.level.worldHalf === undefined };
  }

  private triggerSuddenDeath(): void {
    this.suddenDeathStarted = true;
    this.hint.setText(t('suddenDeathStarted')).setVisible(true);
    this.time.delayedCall(1800, () => { if (this.hint.active) this.hint.setText(t('gameHint')).setVisible(state.settings.showHints); });
    if (this.match.scheme.suddenDeath === 'atmosphere') this.shrinkAtmosphere();
    else if (this.match.scheme.suddenDeath === 'oneHp') {
      for (const actor of this.actors) if (actor.hp > 0 && !actor.spawnShield) actor.hp = 1;
    } else if (this.match.scheme.suddenDeath === 'plague') {
      for (const actor of this.actors) if (actor.hp > 0 && !actor.spawnShield) {
        applyPoison(this.statuses[actor.id] ??= {}, 4, 3);
        if (this.match.mode === 'deathmatch') { delete this.statusSources[actor.id]; delete this.statusActorSources[actor.id]; }
      }
    }
  }

  private atmosphereFloor(): number {
    if (this.terrain.planets.length === 1) return 360;
    return Math.ceil(Math.max(360, ...this.terrain.planets.map((planet) =>
      Math.max(Math.abs(planet.center.x - CENTER.x), Math.abs(planet.center.y - CENTER.y)) + planet.gravityRadius * 0.97,
    )));
  }

  private shrinkAtmosphere(): void {
    if (this.level.gravity?.kind === 'flat' && this.terrain.waterLevel !== undefined && this.terrain.flatWorld) {
      this.terrain.waterLevel -= Math.max(24, Math.ceil(this.terrain.flatWorld.bounds.height * 0.035));
      this.drawFlatWater();
      return;
    }
    const shrinkSpeed = Math.max(80, Math.ceil((this.level.worldHalf ?? WORLD_HALF) * 0.05));
    this.worldHalf = Math.max(Math.min(this.atmosphereFloor(), this.worldHalf), this.worldHalf - shrinkSpeed);
    this.drawStaticHazards();
  }

  private announceTurn(name: string, teamIndex: number): void {
    const active = this.actors[this.turns.active];
    name = `${teamPatternMark(teamIndex)} ${name}${active ? ` · ${active.displayName}\n${t(getSpeciesDef(this.match.teams[active.team]!.species).passive.traitTextKey)}` : ''}`;
    const seconds = this.match.scheme.hotSeatHandoffSec;
    if (this.online || seconds === 0) { this.pendingTurnBanner = name; return; }
    this.handoffBanner.setText(`${t('nextPlayer')}: ${name}`).setVisible(true);
    this.time.delayedCall(seconds * 1000, () => { if (this.handoffBanner.active) this.handoffBanner.setVisible(false); });
  }

  update(_time: number, delta: number): void {
    if (!this.sceneReady) return;
    this.updatePad(delta);
    if (this.weaponMenu?.isOpen && !this.canOpenWeaponMenu()) this.weaponMenu.close();
    this.updatePerfOverlay(delta);
    const fastForwardReplay = Boolean(this.replay && !this.ending);
    sfx.setReplayMuted(fastForwardReplay);
    this.particles.setReplaySuppressed(fastForwardReplay);
    if (fastForwardReplay) {
      for (let i = 0; i < 2000 && this.replay && !this.ending; i++) {
        if (++this.replay.ticks > 1000000) {
          console.error(`replay mismatch turn ${this.actions.length}: simulation did not finish`);
          this.replay = null; this.inputSource = this.liveInput; break;
        }
        this.fixedUpdate(0);
      }
      this.renderFrame(_time, delta);
      this.updatePerformanceGuardian(delta);
      return;
    }
    if (!this.ending) {
      this.frameAccumulator += Math.min(delta, 100);
      while (this.frameAccumulator >= 1000 / 60) {
        this.frameAccumulator -= 1000 / 60;
        this.fixedUpdate(_time);
        if (this.ending) break;
      }
    }
    this.updatePerformanceGuardian(delta);
    this.renderFrame(_time, delta);
  }

  private playWeaponSound(id: string, event: WeaponSoundEvent, position: Vec2): void {
    if (this.replay) return;
    const view = this.cameras.main.worldView;
    sfx.playWeapon(id, event, position.x, position.y, view.centerX, view.centerY, view.width);
  }

  private playSprayImpact(id: 'insecticide' | 'flamethrower', position: Vec2): void {
    if (this.replay || this.time.now - this.sprayImpactAt < 140) return;
    this.sprayImpactAt = this.time.now;
    this.playWeaponSound(id, 'impact', position);
    this.weaponImpactFx(id, position);
  }

  private weaponImpactFx(id: string, position: Vec2): void {
    if (this.replay || !this.lightRig.high || this.autoQualityDowngraded) return;
    this.weaponFx.impact(id, position, this.time.now, this.actors[this.turns.active]?.position ?? position);
  }

  private updateWeaponTrails(now: number): void {
    if (this.replay || !this.lightRig.high || this.autoQualityDowngraded || !this.weaponFx.beginTrails(now)) return;
    for (let index = 0; index < this.projectiles.bodyCount; index++) {
      const body = this.projectiles.bodyAt(index);
      if (body) {
        const ownerTeam = this.actors.find((actor) => actor.id === body.ownerId)?.team;
        const tint = ownerTeam === undefined ? undefined : this.profileForTeam(ownerTeam).trailTint;
        this.weaponFx.trail(body.weaponId, body.pos, body.vel.x, body.vel.y, tint);
      }
    }
    for (let index = 0; index < this.objects.bodies.length; index++) {
      const body = this.objects.bodies[index]!;
      if (body.kind === 'blast_cocoon' || body.kind === 'antlion_pit' && body.data.triggered) this.weaponFx.trail(body.kind, body.pos);
    }
    for (let index = 0; index < this.simParticles.pool.length; index++) {
      const particle = this.simParticles.pool[index];
      if (particle && index % 8 === 0) {
        const id = this.sprayWeaponByTurn.get(particle.data.spray);
        if (id) this.weaponFx.trail(id, particle);
      }
    }
    const active = this.actors[this.turns.active];
    if (this.wingActive && active) this.weaponFx.trail('wings', active.position, active.velocity.x, active.velocity.y);
  }

  private syncWeaponFlightSounds(): void {
    if (this.replay) { sfx.stopAllWeaponFlights(); return; }
    const view = this.cameras.main.worldView;
    sfx.beginWeaponFlightFrame();
    for (let index = 0; index < this.projectiles.bodyCount; index++) {
      const body = this.projectiles.bodyAt(index);
      if (body) sfx.updateWeaponFlight(Number(body.id), body.weaponId, body.pos.x, body.pos.y, view.centerX, view.centerY, view.width);
    }
    for (let index = 0; index < this.objects.bodies.length; index++) {
      const body = this.objects.bodies[index]!;
      if (body.kind === 'blast_cocoon' || body.kind === 'antlion_pit' && body.data.triggered) {
        sfx.updateWeaponFlight(-1000000 - body.id, body.kind, body.pos.x, body.pos.y, view.centerX, view.centerY, view.width);
      }
    }
    const active = this.actors[this.turns.active];
    if (this.sprayMs >= 0 && active && (this.weapon.id === 'insecticide' || this.weapon.id === 'flamethrower')) {
      const upX = active.localUp.x; const upY = active.localUp.y;
      const cosine = Math.cos(active.aimAngle); const sine = Math.sin(active.aimAngle);
      const directionX = upX * cosine - upY * sine; const directionY = upX * sine + upY * cosine;
      sfx.updateWeaponFlight(-2000000000, this.weapon.id, active.position.x + (upX + directionX) * 20, active.position.y + (upY + directionY) * 20, view.centerX, view.centerY, view.width);
    }
    if (this.wingActive && active) sfx.updateWeaponFlight(-2000000001, 'wings', active.position.x, active.position.y, view.centerX, view.centerY, view.width);
    sfx.endWeaponFlightFrame();
  }

  private updatePad(delta: number): void {
    const devices = livePads();
    this.polledGamepads = devices;
    let lastDeviceConnected = !this.lastInputDeviceKey;
    for (const device of devices) if (device?.connected && deviceProfileKey(device.id) === this.lastInputDeviceKey) lastDeviceConnected = true;
    if (!lastDeviceConnected) {
      this.lastInputPad = false; this.lastInputDeviceKey = ''; markLastUsedDevice(null); this.refreshControlsHelp(); this.updateGameHint();
    }
    const connected = this.sparePadDevices;
    connected.clear();
    for (const device of devices) if (device?.connected && device.mapping === 'standard') connected.add(device.index);
    for (const id of connected) if (!this.padDevices.has(id)) this.showPadToast(t('padConnected'));
    for (const id of this.padDevices) if (!connected.has(id)) this.showPadToast(t('padDisconnected'));
    this.sparePadDevices = this.padDevices;
    this.padDevices = connected;
    this.sparePadDevices.clear();
    const connectedJoysticks = this.spareJoystickDevices;
    connectedJoysticks.clear();
    for (const device of devices) {
      if (!device?.connected || device.mapping === 'standard') continue;
      const identity = deviceProfileKey(device.id);
      connectedJoysticks.add(identity);
      if (!this.joystickDevices.has(identity)) this.showPadToast(`${t('joystick')} ${joystickLabel(device.id)} · ${t('deviceConnected')}`);
    }
    for (const key of this.joystickDevices) {
      if (connectedJoysticks.has(key)) continue;
      this.showPadToast(`${t('joystick')} ${joystickLabel(key.slice(key.indexOf('|') + 1))} · ${t('deviceDisconnected')}`);
    }
    this.spareJoystickDevices = this.joystickDevices;
    this.joystickDevices = connectedJoysticks;
    this.spareJoystickDevices.clear();
    copyPadSnapshot(this.padSnapshot, this.previousPad);
    const profiles = state.settings.controls.devices ?? {};
    readStandardPad(devices, this.padSnapshot, profiles);
    readJoystickProfiles(devices, profiles, actions, this.padSnapshot, this.onUncalibratedJoystick);
    const pad = this.padSnapshot;
    if (this.joystickWizardOpen) return;
    if (padInUse(pad) && pad.deviceKey && !this.controlsEditorOpen) {
      if (!this.lastInputPad || this.lastInputDeviceKey !== pad.deviceKey) {
        this.lastInputPad = true; this.lastInputDeviceKey = pad.deviceKey;
        markLastUsedDevice(pad.deviceKey, pad.deviceKind === 'standard');
        this.refreshControlsHelp(); this.updateGameHint();
      }
    }
    if (pad.throttle !== null) this.cameraRig.setThrottle(pad.throttle);
    const padBindings = padBindingsFor(state.settings.controls);
    const pressed = (action: Action): boolean => padActionDown(pad, action, padBindings) && !padActionDown(this.previousPad, action, padBindings);
    if (!this.controlsEditorOpen && pressed('help')) { this.controlsHelpVisible = !this.controlsHelpVisible; this.controlsHelp.setVisible(this.controlsHelpVisible); }
    if (this.controlsEditorOpen || !this.canControlActive() || this.isReplayInput()) return;
    const newly = (button: 'A' | 'LB' | 'RB' | 'Up' | 'Down'): boolean => pad.buttons.has(button) && !this.previousPad.buttons.has(button);
    this.cameraRig.pan(pad.rightX, pad.rightY, delta);
    if (pressed('pause')) {
      if (!this.weaponMenu.close()) {
        if (this.online) this.requestOnlineExit();
        else { this.charging = false; this.fireHeld = true; this.cancelCharge = true; this.toggleChargeHeld = false; this.toggleFireDown = true; this.scene.pause(); this.scene.launch('Pause'); }
      }
      return;
    }
    if (pressed('centerCamera')) this.cameraRig.centerOnActive();
    if (pressed('frame')) this.cameraRig.key('z');
    if (pressed('zoomIn')) this.cameraRig.key('+');
    if (pressed('zoomOut')) this.cameraRig.key('-');
    const both = pad.buttons.has('LB') && pad.buttons.has('RB');
    if (both && !(this.previousPad.buttons.has('LB') && this.previousPad.buttons.has('RB'))) this.cameraRig.key('z');
    const panelPressed = pressed('weaponPanel');
    if (panelPressed) {
      if (this.weaponMenu.isOpen) this.weaponMenu.close();
      else this.weaponMenu.toggle();
    } else if (this.weaponMenu.isOpen) {
      if (newly('Up')) this.weaponMenu.padMove(-1);
      if (newly('Down')) this.weaponMenu.padMove(1);
      if (newly('A')) this.weaponMenu.padPick();
    } else if (!both && newly('LB')) this.cycleWeapon(-1);
    else if (!both && pressed('nextWeapon')) this.cycleWeapon(1);
    for (const category of weaponCategories) if (pressed(category.action)) this.selectWeaponCategory(category.action);
    if (this.canOpenWeaponMenu() && this.match.scheme.fuseChoice !== 'fixed' && this.weapon.fuse?.selectable) {
      for (let seconds = 1; seconds <= 5; seconds++) if (pressed(`fuse${seconds}` as Action)) this.fuseMs = seconds * 1000;
      if (pressed('bounceToggle')) this.bounceMode = this.bounceMode === 'low' ? 'high' : 'low';
    }
  }

  getPolledGamepads(): readonly (Gamepad | null)[] { return this.polledGamepads; }

  applyGraphicsSettings(resetAutoQuality = false): void {
    if (!this.postFx) return;
    if (resetAutoQuality || state.settings.quality !== 'auto') this.autoQualityDowngraded = false;
    applyFpsLimit(this.game);
    const high = effectiveQuality(this.game) === 'high' && !this.autoQualityDowngraded;
    this.postFx.configure({ high, reducedMotion: state.settings.reducedMotion, enabled: state.settings.postProcessing, heatEffects: state.settings.heatEffects });
    this.lightRig.setQuality(high);
    this.lightRig.setDynamicEnabled(state.settings.dynamicLights);
    this.lightRig.setImpactFlashes(state.settings.impactFlashes);
    this.shadowRig.setEnabled(state.settings.shadows);
    this.particles.setPerformanceLow(this.autoQualityDowngraded);
    this.particles.setDensity(state.settings.particleDensity);
    this.particles.setImpactFlashes(state.settings.impactFlashes);
    this.backdrop.setQuality(high);
    this.backdrop.setParallaxEnabled(state.settings.backgroundParallax);
    this.backdrop.setParticleDensity(state.settings.particleDensity);
  }

  applyAccessibilitySettings(): void {
    if (!this.cameraRig) return;
    this.cameraRig.setShakeScale(shakeScale());
    this.cameraRig.setReducedMotion(state.settings.reducedMotion);
    this.backdrop?.setReducedMotion(state.settings.reducedMotion);
    this.postFx?.configure({ reducedMotion: state.settings.reducedMotion });
    this.lightRig?.setFlashReduction(state.settings.flashReduction);
    this.particles?.setFlashReduction(state.settings.flashReduction);
    this.hud?.applyAccessibility(this.match.teams.length);
    this.weaponMenu?.setTextScale(state.settings.textSize / 100);
    this.barkBubble?.setFontSize(accessibleTextSize(18)).setBackgroundColor(state.settings.highContrastHud ? '#000000' : '#fff2d6').setColor(state.settings.highContrastHud ? '#ffffff' : '#172132');
    this.wingLabel?.setFontSize(accessibleTextSize(24));
    this.motionWarning?.setFontSize(accessibleTextSize(22));
    this.handoffBanner?.setFontSize(accessibleTextSize(38));
    this.hint?.setFontSize(accessibleTextSize(28));
    for (const actor of this.actors) {
      if (actor.label.active) actor.label.setFontSize(accessibleTextSize(18)).setBackgroundColor(state.settings.highContrastHud ? '#000000' : '#18212c');
      actor.labelColorValue = -1;
      const stone = actor.tombstoneView;
      if (stone?.active) {
        const alpha = stone.alpha; const scale = stone.scaleX;
        stone.destroy();
        const color = teamDisplayColor(this.match.teams[actor.team]!.color, actor.team);
        actor.tombstoneView = createTombstone(this, actor.position, actor.tombstone, color)
          .setPosition(actor.position.x + actor.localUp.x * 17, actor.position.y + actor.localUp.y * 17)
          .setRotation(Math.atan2(actor.localUp.y, actor.localUp.x) + Math.PI / 2).setAlpha(alpha).setScale(scale);
        this.worldLayer.add(actor.tombstoneView);
      }
    }
  }

  private handleDeviceShellPortrait(visible: boolean): void {
    if (!visible || this.online || this.ending || this.joystickWizardOpen || this.scene.isActive('Pause')) return;
    this.charging = false; this.fireHeld = true; this.cancelCharge = true; this.toggleChargeHeld = false; this.toggleFireDown = true;
    this.scene.pause(); this.scene.launch('Pause');
  }


  private showPadToast(message: string, onClick?: () => void): void {
    const toast = this.add.text(WIDTH / 2, 170, message, { ...textStyle(accessibleTextSize(22)), backgroundColor: '#182736', padding: { x: 16, y: 9 } })
      .setOrigin(0.5).setDepth(15000);
    if (onClick) toast.setInteractive({ useHandCursor: true }).on('pointerdown', onClick);
    this.uiLayer.add(toast);
    this.tweens.add({ targets: toast, alpha: 0, delay: 2200, duration: 300, onComplete: () => toast.destroy() });
  }

  private cycleWeapon(direction: -1 | 1): void {
    if (!this.canOpenWeaponMenu()) return;
    const actor = this.actors[this.turns.active];
    if (!actor) return;
    const weapons = this.availableWeapons().filter((weapon) => {
      const stock = this.inventory[actor.team]?.[weapon.id];
      return stock && stock.ammo !== 0 && stock.delay === 0;
    });
    if (!weapons.length) return;
    const index = weapons.findIndex((weapon) => weapon.id === this.weapon.id);
    const weapon = weapons[(index + direction + weapons.length) % weapons.length]!;
    if (weapon.id !== this.weapon.id) this.pendingWeapon = weapon.id;
    this.showWeaponToast(weapon);
  }

  private updatePerformanceGuardian(delta: number): void {
    if (this.autoQualityDowngraded || state.settings.quality !== 'auto' || effectiveQuality(this.game) !== 'high' || this.ending) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      this.guardianSamples.length = 0; this.guardianLastCheck = 0; this.lowFpsMs = 0;
      return;
    }
    this.guardianClock += Math.max(0, delta);
    if (this.guardianClock < this.guardianIgnoreUntil) {
      this.guardianSamples.length = 0; this.lowFpsMs = 0;
      return;
    }
    this.guardianSamples.push({ at: this.guardianClock, ms: delta });
    while (this.guardianSamples.length > 1 && this.guardianSamples[1]!.at <= this.guardianClock - 5000) this.guardianSamples.shift();
    const firstSample = this.guardianSamples[0];
    if (!firstSample || this.guardianClock - firstSample.at < 5000) return;
    if (!this.guardianLastCheck) {
      this.guardianLastCheck = this.guardianClock;
      return;
    }
    const elapsed = this.guardianClock - this.guardianLastCheck;
    if (elapsed < 250) return;
    this.guardianLastCheck = this.guardianClock;
    const frameTimes = this.guardianSamples.map((sample) => sample.ms).sort((a, b) => a - b);
    const middle = Math.floor(frameTimes.length / 2);
    const medianMs = frameTimes.length % 2 ? frameTimes[middle]! : (frameTimes[middle - 1]! + frameTimes[middle]!) / 2;
    if (medianMs > 22) this.lowFpsMs += elapsed;
    else this.lowFpsMs = 0;
    if (this.lowFpsMs < 6000) return;

    this.autoQualityDowngraded = true;
    console.info('[perf] auto quality → low', medianMs);
    this.postFx.setQuality(false);
    this.lightRig.setQuality(false);
    this.backdrop.setQuality(false);
    this.particles.setPerformanceLow();
    const toast = this.add.text(WIDTH / 2, 78, t('qualityReduced'), {
      ...textStyle(accessibleTextSize(24)), backgroundColor: '#182736',
      padding: { x: 18, y: 12 }, align: 'center',
    }).setOrigin(0.5).setDepth(10000);
    this.uiLayer.add(toast);
    this.tweens.add({ targets: toast, alpha: 0, delay: 2600, duration: 450, onComplete: () => toast.destroy() });
  }

  private suspendPerformanceGuardian(duration: number): void {
    this.guardianIgnoreUntil = Math.max(this.guardianIgnoreUntil, this.guardianClock + duration);
    this.guardianSamples.length = 0;
    this.guardianLastCheck = 0;
    this.lowFpsMs = 0;
  }

  private armCameraReveal(cameras: Phaser.Cameras.Scene2D.Camera[], cover: Phaser.GameObjects.Graphics): void {
    let renderedFrames = 0;
    const onPostRender = (): void => {
      if (++renderedFrames < 2) return;
      this.game.events.off(Phaser.Core.Events.POST_RENDER, onPostRender);
      this.guardianIgnoreUntil = this.guardianClock;
      this.suspendPerformanceGuardian(3000);
      cameras.forEach((camera) => camera.fadeIn(350, 0, 0, 0));
      this.tweens.add({ targets: cover, alpha: 0, duration: 350, onComplete: () => cover.destroy() });
    };
    this.game.events.on(Phaser.Core.Events.POST_RENDER, onPostRender);
    this.events.once('shutdown', () => this.game.events.off(Phaser.Core.Events.POST_RENDER, onPostRender));
  }

  private setPerfOverlay(enabled: boolean): void {
    this.perfEnabled = enabled;
    if (!enabled) {
      this.perfOverlay?.destroy();
      this.perfOverlay = null;
      this.perfSamples.length = 0;
      return;
    }
    if (this.perfOverlay?.active || !this.uiLayer) return;
    this.perfOverlay = this.add.text(WIDTH - 24, 20, 'FPS -- · AVG -- ms · MAX -- ms', {
      ...textStyle(18), backgroundColor: '#101a28', padding: { x: 10, y: 7 },
    }).setOrigin(1, 0).setScrollFactor(0).setDepth(90000);
    this.uiLayer.add(this.perfOverlay);
  }

  private updatePerfOverlay(delta: number): void {
    if (!this.perfOverlay?.active) return;
    this.perfClock += Math.max(0, delta);
    this.perfSamples.push({ at: this.perfClock, ms: delta });
    while (this.perfSamples.length && this.perfSamples[0]!.at < this.perfClock - 1000) this.perfSamples.shift();
    if (this.perfClock - this.perfLastUpdate < 250) return;
    this.perfLastUpdate = this.perfClock;
    let total = 0; let maximum = 0;
    for (const sample of this.perfSamples) {
      total += sample.ms;
      maximum = Math.max(maximum, sample.ms);
    }
    const average = this.perfSamples.length ? total / this.perfSamples.length : 0;
    this.perfOverlay.setText(`FPS ${average ? Math.round(1000 / average) : 0} · AVG ${average.toFixed(1)} ms · MAX ${maximum.toFixed(1)} ms`);
  }

  private drawOnlineControls(): void {
    this.onlineStatus = this.add.text(35, 125, '', { ...textStyle(27, { color: '#72e0cb' }), backgroundColor: '#101a28', padding: { x: 14, y: 10 } });
    this.onlineExitButton = this.add.text(WIDTH - 35, 125, t('leaveOnline'), { ...textStyle(24), backgroundColor: '#20354b', padding: { x: 18, y: 12 } }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    this.onlineConfirmText = this.add.text(WIDTH / 2, 850, t('confirmLeave'), { ...textStyle(30), backgroundColor: '#101a28', padding: { x: 24, y: 14 } }).setOrigin(0.5).setVisible(false);
    this.onlineConfirmButton = this.add.text(790, 930, t('confirm'), { ...textStyle(26), backgroundColor: '#a43e4b', padding: { x: 24, y: 14 } }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setVisible(false);
    this.onlineCancelButton = this.add.text(1130, 930, t('cancel'), { ...textStyle(26), backgroundColor: '#20354b', padding: { x: 24, y: 14 } }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setVisible(false);
    this.onlineDesyncText = this.add.text(35, 92, '', { ...textStyle(21, { color: '#ffd36e' }), backgroundColor: '#1e1a12', padding: { x: 10, y: 7 } }).setVisible(false);
    this.onlineDisconnectTitle = this.add.text(WIDTH / 2, 360, t('opponentDisconnected'), { ...textStyle(44, { color: '#ffd36e' }), backgroundColor: '#101a28', padding: { x: 24, y: 14 } }).setOrigin(0.5).setVisible(false);
    this.onlineWinButton = this.add.text(790, 455, t('abandonWin'), { ...textStyle(26), backgroundColor: '#27755d', padding: { x: 22, y: 14 } }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setVisible(false);
    this.onlineDisconnectButton = this.add.text(1130, 455, t('leaveOnline'), { ...textStyle(26), backgroundColor: '#20354b', padding: { x: 22, y: 14 } }).setOrigin(0.5).setInteractive({ useHandCursor: true }).setVisible(false);
    this.onlineConfirmButton.on('pointerdown', () => this.exitOnline());
    this.onlineCancelButton.on('pointerdown', () => this.requestOnlineExit());
    this.onlineWinButton.on('pointerdown', () => { void this.winByAbandonment(); });
    this.onlineDisconnectButton.on('pointerdown', () => this.requestOnlineExit());
    this.uiLayer.add([this.onlineStatus, this.onlineExitButton, this.onlineConfirmText, this.onlineConfirmButton, this.onlineCancelButton, this.onlineDesyncText, this.onlineDisconnectTitle, this.onlineWinButton, this.onlineDisconnectButton]);
    this.updateOnlineStatus();
  }

  private updateOnlineStatus(): void {
    if (!this.onlineStatus?.active) return;
    const active = this.actors[this.turns.active];
    const activeTeam = active ? this.match.teams[active.team] : undefined;
    const waitingText = this.match.teams.length > 2 && activeTeam
      ? t('teamTurn').replace('{team}', activeTeam.name)
      : t('opponentTurn');
    this.onlineStatus.setText(this.onlineNotice || (active?.team === this.onlineTeam ? t('yourTurn') : waitingText));
    this.onlineConfirmText?.setVisible(this.onlineExitConfirm);
    this.onlineConfirmButton?.setVisible(this.onlineExitConfirm);
    this.onlineCancelButton?.setVisible(this.onlineExitConfirm);
    this.onlineDesyncText?.setVisible(this.onlineDesyncText.text.length > 0);
    this.onlineDisconnectTitle?.setVisible(this.onlineDisconnected);
    this.onlineWinButton?.setVisible(this.onlineDisconnected);
    this.onlineDisconnectButton?.setVisible(this.onlineDisconnected);
  }

  private requestOnlineExit(): void {
    this.onlineExitConfirm = !this.onlineExitConfirm;
    this.updateOnlineStatus();
  }

  private exitOnline(): void {
    if (!this.online) return;
    void onlineRequest(`/api/rooms/${this.onlineRoomCode}/forfeit`, { playerToken: this.onlinePlayerToken }).catch(() => undefined);
    this.clearOnlineSession();
    const url = new URL(window.location.href); url.searchParams.delete('room'); window.history.replaceState({}, '', url.toString());
    this.scene.start('MainMenu');
  }

  private clearOnlineSession(): void {
    sessionStorage.removeItem('killsect.online.room');
    sessionStorage.removeItem('killsect.online.token');
  }

  private canControlActive(): boolean {
    const active = this.actors[this.turns?.active];
    if (!this.online && active && this.match.teams[active.team]?.controller === 'cpu') return false;
    return !this.online || (this.actors[this.turns?.active]?.team === this.onlineTeam && !this.onlineReplayAction);
  }

  private gameHintText(): string {
    if (this.touchUi) return t('touchGameHint');
    if (this.lastInputPad) {
      const profile = this.lastInputDeviceKey ? state.settings.controls.devices?.[this.lastInputDeviceKey] : undefined;
      const keyFor = (action: Action): string => profile
        ? deviceActionGlyph(profile, action)?.label ?? '—'
        : padBindingsFor(state.settings.controls)[action] ?? '—';
      return t(profile ? 'gameHintJoystick' : 'gameHintPad').replace(/\{(left|up|jump|fire|pause|panel)\}/g, (_match, name: string) => {
        const action = name === 'left' ? 'walkLeft' : name === 'up' ? 'aimUp' : name === 'panel' ? 'weaponPanel' : name as Action;
        return keyFor(action);
      });
    }
    const hint = t(state.settings.controls.profile === 'artillery' ? 'gameHintArtillery' : 'gameHint');
    const panelKey = bindingsFor(state.settings.controls).weaponPanel.map(formatKeyCode).join(' / ') || '—';
    return hint.replace('{panel}', panelKey);
  }

  private refreshControlsHelp(): void {
    this.controlsHelp?.destroy();
    const deviceProfile = this.lastInputDeviceKey ? state.settings.controls.devices?.[this.lastInputDeviceKey] ?? null : null;
    this.controlsHelp = createControlsHelp(this, this.uiLayer, {
      x: WIDTH / 2, y: HEIGHT / 2, width: 1450, height: 800, background: true, title: true, rowHeight: 28, fontSize: 17,
      onRebind: () => this.openControlsEditor(), gamepad: this.lastInputPad && !deviceProfile, deviceProfile: this.lastInputPad ? deviceProfile : null,
    }).setVisible(this.controlsHelpVisible).setDepth(20000);
  }

  private openControlsEditor(): void {
    if (this.controlsEditorOpen) return;
    this.controlsEditorOpen = true;
    if (this.canControlActive() && !this.isReplayInput()) this.cancelCharge = true;
    this.controlsHelpVisible = false;
    this.controlsHelp.setVisible(false);
    this.scene.launch('Controls', { caller: 'Game' });
  }

  private updateMatchKeyCapture(controls: typeof state.settings.controls): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const codes = [...new Set([...Object.values(bindingsFor(controls)).flat(), 'F5'])]
      .map(codeKeyCode).filter((code): code is number => code !== undefined);
    const add = codes.filter((code) => !this.capturedMatchKeyCodes.includes(code));
    const remove = this.capturedMatchKeyCodes.filter((code) => !codes.includes(code));
    if (add.length) keyboard.addCapture(add);
    if (remove.length) keyboard.removeCapture(remove);
    this.capturedMatchKeyCodes = codes;
  }

  private showControlsFirstHint(): void {
    if (state.settings.controlsHelpSeen) return;
    state.settings.controlsHelpSeen = true;
    saveSettings();
    const hint = this.add.text(WIDTH / 2, 125, t('controlsFirstHint'), {
      ...textStyle(22), backgroundColor: '#182736', padding: { x: 16, y: 9 },
    }).setOrigin(0.5).setDepth(15000);
    this.uiLayer.add(hint);
    this.time.delayedCall(10000, () => this.tweens.add({ targets: hint, alpha: 0, duration: 300, onComplete: () => hint.destroy() }));
  }

  private updateGameHint(): void {
    if (!this.hint?.active) return;
    const text = this.gameHintText();
    if (this.hint.text !== text) this.hint.setText(text);
  }

  private updateTouchUi(): void {
    const preference = state.settings.touchControls;
    const enabled = preference === 'on' || (preference === 'auto' && (this.autoTouchActivated || isTouchDevice()));
    if (this.touchUi !== enabled) {
      this.touchUi = enabled;
      this.weaponMenu?.setTouchMode(enabled);
      if (enabled) this.createTouchButtons();
      else {
        this.touchUiLayer?.setVisible(false);
        this.touchFly = false; this.touchWalk = 0; this.touchFire = false;
      }
    } else if (enabled && !this.touchUiCreated) {
      this.weaponMenu?.setTouchMode(true);
      this.createTouchButtons();
    }
    if (this.touchUiLayer) this.touchUiLayer.setVisible(enabled);
    this.updateGameHint();
  }

  private createTouchButtons(): void {
    if (this.touchUiCreated || !this.touchUi) return;
    this.touchUiCreated = true;
    const controls = this.add.container(0, 0);
    this.touchUiLayer = controls;
    this.uiLayer.add(controls);
    const addButton = (x: number, y: number, size: number, label: string, callback: () => void, pointerOut?: () => void): Phaser.GameObjects.Text => {
      const targetSize = Math.max(size, 120);
      const button = this.add.text(x, y, label, {
        ...textStyle(size >= 130 ? 25 : 28),
        backgroundColor: '#253d55', align: 'center', fixedWidth: targetSize, fixedHeight: targetSize,
        padding: { x: 8, y: 8 },
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      button.on('pointerdown', callback);
      if (pointerOut) button.on('pointerout', pointerOut);
      controls.add(button);
      return button;
    };
    addButton(125, 910, 104, '◀', () => { if (this.canControlActive() && !this.weaponMenu.isOpen) this.touchWalk = -1; }, () => { this.touchWalk = 0; });
    addButton(265, 910, 112, t('fly'), () => { if (this.canControlActive() && !this.weaponMenu.isOpen) this.touchFly = true; }, () => { this.touchFly = false; });
    addButton(405, 910, 104, '▶', () => { if (this.canControlActive() && !this.weaponMenu.isOpen) this.touchWalk = 1; }, () => { this.touchWalk = 0; });
    const fire = addButton(1780, 900, 140, t('fire'), () => {
      if (this.canControlActive() && !this.weaponMenu.isOpen) this.touchFire = true;
    });
    fire.setData('touchFire', true);
  }

  private canOpenWeaponMenu(): boolean {
    const active = this.actors[this.turns?.active];
    return !!active && active.hp > 0 && !this.ending && !this.pendingWeapon && !this.pendingSkip && !this.isReplayInput() && this.canControlActive() &&
      this.flow.shotMs < 0 && this.shotCount === 0 && !this.charging && this.sprayMs < 0 && this.turnTimeAvailable();
  }

  private isReplayInput(): boolean { return Boolean(this.replay || this.onlineReplayAction); }

  private currentReplayAction(): TurnAction | null {
    return this.onlineReplayAction ?? this.replay?.actions[this.actions.length] ?? null;
  }

  private async flushOnlineAction(): Promise<void> {
    if (!this.online || this.onlinePosting || !this.pendingOnlineActions.length) return;
    const generation = this.onlineGeneration;
    const action = this.pendingOnlineActions[0];
    this.onlinePosting = true;
    try {
      await onlineRequest(`/api/rooms/${this.onlineRoomCode}/actions`, { playerToken: this.onlinePlayerToken, action });
      if (generation !== this.onlineGeneration) return;
      this.pendingOnlineActions = this.pendingOnlineActions.filter((item) => item.seq !== action.seq);
      this.onlineLastSeq = Math.max(this.onlineLastSeq, action.seq);
      this.onlineNotice = '';
      await this.flushOnlineSnapshot();
    } catch (error) {
      if (generation === this.onlineGeneration && error instanceof OnlineApiError && error.status >= 400 && error.status < 500 && error.status !== 409) {
        console.error('Online action rejected', error);
        this.pendingOnlineActions = this.pendingOnlineActions.filter((item) => item.seq !== action.seq);
        this.showPadToast(t('onlineActionRejected'));
      } else if (generation === this.onlineGeneration && !(error instanceof OnlineApiError && error.status === 409)) this.onlineNotice = t('onlineNetworkError');
    } finally {
      if (generation === this.onlineGeneration) this.onlinePosting = false;
    }
  }

  private async pollOnline(): Promise<void> {
    if (!this.online || this.onlinePolling || (this.ending && this.onlineRecoverySeq === null) || !this.onlinePlayerToken) return;
    const generation = this.onlineGeneration;
    this.onlinePolling = true;
    try {
      await this.flushOnlineAction();
      if (generation !== this.onlineGeneration) return;
      await this.flushOnlineSnapshot();
      if (generation !== this.onlineGeneration) return;
      const snapshotQuery = this.onlineRecoverySeq === null ? '' : `&snapshotSince=${this.onlineRecoverySeq - 1}`;
      const result = await onlineRequest<{ room: { status: string; winnerTeam?: number; finishedReason?: string; players?: { id: string; team?: number; lastSeen?: number; forfeitedAtSeq?: number }[] }; serverNow?: number; actions?: TurnAction[]; snapshot?: { seq: number; hash: string; state: OnlineSnapshot } }>(
        `/api/rooms/${this.onlineRoomCode}/state?since=${this.onlineLastSeq}${snapshotQuery}`, undefined, this.onlinePlayerToken,
      );
      if (generation !== this.onlineGeneration) return;
      for (const player of result.room.players ?? []) {
        if (player.team !== undefined && player.forfeitedAtSeq !== undefined) {
          this.onlineForfeitSeqs.set(player.team, player.forfeitedAtSeq);
        }
      }
      if (result.room.status === 'finished' && result.room.winnerTeam !== undefined) {
        if (result.room.finishedReason === 'forfeit') {
          this.finishOnlineResult(result.room.winnerTeam, true);
          return;
        }
        this.onlineServerEnded = true;
      }
      const previousNotice = this.onlineNotice;
      this.onlineNotice = '';
      this.skipForfeitedActiveTurn();
      const rival = result.room.players?.find((player) => player.id !== this.onlinePlayerId);
      const active = this.actors[this.turns.active];
      const waitingOnRival = Boolean(active && active.team !== this.onlineTeam) || this.onlineRemoteWaitSince > 0;
      const rivalStale = result.serverNow === undefined
        ? Boolean(this.onlineRemoteWaitSince && Date.now() - this.onlineRemoteWaitSince >= this.match.turnTimeSec * 2000 + 45000)
        : result.serverNow - (rival?.lastSeen ?? result.serverNow) > 45000;
      if (!rivalStale || !waitingOnRival || this.onlineServerEnded) {
        this.onlineDisconnected = false;
      } else {
        this.onlineDisconnected = true;
        this.onlineNotice = t('opponentDisconnected');
      }
      for (const action of result.actions ?? []) {
        if (action.seq <= this.onlineLastSeq) continue;
        if (action.seq < this.actions.length) { this.onlineLastSeq = action.seq; continue; }
        if (this.onlineReplayAction) break;
        if (action.seq !== this.actions.length) {
          if (previousNotice !== t('onlineSyncError')) console.warn('Unexpected online action sequence', { expected: this.actions.length, received: action.seq });
          this.onlineNotice = t('onlineSyncError');
          break;
        }
        const active = this.actors[this.turns.active];
        if (!active || active.team === this.onlineTeam || action.team !== active.team || action.insectId !== this.turns.active) break;
        this.onlineReplayAction = action;
        if (!action.selects?.length && action.weaponId !== this.weapon.id) {
          this.weapon = this.weaponOr(action.weaponId);
          this.action.weaponId = this.weapon.id;
        }
        this.onlineRemoteWaitSince = 0;
        this.onlineDisconnected = false;
        this.inputSource = new ReplayInputSource(action, () => this.tick);
        this.onlineNotice = '';
        break;
      }
      if (this.onlineRecoverySeq !== null && result.snapshot?.seq === this.onlineRecoverySeq && result.snapshot.hash === result.snapshot.state.hash) {
        this.applyOnlineSnapshot(result.snapshot.state);
      }
    } catch (error) {
      if (generation === this.onlineGeneration && !(error instanceof OnlineApiError && error.status === 409)) this.onlineNotice = t('onlineNetworkError');
    } finally {
      if (generation === this.onlineGeneration) {
        this.onlinePolling = false;
        if (this.onlineRecoverySeq !== null && Date.now() >= this.onlineRecoveryDeadline) {
          this.onlineLastSeq = Math.max(this.onlineLastSeq, this.onlineRecoverySeq);
          this.onlineRecoverySeq = null;
          if (this.onlineRecoveryNeedsNextAction) this.startAction();
          this.onlineRecoveryNeedsNextAction = false;
          this.completePendingOnlineTerminal();
        }
        this.updateOnlineStatus();
      }
    }
  }

  private queueOnlineSnapshot(action: TurnAction): void {
    if (!this.online || action.team !== this.onlineTeam) return;
    this.pendingOnlineSnapshots = this.pendingOnlineSnapshots.filter((item) => item.seq !== action.seq);
    const state = this.createOnlineSnapshot(action);
    this.pendingOnlineSnapshots.push({ seq: action.seq, hash: action.hash, state });
    void this.flushOnlineSnapshot();
  }

  private createOnlineSnapshot(action: TurnAction): OnlineSnapshot {
    return structuredClone({
      seq: action.seq, hash: action.hash,
      actors: this.actors.map(({ id, position, velocity, hp, aimAngle, grounded, planetIndex, localUp, deadAt, waitingToRespawn, spawnShield }) => ({
        id, position: { x: position.x, y: position.y }, velocity: { x: velocity.x, y: velocity.y }, hp, aimAngle, grounded, planetIndex,
        localUp: { x: localUp.x, y: localUp.y }, deadAt, waitingToRespawn, spawnShield,
      })),
      turnManager: this.turns.snapshot(),
      flow: { round: this.flow.round, scores: this.flow.scores, matchMs: this.flow.matchMs, roundMs: this.flow.roundMs, turnMs: this.flow.turnMs, shotMs: this.flow.shotMs, settledMs: this.flow.settledMs, endWaitMs: this.flow.endWaitMs, killRepeatAvailable: this.flow.killRepeatAvailable, killRepeatSpent: this.flow.killRepeatSpent, repeatShotActive: this.flow.repeatShotActive, modeState: this.flow.modeSnapshot() },
      carves: this.terrain.carves, statuses: this.statuses, inventory: this.inventory, wind: this.wind, drag: this.weatherDrag,
      simParticles: this.simParticles.pool, worldObjects: this.objects.snapshot(), projectiles: this.projectiles.snapshot(),
      sprayHits: this.sprayHits, fireCooldown: this.fireCooldown, scorches: this.scorches, wingEnergy: this.wingEnergy,
      wingActive: this.wingActive, silkLines: this.silkLines, silkAmmo: this.silkAmmoSnapshot(),
      rallyUsed: this.rallyUsed, rallyHeld: this.rallyHeld,
      sprayMs: this.sprayMs, emitted: this.emitted, simTicks: this.simTicks, tick: this.tick,
      hitStop: this.hitStop, charging: this.charging, chargeMs: this.chargeMs, fireHeld: this.fireHeld, jumpHeld: this.jumpHeld,
      backflipHeld: this.backflipHeld, shotCount: this.shotCount,
      currentAction: this.action, matchStats: this.matchStats, damageSources: this.damageSources, damageActorSources: this.damageActorSources, actorKills: this.actorKills, statusSources: this.statusSources, statusActorSources: this.statusActorSources,
      suddenDeathStarted: this.suddenDeathStarted, worldHalf: this.worldHalf,
      biomeHazards: this.biomeHazards,
      ...(this.terrain.isFlat ? { flatWaterLevel: this.terrain.waterLevel } : {}),
      ...(this.level.motion?.length ? { levelMotion: this.levelMotion } : {}),
    });
  }

  private async flushOnlineSnapshot(): Promise<void> {
    if (!this.online || this.onlineSnapshotPosting || !this.pendingOnlineSnapshots.length) return;
    const generation = this.onlineGeneration;
    const snapshot = this.pendingOnlineSnapshots[0];
    this.onlineSnapshotPosting = true;
    try {
      await onlineRequest(`/api/rooms/${this.onlineRoomCode}/snapshot`, {
        playerToken: this.onlinePlayerToken, seq: snapshot.seq, hash: snapshot.hash, snapshot: snapshot.state,
      });
      if (generation !== this.onlineGeneration) return;
      this.pendingOnlineSnapshots = this.pendingOnlineSnapshots.filter((item) => item.seq !== snapshot.seq);
    } catch (error) {
      if (generation === this.onlineGeneration) {
        if (error instanceof OnlineApiError && error.status === 409 && /newer snapshot|conflicting snapshot/i.test(error.message)) {
          this.pendingOnlineSnapshots = this.pendingOnlineSnapshots.filter((item) => item.seq !== snapshot.seq);
        } else if (!(error instanceof OnlineApiError && error.status === 409)) this.onlineNotice = t('onlineNetworkError');
      }
    } finally {
      if (generation === this.onlineGeneration) this.onlineSnapshotPosting = false;
    }
  }

  private applyOnlineSnapshot(snapshot: OnlineSnapshot): void {
    if (snapshot.seq !== this.onlineRecoverySeq || (snapshot.currentAction.seq !== snapshot.seq + 1 && !this.pendingOnlineTerminal)) return;
    sfx.stopAllWeaponFlights();
    if (snapshot.levelMotion && this.level.motion?.length) {
      snapshot.levelMotion.offsets.forEach((offset, index) => {
        const previous = this.levelMotion.offsets[index] ?? { x: 0, y: 0 };
        this.translateMoon(index, offset.x - previous.x, offset.y - previous.y, false);
      });
      const previousSteps = this.levelMotion.steps;
      this.levelMotion = structuredClone(snapshot.levelMotion);
      this.syncBendMotion(previousSteps);
    }
    this.terrain.restoreCarves(snapshot.carves);
    if (snapshot.biomeHazards) this.biomeHazards = structuredClone(snapshot.biomeHazards);
    for (const saved of snapshot.actors) {
      const actor = this.actors.find((item) => item.id === saved.id);
      if (!actor) continue;
      actor.position.set(saved.position.x, saved.position.y); actor.velocity.set(saved.velocity.x, saved.velocity.y);
      actor.hp = saved.hp; actor.aimAngle = saved.aimAngle; actor.grounded = saved.grounded;
      actor.planetIndex = saved.planetIndex ?? 0;
      actor.localUp.set(saved.localUp.x, saved.localUp.y); actor.deadAt = saved.deadAt;
      actor.waitingToRespawn = saved.waitingToRespawn ?? false; actor.spawnShield = saved.spawnShield ?? false;
      actor.marker.setVisible(actor.hp > 0);
      if (actor.hp > 0 && !actor.label.active) {
        actor.label = this.add.text(0, 0, actor.labelText, { ...textStyle(18, { color: actor.labelColor }) }).setOrigin(0.5, 1);
        this.worldLayer.add(actor.label);
      } else if (actor.hp <= 0 && actor.label.active) actor.label.destroy();
    }
    this.turns.restore(snapshot.turnManager);
    this.round = snapshot.flow.round; this.scores = [...snapshot.flow.scores]; this.matchMs = snapshot.flow.matchMs; this.roundMs = snapshot.flow.roundMs;
    this.flow.round = snapshot.flow.round; this.flow.scores = this.scores; this.flow.matchMs = snapshot.flow.matchMs; this.flow.roundMs = snapshot.flow.roundMs;
    this.flow.turnMs = snapshot.flow.turnMs; this.flow.shotMs = snapshot.flow.shotMs;
    this.flow.settledMs = snapshot.flow.settledMs; this.flow.endWaitMs = snapshot.flow.endWaitMs;
    this.flow.killRepeatAvailable = snapshot.flow.killRepeatAvailable; this.flow.killRepeatSpent = snapshot.flow.killRepeatSpent; this.flow.repeatShotActive = snapshot.flow.repeatShotActive;
    this.flow.restoreModeSnapshot(snapshot.flow.modeState);
    this.suddenDeathStarted = snapshot.suddenDeathStarted; this.worldHalf = snapshot.worldHalf;
    if (this.terrain.isFlat && snapshot.flatWaterLevel !== undefined) {
      this.terrain.waterLevel = snapshot.flatWaterLevel;
      this.drawFlatWater();
    }
    this.drawStaticHazards();
    this.inventory = snapshot.inventory.map((team, index) => ({
      ...team, silk_line: team.silk_line ?? this.inventory[index]?.silk_line ?? { ammo: 2, delay: 0 },
    }));
    if (snapshot.silkAmmo) snapshot.silkAmmo.forEach((ammo, index) => {
      const stock = this.inventory[index]?.silk_line;
      if (stock) stock.ammo = ammo;
    });
    const savedSilkLines = snapshot.silkLines ?? snapshot.currentAction.reserved?.silkLines;
    this.silkLines = savedSilkLines && typeof savedSilkLines === 'object'
      ? structuredClone(savedSilkLines as Record<string, SilkLineState>) : {};
    this.silkTrackedAction = Object.keys(this.silkLines).length > 0;
    this.rallyUsed = snapshot.rallyUsed ?? Boolean(snapshot.currentAction.reserved?.rallyUsed);
    this.rallyHeld = snapshot.rallyHeld ?? Boolean(snapshot.currentAction.moves.at(-1)?.input.rally);
    this.statuses = structuredClone(snapshot.statuses);
    if (snapshot.matchStats) this.matchStats = structuredClone(snapshot.matchStats);
    if (snapshot.damageSources) this.damageSources = { ...snapshot.damageSources };
    if (snapshot.damageActorSources) this.damageActorSources = { ...snapshot.damageActorSources };
    if (snapshot.actorKills) this.actorKills = { ...snapshot.actorKills };
    if (snapshot.statusSources) this.statusSources = { ...snapshot.statusSources };
    if (snapshot.statusActorSources) this.statusActorSources = { ...snapshot.statusActorSources };
    this.wind = { ...snapshot.wind }; this.weatherDrag = snapshot.drag ?? 0; this.simParticles.restore(snapshot.simParticles); this.objects.restore(snapshot.worldObjects);
    this.clearObjectViews();
    this.projectiles.restore(snapshot.projectiles, (id) => this.weaponOr(id));
    this.sprayHits = structuredClone(snapshot.sprayHits); this.fireCooldown = { ...snapshot.fireCooldown };
    this.scorches = structuredClone(snapshot.scorches); this.wingEnergy = snapshot.wingEnergy; this.wingActive = snapshot.wingActive;
    this.sprayMs = snapshot.sprayMs; this.emitted = snapshot.emitted; this.simTicks = snapshot.simTicks; this.tick = snapshot.tick;
    this.hitStop = snapshot.hitStop; this.charging = snapshot.charging; this.chargeMs = snapshot.chargeMs;
    this.fireHeld = snapshot.fireHeld; this.jumpHeld = snapshot.jumpHeld; this.backflipHeld = snapshot.backflipHeld ?? false;
    this.shotCount = snapshot.shotCount; this.action = structuredClone(snapshot.currentAction);
    this.weapon = this.weaponOr(this.action.weaponId); this.turnRandom = matchRandom(this.roundSeed, this.action.seq, 1); this.turnRandom();
    this.onlineLastSeq = Math.max(this.onlineLastSeq, snapshot.seq); this.onlineSnapshotAppliedSeq = snapshot.seq;
    this.onlineRecoverySeq = null; this.onlineRecoveryDeadline = 0; this.onlineDesyncText.setText(''); this.onlineRecoveryNeedsNextAction = false;
    this.onlineRemoteWaitSince = this.actors[this.turns.active]?.team === this.onlineTeam ? 0 : Date.now();
    this.onlineReplayAction = null; this.inputSource = this.liveInput; this.onlineNotice = '';
    this.completePendingOnlineTerminal();
  }

  private completePendingOnlineTerminal(): void {
    const event = this.pendingOnlineTerminal;
    if (!event || this.onlineRecoverySeq !== null) return;
    this.pendingOnlineTerminal = null;
    if (event.type === 'round') this.endRound(event.winner);
    else if (event.type === 'match') this.endMatch(event.winner);
  }

  private async winByAbandonment(): Promise<void> {
    if (!this.online || this.onlineResultHandled || this.onlineClaiming) return;
    const generation = this.onlineGeneration;
    this.onlineClaiming = true;
    try {
      const result = await onlineRequest<{ room: { winnerTeam?: number; finishedReason?: string } }>(`/api/rooms/${this.onlineRoomCode}/claim`, { playerToken: this.onlinePlayerToken });
      if (generation === this.onlineGeneration && result.room.winnerTeam !== undefined) this.finishOnlineResult(result.room.winnerTeam, result.room.finishedReason === 'forfeit');
    } catch (error) {
      if (generation !== this.onlineGeneration) return;
      if (error instanceof OnlineApiError && error.status === 409) {
        this.onlineDisconnected = false; this.onlineNotice = '';
      } else this.onlineNotice = t('onlineNetworkError');
      this.updateOnlineStatus();
    } finally {
      if (generation === this.onlineGeneration) this.onlineClaiming = false;
    }
  }

  private finishOnlineResult(winner: number, forfeit: boolean): void {
    if (this.onlineResultHandled) return;
    this.onlineResultHandled = true;
    const scores = [...this.flow.scores];
    if (forfeit && winner >= 0) scores[winner] = (scores[winner] ?? 0) + 1;
    this.clearOnlineSession();
    this.scene.start('Score', { match: this.match, scores, winner, online: true, roomCode: this.onlineRoomCode, playerToken: this.onlinePlayerToken, insectNames: this.scoreInsectNames(), voices: this.scoreVoices(), emblems: this.scoreEmblems(), victoryLines: this.scoreVictoryLines(), scoreEntries: this.scoreEntries(scores), matchStats: this.matchStats, killCounts: this.flow.kills, topKillerName: this.topKillerSummary(), localTeam: this.onlineTeam, levelId: this.level.id, schemeId: this.onlineStart?.schemeId, playlistOffset: this.round + this.playlistOffset, playlistAnchorId: this.playlistAnchorId, finishedMatch: !forfeit && !this.replaySession && !this.replay, actions: this.actions });
  }

  private fixedUpdate(_time: number): void {
    const active = this.actors[this.turns.active];
    if (!active || (this.online && this.onlineRecoverySeq !== null && Date.now() < this.onlineRecoveryDeadline) || (this.online && active.team !== this.onlineTeam && !this.onlineReplayAction)) return;
    if (this.menuInputLatch) {
      let held = false;
      held = this.liveInput.hasAnyKey();
      if (!held && !padInUse(this.padSnapshot) && !this.input.activePointer.leftButtonDown() && !this.touchFly && this.touchWalk === 0 && !this.touchFire) this.menuInputLatch = false;
    }
    this.liveInput.suspended = this.controlsEditorOpen || this.joystickWizardOpen || this.weaponMenu.isOpen || this.menuInputLatch || !this.canControlActive();
    const elapsed = Math.floor((this.simTicks + 1) * 1000 / 60) - Math.floor(this.simTicks * 1000 / 60);
    this.simTicks++;
    if (this.ending) return;
    if (this.hitStop > 0) { this.hitStop -= elapsed; return; }
    const previousRoundMs = this.flow.roundMs;
    this.flow.advance(elapsed);
    const suddenDeathTimer = this.match.mode === 'deathmatch' ? this.match.matchTimeSec : this.match.scheme.roundTimeSec;
    if (!this.suddenDeathStarted && suddenDeathTimer > 0 && (this.match.mode === 'deathmatch' || this.match.scheme.suddenDeath !== 'off') && previousRoundMs < suddenDeathTimer * 1000 && this.flow.roundMs >= suddenDeathTimer * 1000) this.triggerSuddenDeath();
    const replayAction = this.currentReplayAction();
    const humanInput = !replayAction && !(this.inputSource instanceof PlagaInput);
    const replaySelects = replayAction?.selects?.filter((item) => item.tick === this.tick) ?? [];
    const selection = replayAction ? replaySelects.at(-1)?.weaponId : this.pendingWeapon;
    this.pendingWeapon = null;
    if (selection && this.flow.shotMs < 0 && !this.charging && this.sprayMs < 0 && this.shotCount === 0) {
      const weapon = this.weapons.get(selection);
      const stock = this.inventory[active.team][selection];
      if (weapon && this.availableWeapons().some((entry) => entry.id === selection) && stock && stock.ammo !== 0 && stock.delay === 0 && weapon.id !== this.weapon.id) {
        if (selection !== 'silk_line') this.cutSilkLine(active.id);
        this.weapon = weapon; this.action.weaponId = weapon.id;
        (this.action.selects ??= []).push({ tick: this.tick, weaponId: weapon.id });
      }
    }
    if (!this.turnTimeAvailable() || active.hp <= 0) this.charging = false;
    const sampled = this.inputSource.read(active.localUp);
    if (humanInput) {
      const physicalCharge = sampled.charge;
      if (state.settings.toggleCharge && this.weapon.aimMode === 'arc') {
        if (physicalCharge && !this.toggleFireDown && (!this.fireHeld || this.toggleChargeHeld)) this.toggleChargeHeld = !this.toggleChargeHeld;
        if (this.liveInput.suspended) this.toggleChargeHeld = false;
        sampled.charge = this.toggleChargeHeld;
      } else this.toggleChargeHeld = false;
      this.toggleFireDown = physicalCharge;
    }
    if (humanInput && !this.weaponMenu.isOpen && !this.menuInputLatch) { sampled.jump ||= this.touchFly; sampled.walk = this.touchWalk || sampled.walk; }
    if (humanInput && !this.weaponMenu.isOpen && !this.menuInputLatch && this.weapon.aimMode === 'point' && !this.uiPointer && this.input.activePointer.leftButtonDown()) {
      const pointer = this.cameras.main.getWorldPoint(this.input.activePointer.x, this.input.activePointer.y);
      if (this.weapon.kind === 'placed') sampled.point = { x: pointer.x, y: pointer.y };
      const center = active.position.clone().add(active.localUp.clone().scale(20));
      sampled.pointAngle = Phaser.Math.Angle.Wrap(Math.atan2(pointer.y - center.y, pointer.x - center.x) - Math.atan2(active.localUp.y, active.localUp.x));
    }
    if (humanInput && this.lastInputPad && !this.weaponMenu.isOpen && !this.menuInputLatch && this.weapon.id === 'antlion_pit' && sampled.charge && !sampled.point) {
      const tangent = new Phaser.Math.Vector2(-active.localUp.y, active.localUp.x);
      const candidate = active.position.clone().add(tangent.scale(Math.sign(active.aimAngle || 1) * 24));
      const surface = findSurface(candidate, active.localUp, 12, 12, this.terrain);
      if (surface) sampled.point = { x: surface.x - active.localUp.x, y: surface.y - active.localUp.y };
    }
    if (humanInput && this.pendingSkip) sampled.confirmSkip = true;
    this.pendingSkip = false;
    if (humanInput && this.weapon.id === 'silk_line' && sampled.confirmSkip) sampled.charge = true;
    if (humanInput && !this.weaponMenu.isOpen && this.cancelCharge) sampled.cancelCharge = true;
    this.cancelCharge = false;
    if (this.inputSource instanceof PlagaInput) {
      const plan = this.inputSource.takeChoices();
      if (plan) { this.pendingWeapon = plan.weaponId; this.fuseMs = plan.fuseMs; this.bounceMode = plan.bounce; }
    }
    if (sampled.cancelCharge) { this.charging = false; this.fireHeld = true; }
    const aimSpeed = elapsed * 0.002 * (sampled.precise ? 0.25 : 1);
    if (sampled.pointAngle !== undefined) active.aimAngle = sampled.pointAngle;
    else if (sampled.aimTo !== undefined) {
      const target = this.weapon.aimMode === 'point' ? sampled.aimTo : Phaser.Math.Clamp(sampled.aimTo, -Math.PI / 2, Math.PI / 2);
      const difference = Phaser.Math.Angle.Wrap(target - active.aimAngle);
      active.aimAngle = Phaser.Math.Angle.Wrap(active.aimAngle + Phaser.Math.Clamp(difference, -elapsed * 0.002, elapsed * 0.002));
    } else active.aimAngle = this.weapon.aimMode === 'point'
      ? Phaser.Math.Angle.Wrap(active.aimAngle + sampled.aim * aimSpeed)
      : Phaser.Math.Clamp(active.aimAngle + sampled.aim * aimSpeed, -Math.PI / 2, Math.PI / 2);
    const fire = sampled.charge;
    const canFireWeapon = this.inventory[active.team][this.weapon.id]?.ammo !== 0 && this.inventory[active.team][this.weapon.id]?.delay === 0;
    if (this.weapon.aimMode === 'arc' && canFireWeapon && active.hp > 0 && fire && !this.fireHeld && this.flow.shotMs < 0 && this.turnTimeAvailable() && this.projectiles.bodies.length === 0) {
      this.charging = true;
      this.chargeMs = 0;
    }
    if (this.charging && fire) this.chargeMs = Math.min(this.chargeMs + elapsed, this.weapon.chargeTimeMs);
    if (this.charging && !fire) {
      const direction = active.localUp.clone().rotate(active.aimAngle);
      const power = Phaser.Math.Linear(this.weapon.minPower, this.weapon.maxPower, this.chargeMs / this.weapon.chargeTimeMs);
      const recordedShot = replayAction?.shots?.find((shot) => shot.tick === this.tick) ?? replayAction?.fire;
      const fuse = this.weapon.fuse;
      const fixedFuse = fuse ? Math.max(fuse.minMs, Math.min(fuse.maxMs, 3000)) : 3000;
      const params = fuse ? this.match.scheme.fuseChoice === 'fixed'
        ? { fuseMs: fixedFuse, bounce: 'low' as const }
        : recordedShot?.params ?? { fuseMs: fuse.selectable ? this.fuseMs : fuse.minMs, bounce: this.bounceMode }
        : undefined;
      const shot = { tick: this.tick, angle: active.aimAngle, power, ...(params ? { params } : {}) };
      this.action.fire ??= shot; (this.action.shots ??= []).push(shot);
      const muzzle = active.position.clone().add(active.localUp.clone().scale(30)).add(direction.clone().scale(24));
      const shotKey = this.recordFiredShot(active, this.weapon.id, muzzle);
      this.projectiles.spawn(this.weapon, active.id, muzzle, direction.scale(power), params);
      const projectile = this.projectiles.bodies.at(-1);
      if (projectile) this.matchStats[active.team]!.projectileShots[`${this.round}:${projectile.id}`] = shotKey;
      this.lightRig.flash('muzzle', muzzle);
      const stock = this.inventory[active.team][this.weapon.id];
      if (stock.ammo !== 'infinite') stock.ammo--;
      this.playWeaponSound(this.weapon.id, 'fire', muzzle);
      this.particles.emit(muzzle, 8, 100, 'muzzle', presets[this.match.planetPreset].palette);
      this.charging = false; this.flow.recordShot();
    }
    if (canFireWeapon && this.weapon.aimMode === 'point' && (this.weapon.kind === 'hitscan' || this.weapon.kind === 'melee') && fire && !this.fireHeld && active.hp > 0 && this.flow.shotMs < 0 && this.turnTimeAvailable()) {
      const direction = active.localUp.clone().rotate(active.aimAngle);
      const center = active.position.clone().add(active.localUp.clone().scale(20));
      const muzzle = { x: center.x + direction.x * 24, y: center.y + direction.y * 24 };
      const shotKey = this.recordFiredShot(active, this.weapon.id, muzzle);
      this.lightRig.flash('muzzle', { x: center.x + direction.x * 24, y: center.y + direction.y * 24 });
      const recordedShot = replayAction?.shots?.find((item) => item.tick === this.tick);
      const shot = recordedShot ? structuredClone(recordedShot) : { tick: this.tick, angle: active.aimAngle, power: 0, params: { shotIndex: this.shotCount } };
      active.aimAngle = shot.angle;
      this.action.fire ??= shot; (this.action.shots ??= []).push(shot);
      this.playWeaponSound(this.weapon.id, 'fire', { x: center.x + direction.x * 24, y: center.y + direction.y * 24 });
      if (!this.replay && this.lightRig.high && !this.autoQualityDowngraded) this.weaponFx.trail(this.weapon.id, center, -direction.x * 500, -direction.y * 500);
      if (this.weapon.id === 'formic_spit') {
        const hit = hitscan(center, direction, 900, (pos) => this.terrain.isSolid(pos), (pos) => this.terrain.normalAt(pos), this.actors.filter((actor) => actor !== active).map((actor) => ({ id: actor.id, alive: actor.hp > 0, pos: actor.position.clone().add(actor.localUp.clone().scale(20)) })));
        if (hit) {
          this.playWeaponSound(this.weapon.id, 'impact', hit.pos);
          this.weaponImpactFx(this.weapon.id, hit.pos);
          this.scorches.push({ pos: hit.pos, team: active.team });
          this.carveTerrain(hit.pos, 12);
          const target = this.actors.find((actor) => actor.id === hit.targetId);
          if (target) {
            this.directHit(target, 25, direction, 220, this.action.team, active.id, shotKey);
            if (target.hp > 0) applyWet(this.statuses[target.id] ??= {}, 2);
          }
        }
      } else {
        let meleeHit = false;
        for (const actor of this.actors) if (actor !== active && actor.hp > 0 && meleeContains(center, direction, actor.position.clone().add(actor.localUp.clone().scale(20)), 26, 14)) { this.directHit(actor, 30, direction, 920, this.action.team, active.id, shotKey); meleeHit = true; }
        for (const body of this.objects.bodies) if (meleeContains(center, direction, body.pos, 26, 8)) {
          body.vel.x = direction.x * 920; body.vel.y = direction.y * 920;
          if (body.kind === 'mushroom') this.triggerMushrooms(body.pos, 14);
          meleeHit = true;
        }
        if (meleeHit) { this.playWeaponSound(this.weapon.id, 'impact', center); this.weaponImpactFx(this.weapon.id, center); }
      }
      this.shotCount++;
      const stock = this.inventory[active.team][this.weapon.id];
      if (stock.ammo !== 'infinite') stock.ammo--;
      if (stock.ammo === 0 || this.shotCount >= (this.flow.repeatShotActive ? 1 : this.weapon.shotsPerTurn ?? 1)) this.flow.recordShot();
    }
    if (canFireWeapon && this.weapon.kind === 'spray' && fire && !this.fireHeld && active.hp > 0 && this.flow.shotMs < 0 && this.turnTimeAvailable()) {
      this.sprayMs = 0; this.emitted = 0;
      this.playWeaponSound(this.weapon.id, 'fire', active.position);
      this.sprayWeaponByTurn.set(this.action.turn, this.weapon.id as 'insecticide' | 'flamethrower');
      if (this.sprayWeaponByTurn.size > 8) this.sprayWeaponByTurn.delete(this.sprayWeaponByTurn.keys().next().value!);
      const direction = active.localUp.clone().rotate(active.aimAngle);
      this.recordFiredShot(active, this.weapon.id, active.position.clone().add(active.localUp.clone().scale(20)).add(direction.clone().scale(20)), `spray:${this.action.turn}:${active.id}`);
      this.lightRig.flash('muzzle', active.position.clone().add(active.localUp.clone().scale(20)).add(direction.scale(20)));
      const shot = { tick: this.tick, angle: active.aimAngle, power: 0 };
      this.action.fire ??= shot; (this.action.shots ??= []).push(shot);
      const stock = this.inventory[active.team][this.weapon.id];
      if (stock.ammo !== 'infinite') stock.ammo--;
    }
    if (this.sprayMs >= 0) {
      const cap = this.weapon.id === 'insecticide' ? 1500 : 2000;
      if (fire && active.hp > 0 && this.turnTimeAvailable() && this.sprayMs < cap) {
        this.sprayMs = Math.min(cap, this.sprayMs + elapsed);
        const total = this.weapon.id === 'insecticide' ? 40 : 50;
        while (this.emitted < Math.floor(total * this.sprayMs / cap)) {
          const direction = active.localUp.clone().rotate(active.aimAngle + (this.turnRandom() - 0.5) * 35 * Math.PI / 180);
          const gas = this.weapon.id === 'insecticide';
          const pos = active.position.clone().add(active.localUp.clone().scale(20)).add(direction.clone().scale(20));
          this.simParticles.spawn({ kind: gas ? 'gas' : 'fire', x: pos.x, y: pos.y, vx: direction.x * (gas ? 260 : 320), vy: direction.y * (gas ? 260 : 320), lifeMs: gas ? 2500 : 900, data: { spray: this.action.turn, owner: active.id, turn: this.action.turn, hits: [] } });
          this.emitted++;
        }
        if (this.weapon.id === 'flamethrower') {
          const recoil = active.localUp.clone().rotate(active.aimAngle).scale(-25 * elapsed / 1000);
          active.velocity.add(recoil); active.grounded = false;
        }
      } else { this.sprayMs = -1; this.flow.recordShot(); }
    }
    if (canFireWeapon && this.weapon.kind === 'placed' && fire && !this.fireHeld && active.hp > 0 && this.flow.shotMs < 0 && this.turnTimeAvailable()) {
      const point = this.weapon.id === 'blast_cocoon' ? active.position.clone().add(active.localUp.clone().scale(2)) : sampled.point;
      const valid = point && (this.weapon.id === 'blast_cocoon' || (Math.hypot(point.x - active.position.x, point.y - active.position.y) <= 40 && this.terrain.isSolid(point)));
      const pos = valid && point ? (this.weapon.id === 'antlion_pit' ? { x: point.x + active.localUp.x * 2, y: point.y + active.localUp.y * 2 } : point) : null;
      const pitDelayMs = this.weapon.id !== 'antlion_pit' ? 1000 : this.match.scheme.pitDelay === 'random' ? Math.floor(this.turnRandom() * 3) * 1000 : this.match.scheme.pitDelay * 1000;
      if (pos && this.objects.spawn(this.weapon.id as 'blast_cocoon' | 'antlion_pit', pos, active.id, this.actions.length, this.weapon.id === 'antlion_pit' ? { delayMs: pitDelayMs } : {})) {
        const shotKey = this.recordFiredShot(active, this.weapon.id, active.position.clone().add(active.localUp.clone().scale(20)));
        const placed = this.objects.bodies.at(-1);
        if (placed) this.matchStats[active.team]!.objectShots[`${this.round}:${placed.id}`] = shotKey;
        this.playWeaponSound(this.weapon.id, 'fire', pos);
        const shot = { tick: this.tick, angle: active.aimAngle, power: 0, params: { x: pos.x, y: pos.y } };
        this.action.fire ??= shot; (this.action.shots ??= []).push(shot);
        const stock = this.inventory[active.team][this.weapon.id];
        if (stock.ammo !== 'infinite') stock.ammo--;
        this.flow.recordShot();
      } else if (!this.replay) {
        this.hint.setText(t('invalidPlacement')).setVisible(true);
        this.time.delayedCall(1500, () => { this.hint.setText(t('gameHint')).setVisible(state.settings.showHints); });
      }
    }
    if (this.weapon.id === 'silk_line' && fire && !this.fireHeld && active.hp > 0 && this.flow.shotMs < 0 && this.turnTimeAvailable()) {
      const currentLine = this.silkLines[active.id];
      const recordedShot = replayAction?.shots?.find((shot) => shot.tick === this.tick) ??
        (replayAction?.fire?.tick === this.tick ? replayAction.fire : undefined);
      let params: Record<string, unknown>;
      if (currentLine?.attached) {
        this.cutSilkLine(active.id);
        params = { released: true };
      } else if (canFireWeapon) {
        const angle = recordedShot?.angle ?? active.aimAngle;
        active.aimAngle = angle;
        const hook = this.findSilkHook(active, angle);
        const line: SilkLineState = { anchor: hook?.anchor ?? { x: 0, y: 0 }, length: hook?.length ?? 0, attached: hook?.hookable ?? false };
        this.silkLines[active.id] = line;
        this.silkTrackedAction = true;
        params = hook?.hookable ? { hooked: true, anchor: hook.anchor, length: hook.length } : { hooked: false, ...(hook ? { blocked: true } : {}) };
        const stock = this.inventory[active.team].silk_line;
        if (stock.ammo !== 'infinite') stock.ammo--;
      } else params = { hooked: false };
      const shot = { tick: this.tick, angle: active.aimAngle, power: 0, params };
      this.action.fire ??= shot; (this.action.shots ??= []).push(shot);
      this.syncSilkActionState();
    }
    if (this.weapon.id !== 'silk_line' && fire && !this.fireHeld) this.cutSilkLine(active.id);
    if (this.shotCount > 0 && this.flow.shotMs < 0 && (!this.turnTimeAvailable() || active.hp <= 0)) this.flow.recordShot();
    if (this.inputSource instanceof PlagaInput && sampled.walk && !this.safePlagaWalk(active, sampled.walk)) sampled.walk = 0;
    this.fireHeld = fire;
    const canMove = active.hp > 0 && this.turnTimeAvailable() && (this.flow.shotMs < 0 || this.flow.shotMs < this.match.scheme.retreatTimeSec * 1000);
    const direction = canMove ? sampled.walk : 0;
    const jump = canMove && sampled.jump;
    const rallyPressed = Boolean(sampled.rally) && !this.rallyHeld;
    this.rallyHeld = Boolean(sampled.rally);
    if (rallyPressed) this.tryRally(active);
    const input: InputState = { ...sampled };
    const previousInput = this.action.moves.at(-1)?.input;
    if (!previousInput || previousInput.walk !== input.walk || previousInput.jump !== input.jump || previousInput.aim !== input.aim || previousInput.aimTo !== input.aimTo || previousInput.charge !== input.charge || Boolean(previousInput.backflip) !== Boolean(input.backflip) || Boolean(previousInput.precise) !== Boolean(input.precise) || Boolean(previousInput.rally) !== Boolean(input.rally) || previousInput.cancelCharge !== input.cancelCharge || previousInput.confirmSkip !== input.confirmSkip || previousInput.pointAngle !== input.pointAngle || previousInput.point?.x !== input.point?.x || previousInput.point?.y !== input.point?.y) this.action.moves.push({ tick: this.tick, input });
    this.tick++;
    if (sampled.confirmSkip && this.weapon.id === 'wings' && active.hp > 0 && this.flow.shotMs < 0 && !this.wingActive) {
      const stock = this.inventory[active.team].wings;
      if (stock.ammo !== 0 && stock.delay === 0) {
        if (stock.ammo !== 'infinite') stock.ammo--;
        this.wingActive = true; this.wingEnergy = 3000;
        this.playWeaponSound('wings', 'fire', active.position);
        this.action.fire = { tick: this.tick - 1, angle: 0, power: 0 };
      }
    }
    if (sampled.confirmSkip && this.weapon.id === 'skip' && active.hp > 0 && this.flow.shotMs < 0) {
      this.playWeaponSound('skip', 'fire', active.position);
      this.playWeaponSound('skip', 'impact', active.position);
      this.weaponImpactFx('skip', active.position);
      let event = this.flow.skip();
      if (this.match.mode === 'deathmatch') event = this.flow.evaluate(active, this.projectiles.bodies.length, elapsed) ?? event;
      this.finishAction();
      if (this.onlineRecoverySeq !== null) {
        this.pendingOnlineTerminal = event.type === 'match' ? event : null;
        this.onlineRecoveryNeedsNextAction = event.type === 'turn';
        return;
      }
      if (this.online) this.applyOnlineForfeitsAfterAction(this.action.seq);
      if (event.type === 'match') { this.endMatch(event.winner); return; }
      this.charging = false; this.fireHeld = true; this.walkDirection = 0;
      this.skipEliminatedActiveTurns();
      this.startAction(); sfx.play('turn');
      const teamIndex = this.actors[this.turns.active].team;
      this.announceTurn(this.match.teams[teamIndex]!.name, teamIndex);
      return;
    }
    const backflip = canMove && Boolean(sampled.backflip);
    const jumpSpeed = JUMP_SPEED * getSpeciesDef(this.match.teams[active.team]!.species).passive.jumpScale;
    if (backflip && !this.backflipHeld && active.grounded && !this.wingActive) {
      sfx.play('jump', 48, 0.68);
      const normal = active.localUp;
      const tangent = new Phaser.Math.Vector2(-normal.y, normal.x);
      const backward = -Math.sign(active.aimAngle || 1);
      active.velocity.copy(normal).scale(jumpSpeed * 1.45).add(tangent.scale(backward * WALK_SPEED * 0.35));
      const gravity = this.gravityAt(active.position);
      const gravityAlongNormal = Math.abs(gravity.x * normal.x + gravity.y * normal.y);
      active.backflipDuration = Phaser.Math.Clamp(2 * jumpSpeed * 1.45 / Math.max(100, gravityAlongNormal) * 1000, 600, 2400);
      active.backflipStartedAt = _time;
      active.grounded = false;
      active.tookOffAt = _time;
    } else if (jump && !this.jumpHeld && active.grounded && !this.wingActive && !backflip) {
      sfx.play('jump');
      const normal = active.localUp;
      active.velocity.copy(normal).scale(jumpSpeed);
      active.velocity.add(new Phaser.Math.Vector2(-normal.y, normal.x).scale(direction * WALK_SPEED));
      active.grounded = false;
      active.tookOffAt = _time;
    }
    this.jumpHeld = jump;
    this.backflipHeld = backflip;
    if (direction && active.grounded && _time > this.footstepAt) { sfx.play('footstep'); this.footstepAt = _time + 250; }

    this.walkDirection = direction;
    for (let substep = 0; substep < 2; substep++) {
      if (this.wingActive && this.wingEnergy > 0 && canMove && (direction || jump)) {
        const up = active.localUp;
        const dt = STEP;
        active.velocity.x += (-up.y * direction * 260 + up.x * Number(jump) * 520) * dt;
        active.velocity.y += (up.x * direction * 260 + up.y * Number(jump) * 520) * dt;
        if (active.velocity.length() > 260) active.velocity.normalize().scale(260);
        active.grounded = false;
        this.wingEnergy = Math.max(0, this.wingEnergy - (substep === 0 ? Math.floor(elapsed / 2) : Math.ceil(elapsed / 2)));
        if (this.wingEnergy === 0) this.wingActive = false;
      }
      for (const actor of this.actors) {
        if (actor.hp <= 0) continue;
        const wasGrounded = actor.grounded;
        const landingSpeed = actor.velocity.length();
        const passive = getSpeciesDef(this.match.teams[actor.team]!.species).passive;
        const silkLine = this.silkLines[actor.id];
        if (silkLine?.attached && (actor.grounded || !this.terrain.isHookableAt(silkLine.anchor))) silkLine.attached = false;
        stepInsect(actor, {
          walk: actor === active ? direction : 0,
          chilled: actor === active && Boolean(this.statuses[actor.id]?.chilled),
          gravityScale: passive.gravityScale,
          walkSpeedScale: passive.walkSpeedScale,
          jump: actor === active && jump,
          aim: actor === active ? sampled.aim : 0,
          silkLine: silkLine?.attached ? silkLine : undefined,
        }, this.terrain, this.gravityAt, STEP);
        const planet = this.terrain.planets[actor.planetIndex];
        if (actor.grounded && planet?.isIceAt(actor.position.x - actor.localUp.x * 1.5, actor.position.y - actor.localUp.y * 1.5)) {
          applyChill(this.statuses[actor.id] ??= {}, 2);
        }
        if (!wasGrounded && actor.grounded) {
          actor.landedAt = this.time.now;
          actor.backflipStartedAt = null;
          this.particles.emit(actor.position, 6, 70, 'dust', presets[this.match.planetPreset].palette);
          if (actor === active && this.weapon.id === 'wings') { this.playWeaponSound('wings', 'impact', actor.position); this.weaponImpactFx('wings', actor.position); }
          this.applyFallDamage(actor, landingSpeed);
        }
        const flatAcid = this.level.motion?.some((motion) => motion.kind === 'rising-liquid' && motion.liquid === 'acid') ?? false;
        if (this.terrain.isFlat && !flatAcid && this.terrain.waterLevel !== undefined && actor.position.y > this.terrain.waterLevel) {
          applyWet(this.statuses[actor.id] ??= {}, 2);
        }
        if (this.terrain.isFlat && !flatAcid && this.terrain.waterLevel !== undefined && actor.position.y + actor.localUp.y * 20 > this.terrain.waterLevel) {
          this.particles.splash(actor.position);
          if (this.damageSources[actor.id] === this.action.team && this.damageSources[actor.id] !== actor.team && this.action.fire) this.flow.recordKill();
          this.kill(actor, false, 'drowning');
        } else if (this.outsidePlayableWorld(actor.position)) this.kill(actor, true, 'fall');
      }
      this.stepBiomeHazards(active, substep === 0 ? Math.floor(elapsed / 2) : Math.ceil(elapsed / 2));
      this.splitShotByOwner = {};
      this.projectiles.step(STEP, substep === 0 ? Math.floor(elapsed / 2) : Math.ceil(elapsed / 2), this.wind, this.weatherDrag);
      for (const body of this.projectiles.bodies) {
        if (body.weaponId !== 'larva') continue;
        const owner = this.actors.find((actor) => actor.id === body.ownerId);
        const stats = owner ? this.matchStats[owner.team] : undefined;
        const key = `${this.round}:${body.id}`;
        if (stats && !stats.projectileShots[key] && this.splitShotByOwner[body.ownerId]) stats.projectileShots[key] = this.splitShotByOwner[body.ownerId]!;
      }
      // Sim particles retain their existing wind physics; weather drag affects projectiles only.
      this.simParticles.step(STEP, substep === 0 ? Math.floor(elapsed / 2) : Math.ceil(elapsed / 2), this.actions.length, this.wind, this.gravityAt, (pos) => this.terrain.isSolid(pos), (particle, solid) => this.particleContact(particle, solid));
      this.objects.step(STEP, substep === 0 ? Math.floor(elapsed / 2) : Math.ceil(elapsed / 2), this.actions.length, this.gravityAt, (pos) => this.terrain.isSolid(pos), (pos) => this.terrain.normalAt(pos), this.actors.filter((actor) => actor.hp > 0).map((actor) => actor.position), (body) => {
        if (body.kind === 'mushroom') { this.explodeMushroom(body); return; }
        this.playWeaponSound(body.kind, 'impact', body.pos);
        this.weaponImpactFx(body.kind, body.pos);
        const cocoon = body.kind === 'blast_cocoon';
        this.carveTerrain(body.pos, cocoon ? 60 : 40);
        const owner = this.actors.find((actor) => actor.id === body.ownerId);
        const sourceKey = owner ? this.matchStats[owner.team]?.objectShots[`${this.round}:${body.id}`] : undefined;
        this.damage(body.pos, cocoon ? 80 : 45, cocoon ? 70 : 40, cocoon ? 750 : 500, this.action?.team ?? -1, undefined, undefined, sourceKey, 'explosion');
      }, this.terrain.isFlat ? this.terrain.waterLevel : undefined);
      this.checkCratePickups();
    }
    for (let index = this.objects.bodies.length - 1; index >= 0; index--) {
      const body = this.objects.bodies[index];
      const belowFlatWorld = this.terrain.flatWorld && body.pos.y > this.terrain.flatWorld.bounds.top + this.terrain.flatWorld.bounds.height + 100;
      const submergedOther = this.terrain.waterLevel !== undefined && body.pos.y > this.terrain.waterLevel && body.kind !== 'crate' && body.kind !== 'mushroom';
      if (submergedOther || (!body.data.static && (this.outsidePlayableWorld(body.pos) || belowFlatWorld))) this.objects.bodies.splice(index, 1);
    }
    for (let index = 0; index < this.simParticles.pool.length; index++) {
      const particle = this.simParticles.pool[index];
      if (particle && (this.outsidePlayableWorld(particle) || (this.terrain.waterLevel !== undefined && particle.y > this.terrain.waterLevel))) this.simParticles.pool[index] = null;
    }
    const quantize = (value: number): number => Math.round(value * 256) / 256;
    for (const actor of this.actors) {
      actor.position.set(quantize(actor.position.x), quantize(actor.position.y));
      actor.velocity.set(quantize(actor.velocity.x), quantize(actor.velocity.y));
    }
    for (const line of Object.values(this.silkLines)) line.length = quantize(line.length);
    this.syncSilkActionState();
    for (const body of this.projectiles.bodies) {
      body.pos.x = quantize(body.pos.x); body.pos.y = quantize(body.pos.y);
      body.vel.x = quantize(body.vel.x); body.vel.y = quantize(body.vel.y);
    }
    for (const key of Object.keys(this.sprayHits)) if (!this.simParticles.pool.some((particle) => particle?.data.spray === Number(key))) delete this.sprayHits[key];
    const event = this.flow.evaluate(active, this.projectiles.bodies.length, elapsed);
    if (!event) return;
    if (event.type === 'repeat') {
      this.charging = false; this.fireHeld = true; this.walkDirection = 0; this.shotCount = 0;
      const stock = this.inventory[active.team][this.weapon.id];
      if (!stock || stock.ammo === 0 || stock.delay > 0) {
        this.weapon = this.weapons.get(this.defaultWeaponId())!;
        this.action.weaponId = this.weapon.id;
      }
      return;
    }
    this.finishAction();
    if (this.onlineRecoverySeq !== null) {
      this.pendingOnlineTerminal = event.type === 'turn' ? null : event;
      this.onlineRecoveryNeedsNextAction = event.type === 'turn';
      return;
    }
    if (this.online) this.applyOnlineForfeitsAfterAction(this.action.seq);
    if (event.type === 'round') { this.endRound(event.winner); return; }
    if (event.type === 'match') { this.endMatch(event.winner); return; }
    this.charging = false; this.fireHeld = true; this.walkDirection = 0;
    this.skipEliminatedActiveTurns();
    this.startAction(); sfx.play('turn');
    const teamIndex = this.actors[this.turns.active].team;
    this.announceTurn(this.match.teams[teamIndex]!.name, teamIndex);
  }

  private startAction(): void {
    this.weaponMenu?.close();
    this.toggleChargeHeld = false;
    this.tick = 0;
    this.shotCount = 0;
    if (this.level.motion?.length && this.match.scheme.levelMotion === 'on') this.applyLevelMotion(this.levelMotion.turn + 1);
    const active = this.actors[this.turns.active];
    if (active) this.respawnQueuedTeam(active.team);
    if (active?.spawnShield) active.spawnShield = false;
    this.wingActive = false; this.wingEnergy = 0;
    this.rallyUsed = false;
    this.weapon = this.weapons.get(this.defaultWeaponId())!;
    if (this.suddenDeathStarted && this.match.scheme.suddenDeath === 'atmosphere') this.shrinkAtmosphere();
    this.scorches = this.scorches.filter((scorch) => scorch.team !== this.actors[this.turns.active].team);
    this.turnRandom = matchRandom(this.roundSeed, this.actions.length, 1);
    this.spawnStormCrate();
    const roll = this.turnRandom();
    const recorded = this.replay?.actions[this.actions.length];
    const legacyWeather = Boolean(recorded && !recorded.weather);
    const profile = weatherForBiome(this.activeBiome.id);
    const angle = legacyWeather ? roll * Math.PI * 2 : profile.headingBias + (roll - 0.5) * profile.headingArc;
    const strength = this.match.wind === 'off' ? 0 : this.match.wind === 'gale' ? 200 : this.match.wind === 'strong' ? 120 : 60;
    const scaledStrength = strength * (legacyWeather ? 1 : profile.strengthScale);
    this.wind = strength === 0 && !legacyWeather ? { x: 0, y: 0 } : { x: Math.cos(angle) * scaledStrength, y: Math.sin(angle) * scaledStrength };
    this.weatherDrag = strength === 0 || legacyWeather ? 0 : profile.drag;
    const team = this.actors[this.turns.active].team;
    for (const actor of [...this.actors].sort((a, b) => Number(a.id) - Number(b.id))) {
      if (actor.team !== team || actor.hp <= 0 || !this.statuses[actor.id]) continue;
      const hpBefore = actor.hp;
      actor.hp = tickStatus(this.statuses[actor.id], actor.hp, this.match.scheme.damagePct);
      const insectStats = insectMatchStats(this.matchStats[actor.team]!, actor.id);
      this.recordDamage(actor, hpBefore - actor.hp, this.statusSources[actor.id] ?? -1, this.statusActorSources[actor.id], insectStats.statusShotKey, true, insectStats.statusActorId);
      if (actor.hp <= 0) this.kill(actor);
    }
    this.action = { turn: this.actions.length, seq: this.actions.length, team, insectId: this.turns.active, weaponId: this.weapon.id, moves: [], fire: null, hash: '', ...(legacyWeather ? {} : { weather: { wind: { ...this.wind }, drag: this.weatherDrag } }) };
    this.silkTrackedAction = Object.keys(this.silkLines).length > 0;
    this.syncSilkActionState();
    if (this.onlineReplayAction) this.inputSource = new ReplayInputSource(this.onlineReplayAction, () => this.tick);
    else if (this.replay) this.inputSource = new ReplayInputSource(this.replay.actions[this.actions.length], () => this.tick);
    else if (!this.online && active && this.match.teams[team]?.controller === 'cpu') this.inputSource = this.createPlagaInput(active, team);
    else this.inputSource = this.liveInput;
    if (this.inputSource === this.liveInput && this.canControlActive()) { this.fuseMs = 3000; this.bounceMode = 'low'; }
    if (this.online) {
      this.onlineRemoteWaitSince = team === this.onlineTeam || this.onlineReplayAction ? 0 : this.onlineRemoteWaitSince || Date.now();
      const previous = this.actions.at(-1);
      if (this.projectiles && previous) this.queueOnlineSnapshot(previous);
    }
  }

  private createPlagaInput(active: Actor, team: number): PlagaInput {
    const random = matchRandom(this.roundSeed, this.action.seq, 41);
    const adaptation = !this.online && this.match.teams[team]?.controller === 'cpu' ? this.match.nemesis?.adaptation ?? null : null;
    let allowMovement = active.grounded;
    const createPlanner = (): PlagaPlanner => {
      const actorPreviews = this.actors.map((actor) => ({
        id: actor.id,
        position: { x: actor.position.x + actor.localUp.x * 20, y: actor.position.y + actor.localUp.y * 20 },
        radius: 14, hp: actor.hp, team: actor.team, localUp: { x: actor.localUp.x, y: actor.localUp.y },
      }));
      const activePreview = actorPreviews.find((actor) => actor.id === active.id)!;
      const positions = [{ position: { x: active.position.x, y: active.position.y }, walk: 0 }];
      if (allowMovement) {
        const tangent = new Phaser.Math.Vector2(-active.localUp.y, active.localUp.x);
        const offsets = adaptation === 'melee' ? [-66, 66, 132, -198, 198, -264, 264] : [-66, 66, 132];
        for (const offset of offsets) {
          const probe = { x: active.position.x + tangent.x * offset, y: active.position.y + tangent.y * offset };
          const surface = findSurface(probe, active.localUp, 8, 8, this.terrain);
          if (!surface || !this.safePlagaSurface(active, surface)) continue;
          const destination = { x: surface.x, y: surface.y };
          const distance = (destination.x - active.position.x) * tangent.x + (destination.y - active.position.y) * tangent.y;
          if (Math.abs(distance) < 30) continue;
          positions.push({ position: destination, walk: Math.sign(distance) * Math.abs(distance) });
        }
      }
      return new PlagaPlanner({
        level: this.match.teams[team]?.cpuLevel ?? 'soldado', random,
        active: activePreview, actors: actorPreviews, weapons: this.availableWeapons(), stocks: this.inventory[team] ?? {},
        defaultWeaponId: this.defaultWeaponId(), remainingMs: () => this.match.turnTimeSec * 1000 - this.flow.turnMs,
        fuseFixed: this.match.scheme.fuseChoice === 'fixed', positions,
        adaptation,
        positionBias: (position) => {
          if (!adaptation) return 0;
          const center = { x: position.x + active.localUp.x * 20, y: position.y + active.localUp.y * 20 };
          const enemies = actorPreviews.filter((actor) => actor.hp > 0 && actor.team !== team);
          if (!enemies.length) return 0;
          const nearest = Math.min(...enemies.map((enemy) => Math.hypot(enemy.position.x - center.x, enemy.position.y - center.y)));
          const covered = enemies.some((enemy) => {
            for (let step = 1; step < 7; step++) {
              const ratio = step / 7;
              if (this.terrain.isSolid({ x: center.x + (enemy.position.x - center.x) * ratio, y: center.y + (enemy.position.y - center.y) * ratio })) return true;
            }
            return false;
          });
          const caveRoof = [40, 58, 76].some((distance) => this.terrain.isSolid({
            x: center.x + active.localUp.x * distance, y: center.y + active.localUp.y * distance,
          }));
          if (adaptation === 'grenades') return Math.min(nearest, 500) * 0.035 + (covered ? 14 : 0) + (caveRoof ? 10 : 0);
          if (adaptation === 'launchers') return (covered ? 18 : 0) + (caveRoof ? 10 : 0) + Math.max(-8, Math.min(8, (position.y - active.position.y) * 0.025));
          return Math.min(nearest, 500) * 0.05 + (nearest < 96 ? -24 : 0);
        },
        weaponBias: (weapon) => adaptation === 'melee'
          ? weapon.kind === 'melee' ? -8 : 3
          : adaptation === 'grenades' || adaptation === 'launchers' ? weapon.id === 'bazooka' ? 5 : 0 : 0,
        preview: (weapon, angle, power, fuseMs, bounceMode, windScale, origin) => previewShot({
          weapon, origin, localUp: activePreview.localUp, angle, power, fuseMs, bounce: bounceMode,
          wind: { x: this.wind.x * windScale, y: this.wind.y * windScale }, drag: this.weatherDrag, gravityAt: this.gravityAt,
          isSolid: (point) => this.terrain.isSolid(point),
          normalAt: (point) => { const normal = this.terrain.normalAt(point); return { x: normal.x, y: normal.y }; },
          hazardAt: (point, radius) => this.gravityWellNormalAt(point, radius), actors: actorPreviews,
          inWorld: (point) => !this.outsidePlayableWorld(point),
        }),
        scorePoint: (weapon, angle, point, center) => {
          const direction = { x: active.localUp.x * Math.cos(angle) - active.localUp.y * Math.sin(angle), y: active.localUp.x * Math.sin(angle) + active.localUp.y * Math.cos(angle) };
          if (weapon.kind === 'melee') {
            return actorPreviews.reduce((score, actor) => actor.hp > 0 && actor !== activePreview && meleeContains(center, direction, actor.position, 26, 14)
              ? score + (actor.team === team ? -45 : 30) : score, 0);
          }
          if (weapon.kind === 'hitscan') {
            for (let distance = 12; distance <= 900; distance += 12) {
              const target = actorPreviews.find((actor) => actor.hp > 0 && actor !== activePreview &&
                Math.hypot(center.x + direction.x * distance - actor.position.x, center.y + direction.y * distance - actor.position.y) <= actor.radius);
              if (target) return target.team === team ? -37.5 : 25;
              if (this.terrain.isSolid({ x: center.x + direction.x * distance, y: center.y + direction.y * distance })) return 0;
            }
            return 0;
          }
          if (weapon.kind === 'spray') {
            return actorPreviews.reduce((score, actor) => {
              if (actor.hp <= 0 || actor === activePreview) return score;
              const dx = actor.position.x - center.x; const dy = actor.position.y - center.y;
              const distance = Math.hypot(dx, dy);
              const delta = Math.atan2(Math.sin(Math.atan2(dy, dx) - Math.atan2(direction.y, direction.x)), Math.cos(Math.atan2(dy, dx) - Math.atan2(direction.y, direction.x)));
              if (distance > 480 || Math.abs(delta) > 22 * Math.PI / 180) return score;
              return score + (actor.team === team ? -30 : 20 * (1 - distance / 700));
            }, 0);
          }
          if (weapon.kind === 'placed') {
            if (weapon.id === 'antlion_pit' && (!point || Math.hypot(point.x - center.x, point.y - center.y) > 40 || !this.terrain.isSolid(point))) return 0;
            const centerPoint = weapon.id === 'blast_cocoon' ? center : point;
            if (!centerPoint) return 0;
            const radius = weapon.id === 'blast_cocoon' ? 70 : 40;
            const maxDamage = weapon.id === 'blast_cocoon' ? 80 : 45;
            return actorPreviews.reduce((score, actor) => {
              const damage = Math.max(0, maxDamage * (1 - Math.hypot(centerPoint.x - actor.position.x, centerPoint.y - actor.position.y) / radius));
              return score + (actor.team === team ? -1.5 * damage : damage);
            }, 0);
          }
          return 0;
        },
        scoreOptions: {
          waterLevel: this.terrain.waterLevel,
          nearWorldEdge: (point) => this.outsidePlayableWorld(point) || (this.terrain.flatWorld
            ? point.x < this.terrain.flatWorld.bounds.left + 90 || point.x > this.terrain.flatWorld.bounds.left + this.terrain.flatWorld.bounds.width - 90
            : Math.abs(point.x - CENTER.x) > this.worldHalf - 90 || Math.abs(point.y - CENTER.y) > this.worldHalf - 90),
          retreatPoint: activePreview.position,
        },
      });
    };
    let planner = createPlanner();
    return new PlagaInput(() => planner.step(6), this.weapon.chargeTimeMs,
      () => { allowMovement = false; planner = createPlanner(); },
      () => active.aimAngle, () => this.match.turnTimeSec * 1000 - this.flow.turnMs,
      () => this.flow.shotMs < 0 && this.projectiles.bodyCount === 0 && this.turnTimeAvailable());
  }

  private safePlagaSurface(actor: Actor, position: Vec2): boolean {
    const centerY = position.y + actor.localUp.y * 20;
    return !this.outsidePlayableWorld(position) && !this.outsideBoundaryRing(position) && !this.gravityWellNormalAt(position, 22) &&
      !(this.terrain.waterLevel !== undefined && centerY > this.terrain.waterLevel - 24);
  }

  private safePlagaWalk(actor: Actor, direction: number): boolean {
    if (!actor.grounded) return false;
    const tangent = new Phaser.Math.Vector2(-actor.localUp.y, actor.localUp.x);
    for (let step = 1; step <= 2; step++) {
      const next = { x: actor.position.x + tangent.x * direction * WALK_SPEED * STEP * step, y: actor.position.y + tangent.y * direction * WALK_SPEED * STEP * step };
      const surface = findSurface(next, actor.localUp, 8, 8, this.terrain);
      if (!surface || !this.safePlagaSurface(actor, surface)) return false;
    }
    return true;
  }

  private applyLevelMotion(turn: number): void {
    const motions = this.level.motion ?? [];
    if (turn <= this.levelMotion.turn) return;
    this.levelMotion.turn = turn;
    const due = dueMotions(motions, turn);
    let changed = false;
    for (const index of due) {
      const motion = motions[index]!;
      if (motion.kind === 'bend' && (this.levelMotion.steps[index] ?? 0) >= motion.maxSteps) continue;
      const step = (this.levelMotion.steps[index] ?? 0) + 1;
      this.levelMotion.steps[index] = step;
      if (motion.kind === 'rising-liquid') {
        if (this.terrain.isFlat && this.terrain.waterLevel !== undefined && this.terrain.flatWorld) {
          const initial = this.terrain.flatWorld.bounds.top + (this.level.waterLevel ?? this.terrain.flatWorld.bounds.height);
          this.terrain.waterLevel = Math.max(initial - motion.max, this.terrain.waterLevel - motion.step);
          this.drawFlatWater();
          if (this.waterGraphics) this.fadeMotionView(this.waterGraphics);
          changed = true;
        } else if (motion.liquid === 'acid') {
          this.levelMotion.acidRadius = Math.min(motion.max, this.levelMotion.acidRadius + motion.step);
          this.drawStaticHazards();
          changed = true;
        }
      } else if (motion.kind === 'drift' && motion.path.length) {
        const target = motion.path[(step - 1) % motion.path.length]!;
        const previous = this.levelMotion.offsets[motion.planetIndex] ?? { x: 0, y: 0 };
        const offset = { x: Math.round(target.x), y: Math.round(target.y) };
        this.translateMoon(motion.planetIndex, offset.x - previous.x, offset.y - previous.y, true);
        this.levelMotion.offsets[motion.planetIndex] = offset;
        changed = true;
      } else if (motion.kind === 'bend' && this.terrain.isFlat) {
        const previous = step > 1 ? { amplitude: motion.amplitude, wavelength: motion.wavelength, phase: (step - 1) * motion.stepPhase } : undefined;
        const next = { amplitude: motion.amplitude, wavelength: motion.wavelength, phase: step * motion.stepPhase };
        this.terrain.planets[0]?.setFlatBend(next);
        this.surfaceProps?.bendFlat(previous, next);
        const flatLeft = this.terrain.flatWorld?.bounds.left ?? CENTER.x;
        for (const hazard of this.biomeHazards) {
          if (hazard.planetIndex === 0) hazard.pos.y += flatBendOffset(hazard.pos.x, next, flatLeft) - flatBendOffset(hazard.pos.x, previous, flatLeft);
        }
        this.drawStaticHazards();
        changed = true;
      }
    }
    if (this.levelMotion.acidRadius > 0) {
      const center = this.terrain.planets[0]?.center;
      if (center) {
        for (const actor of this.actors) {
          const x = actor.position.x + actor.localUp.x * 20; const y = actor.position.y + actor.localUp.y * 20;
          if (actor.hp > 0 && Math.hypot(x - center.x, y - center.y) <= this.levelMotion.acidRadius) {
            applyWet(this.statuses[actor.id] ??= {}, 2);
            this.damage({ x, y }, 1, 10, 0, -1, actor);
          }
        }
        for (let index = this.objects.bodies.length - 1; index >= 0; index--) {
          const body = this.objects.bodies[index]!;
          if (Math.hypot(body.pos.x - center.x, body.pos.y - center.y) <= this.levelMotion.acidRadius) this.objects.bodies.splice(index, 1);
        }
      }
    }
    if (this.terrain.isFlat && this.terrain.waterLevel !== undefined && motions.some((motion) => motion.kind === 'rising-liquid' && motion.liquid === 'acid')) {
      for (const actor of this.actors) {
        const x = actor.position.x + actor.localUp.x * 20; const y = actor.position.y + actor.localUp.y * 20;
        if (actor.hp > 0 && y > this.terrain.waterLevel) {
          applyWet(this.statuses[actor.id] ??= {}, 2);
          this.damage({ x, y }, 1, 10, 0, -1, actor);
        }
      }
    }
    if (due.length) {
      for (const actor of this.actors) {
        if (actor.hp <= 0 || !this.terrain.isSolid(actor.position)) continue;
        const up = this.terrain.outwardAt(actor.position);
        for (let distance = 1; distance <= 2000; distance++) {
          const point = { x: actor.position.x + up.x * distance, y: actor.position.y + up.y * distance };
          if (!this.terrain.isSolid(point)) { actor.position.set(point.x, point.y); actor.grounded = false; break; }
        }
      }
      for (const body of this.objects.bodies) {
        if (!this.terrain.isSolid(body.pos)) continue;
        const up = this.terrain.outwardAt(body.pos);
        for (let distance = 1; distance <= 2000; distance++) {
          const point = { x: body.pos.x + up.x * distance, y: body.pos.y + up.y * distance };
          if (!this.terrain.isSolid(point)) { body.pos = point; body.data.static = false; break; }
        }
      }
    }
    const next = dueMotions(motions, turn + 1).filter((index) => {
      const motion = motions[index]!;
      return motion.kind !== 'bend' || (this.levelMotion.steps[index] ?? 0) < motion.maxSteps;
    }).map((index) => motions[index]!);
    const labels = [...new Set(next.map((motion) => t(motion.kind === 'rising-liquid' ?
      this.level.biome === 'volcan-hormiguero' ? 'motionLavaWarning' : 'motionWaterWarning' :
      motion.kind === 'bend' ? 'motionBendWarning' : 'motionDriftWarning')))];
    this.motionWarning.setText(labels.length ? `${labels.join(' ')} 1 ${t('motionTurn')}` : '').setVisible(labels.length > 0);
    if (changed) {
      this.cameraRig?.shake(220, 0.006);
      sfx.play('explosion', 20);
    }
  }

  private fadeMotionView(target: Phaser.GameObjects.Graphics | Phaser.GameObjects.Image): void {
    this.tweens.killTweensOf(target);
    target.setAlpha(state.settings.reducedMotion ? 0.65 : 0.25);
    this.tweens.add({ targets: target, alpha: 1, duration: state.settings.reducedMotion ? 120 : 750 });
  }

  private syncBendMotion(previousSteps: number[]): void {
    if (!this.terrain.isFlat) return;
    for (let index = 0; index < (this.level.motion ?? []).length; index++) {
      const motion = this.level.motion![index]!;
      if (motion.kind !== 'bend') continue;
      const step = this.levelMotion.steps[index] ?? 0;
      const previousStep = previousSteps[index] ?? 0;
      const previous = previousStep ? { amplitude: motion.amplitude, wavelength: motion.wavelength, phase: previousStep * motion.stepPhase } : undefined;
      const next = step ? { amplitude: motion.amplitude, wavelength: motion.wavelength, phase: step * motion.stepPhase } : undefined;
      this.terrain.planets[0]?.setFlatBend(next);
      this.surfaceProps?.bendFlat(previous, next);
      const flatLeft = this.terrain.flatWorld?.bounds.left ?? CENTER.x;
      for (const hazard of this.biomeHazards) {
        if (hazard.planetIndex === 0) hazard.pos.y += flatBendOffset(hazard.pos.x, next, flatLeft) - flatBendOffset(hazard.pos.x, previous, flatLeft);
      }
    }
    if (this.hazardGraphics?.active) this.drawStaticHazards();
  }

  private translateMoon(index: number, dx: number, dy: number, carry: boolean): void {
    const planet = this.terrain.planets[index];
    if (!planet || (!dx && !dy)) return;
    if (carry) {
      for (const actor of this.actors) {
        if (actor.hp > 0 && actor.grounded && this.terrain.planetIndexAt(actor.position, actor.planetIndex) === index) actor.position.add(new Phaser.Math.Vector2(dx, dy));
      }
      for (const body of this.objects.bodies) {
        if (this.terrain.planetIndexAt(body.pos) !== index) continue;
        const up = planet.outwardAt(body.pos);
        const supported = body.data.static || ((body.kind === 'crate' || body.kind === 'mushroom') &&
          Array.from({ length: 10 }, (_, distance) => distance * 2).some((distance) => planet.isSolidAt(body.pos.x - up.x * distance, body.pos.y - up.y * distance)));
        if (supported) { body.pos.x += dx; body.pos.y += dy; }
      }
    }
    planet.translate(dx, dy);
    this.surfaceProps?.translatePlanet(index, dx, dy);
    for (const hazard of this.biomeHazards) {
      if (hazard.planetIndex === index) { hazard.pos.x += dx; hazard.pos.y += dy; }
    }
    for (const sample of this.respawnSamples) if (sample.planetIndex === index) { sample.point.x += dx; sample.point.y += dy; }
    for (const sample of this.schemeSurfaceSamples[index] ?? []) { sample.point.x += dx; sample.point.y += dy; }
    if (this.hazardGraphics?.active) this.drawStaticHazards();
    if (carry) this.fadeMotionView(planet.image);
  }

  private availableWeapons(): WeaponDef[] {
    const enabled = this.weapons.all().filter((weapon) => weapon.id === 'skip' || this.match.scheme.weapons[weapon.id as keyof typeof this.match.scheme.weapons]?.enabled);
    return enabled.length ? enabled : [this.weapons.get('skip')!];
  }

  private selectWeaponCategory(action: Action): void {
    if (!this.canOpenWeaponMenu()) return;
    const category = weaponCategories.find((item) => item.action === action);
    const active = this.actors[this.turns.active];
    if (!category || !active) return;
    const enabled = new Set(this.availableWeapons().map((weapon) => weapon.id));
    const usable = category.weapons.filter((id) => {
      const stock = this.inventory[active.team]?.[id];
      return enabled.has(id) && stock !== undefined && stock.ammo !== 0 && stock.delay === 0;
    });
    if (!usable.length) return;
    const current = usable.indexOf(this.weapon.id);
    const next = usable[current < 0 ? 0 : (current + 1) % usable.length]!;
    if (next !== this.weapon.id) this.pendingWeapon = next;
    this.weaponMenu.close();
    const weapon = this.weapons.get(next);
    if (weapon) this.showWeaponToast(weapon);
  }

  private showWeaponToast(weapon: WeaponDef): void {
    if (this.weaponToast) { this.tweens.killTweensOf(this.weaponToast); this.weaponToast.destroy(); }
    const label = this.add.text(0, 0, t(weapon.nameKey), textStyle(accessibleTextSize(23))).setOrigin(0, 0.5);
    const width = label.width + 78;
    const background = this.add.graphics().fillStyle(0x142436, 0.96).fillRoundedRect(-width / 2, -31, width, 62, 12)
      .lineStyle(2, 0x72e0cb).strokeRoundedRect(-width / 2, -31, width, 62, 12);
    const icon = this.add.image(-width / 2 + 28, 0, `wicon-${weapon.id}`).setDisplaySize(38, 38);
    icon.texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    label.setPosition(-width / 2 + 54, 0);
    const toast = this.add.container(WIDTH / 2, 100, [background, icon, label]).setAlpha(1).setScale(0.94).setDepth(10000);
    this.uiLayer.add(toast);
    this.weaponToast = toast;
    this.tweens.add({ targets: toast, scale: 1, alpha: 0, delay: 950, duration: 250, onComplete: () => {
      if (this.weaponToast === toast) this.weaponToast = null;
      toast.destroy();
    } });
  }

  private weaponOr(id: string): WeaponDef {
    const weapon = this.weapons.get(id);
    if (weapon) return weapon;
    if (!this.warnedUnknownWeapons.has(id)) {
      this.warnedUnknownWeapons.add(id);
      console.warn(`Unknown weapon id: ${id}; using skip`);
    }
    return this.weapons.get('skip')!;
  }

  private findSilkHook(actor: Actor, angle: number): { anchor: Vec2; length: number; hookable: boolean } | null {
    const origin = actor.position.clone().add(actor.localUp.clone().scale(20));
    const direction = actor.localUp.clone().rotate(angle);
    for (let distance = 1; distance <= SILK_LINE_MAX_LENGTH; distance++) {
      const point = { x: origin.x + direction.x * distance, y: origin.y + direction.y * distance };
      if (!this.terrain.isSolid(point)) continue;
      return {
        anchor: point,
        length: Math.min(SILK_LINE_MAX_LENGTH, Math.hypot(point.x - actor.position.x, point.y - actor.position.y)),
        hookable: this.terrain.isHookableAt(point),
      };
    }
    return null;
  }

  private cutSilkLine(actorId: string): void {
    const line = this.silkLines[actorId];
    if (!line?.attached) return;
    line.attached = false;
    this.silkTrackedAction = true;
    this.syncSilkActionState();
  }

  private silkAmmoSnapshot(): (number | 'infinite')[] {
    return this.inventory.map((team) => team.silk_line?.ammo ?? 0);
  }

  private syncSilkActionState(): void {
    if (!this.action || !Object.keys(this.silkLines).length) return;
    this.silkTrackedAction = true;
    this.action.reserved = {
      ...this.action.reserved,
      silkLines: structuredClone(this.silkLines),
      silkAmmo: this.silkAmmoSnapshot(),
    };
  }

  private tryRally(active: Actor): void {
    if (this.rallyUsed || active.hp <= 0) return;
    const ally = this.actors.find((actor) => actor !== active && actor.team === active.team && actor.hp > 0 &&
      Math.hypot(actor.position.x - active.position.x, actor.position.y - active.position.y) <= RALLY_RADIUS);
    if (!ally) {
      this.showPadToast(t('rallyNoAlly'));
      this.action.reserved = { ...this.action.reserved, rallyUsed: false };
      return;
    }
    active.hp = Math.min(this.match.hp, active.hp + RALLY_HEAL);
    ally.hp = Math.min(this.match.hp, ally.hp + RALLY_HEAL);
    this.rallyUsed = true;
    this.action.reserved = { ...this.action.reserved, rallyUsed: true };
  }

  private defaultWeaponId(): string {
    const team = this.actors[this.turns.active]?.team ?? 0;
    const usable = (id: string): boolean => {
      const stock = this.inventory[team]?.[id];
      return !!this.match.scheme.weapons[id as keyof typeof this.match.scheme.weapons]?.enabled && !!stock && stock.ammo !== 0 && stock.delay === 0;
    };
    if (this.match.scheme.arsenalPreset === 'melee' && usable('hopper_kick')) return 'hopper_kick';
    if (usable('bazooka')) return 'bazooka';
    return this.availableWeapons().find((weapon) => weapon.id !== 'skip' && usable(weapon.id))?.id ?? 'skip';
  }

  private turnTimeAvailable(): boolean {
    return this.flow.turnMs < this.match.turnTimeSec * 1000;
  }

  private finishAction(): void {
    for (const actor of this.actors) {
      if (actor.hp <= 0) continue;
      const stats = this.matchStats[actor.team];
      if (stats) {
        stats.turnsSurvived++;
        insectMatchStats(stats, actor.id).turnsSurvived++;
      }
    }
    recordMatchTurn(this.matchStats, this.totals());
    for (const stock of Object.values(this.inventory[this.actors[this.action.insectId].team])) stock.delay = Math.max(0, stock.delay - 1);
    this.action.hash = stateHash({
      actors: this.actors.map(({ id, position, velocity, hp, planetIndex, waitingToRespawn, spawnShield }) => ({ id, position: { x: position.x, y: position.y }, velocity: { x: velocity.x, y: velocity.y }, hp, planetIndex, ...(this.match.mode === 'classic' ? {} : { waitingToRespawn, spawnShield }) })),
      carves: this.terrain.carves, activeInsectId: this.turns.active, startingTeam: (this.round - 1) % this.match.teams.length,
      ...(this.level.motion?.length ? { levelMotion: this.levelMotion } : {}),
    turn: this.action.turn, weaponId: this.weapon.id, reserved: { ...(this.match.mode === 'classic' ? {} : { mode: this.match.mode, modeState: this.flow.modeSnapshot(), turnManager: this.turns.snapshot(), damageSources: this.damageSources, damageActorSources: this.damageActorSources, actorKills: this.actorKills, statusSources: this.statusSources, statusActorSources: this.statusActorSources }), levelId: this.level.id, roundSeed: this.roundSeed, hazards: this.level.hazards ?? [], biomeHazards: this.biomeHazards, playlist: this.match.playlist, playlistOffset: this.playlistOffset, scheme: this.match.scheme, roundMs: this.flow.roundMs, suddenDeathStarted: this.suddenDeathStarted, worldHalf: this.worldHalf, ...(this.terrain.isFlat ? { flatWaterLevel: this.terrain.waterLevel } : {}), killRepeatAvailable: this.flow.killRepeatAvailable, killRepeatSpent: this.flow.killRepeatSpent, repeatShotActive: this.flow.repeatShotActive, statuses: this.statuses, worldObjects: this.objects.snapshot(), ammo: this.inventory, wind: this.wind, ...(this.action.weather ? { drag: this.weatherDrag } : {}), particles: this.simParticles.pool.map((p) => p && { ...p, x: Math.round(p.x * 256), y: Math.round(p.y * 256), vx: Math.round(p.vx * 256), vy: Math.round(p.vy * 256) }), sprayHits: this.sprayHits, fireCooldown: this.fireCooldown, wingEnergy: this.wingEnergy, wingActive: this.wingActive },
    });
    if (this.action.reserved) this.action.hash = stateHash(`${this.action.hash}:${JSON.stringify(this.action.reserved)}`);
    this.actions.push(this.action);
    if (this.online) {
      if (this.onlineReplayAction) {
        if (this.onlineReplayAction.hash !== this.action.hash) {
          console.error(`online desync seq ${this.action.seq}: expected ${this.onlineReplayAction.hash}, got ${this.action.hash}`);
          this.onlineRecoverySeq = this.action.seq; this.onlineRecoveryDeadline = Date.now() + 5000;
          this.onlineDesyncText.setText(`${t('desync')} · ${this.action.seq} · ${this.action.hash} / ${this.onlineReplayAction.hash}`);
        } else this.onlineLastSeq = Math.max(this.onlineLastSeq, this.action.seq);
        this.onlineReplayAction = null;
        this.inputSource = this.liveInput;
      } else if (this.action.team === this.onlineTeam) {
        this.pendingOnlineActions.push(structuredClone(this.action));
        void this.flushOnlineAction();
      }
      this.updateOnlineStatus();
    }
    if (this.replay) {
      const expected = this.replay.actions[this.action.turn];
      if (expected.hash !== this.action.hash || expected.insectId !== this.action.insectId || expected.weaponId !== this.action.weaponId || JSON.stringify(expected.selects) !== JSON.stringify(this.action.selects) || JSON.stringify(expected.fire) !== JSON.stringify(this.action.fire) || JSON.stringify(expected.shots) !== JSON.stringify(this.action.shots)) {
        console.error(`replay mismatch turn ${this.action.turn}: hash ${expected.hash} / ${this.action.hash}, insect ${expected.insectId} / ${this.action.insectId}`);
        this.replay.failed = true;
        this.replay = null; this.inputSource = this.liveInput;
      } else if (this.actions.length === this.replay.actions.length) {
        console.log('replay OK');
        this.replay = null; this.inputSource = this.liveInput;
      }
    }
  }

  private eliminateOnlineTeam(team: number): void {
    this.flow.respawnQueue.splice(0, this.flow.respawnQueue.length, ...this.flow.respawnQueue.filter((item) => item.team !== team));
    this.flow.eliminatedTeams[team] = true;
    for (const actor of this.actors) {
      if (actor.team !== team) continue;
      actor.hp = 0; actor.waitingToRespawn = false; actor.spawnShield = false;
      if (actor.deadAt === null) {
        actor.deadAt = this.time.now;
        actor.marker.setVisible(false);
        this.pendingDeaths.push(actor);
      }
    }
  }

  private applyOnlineForfeitsAfterAction(seq: number): void {
    let applied = false;
    for (const [team, forfeitSeq] of this.onlineForfeitSeqs) {
      if (forfeitSeq > seq) continue;
      this.eliminateOnlineTeam(team);
      this.onlineForfeitSeqs.delete(team);
      applied = true;
    }
    if (applied) this.skipEliminatedActiveTurns();
  }

  private skipForfeitedActiveTurn(): void {
    let skipped = false;
    while (true) {
      const active = this.actors[this.turns.active];
      if (!active) break;
      const forfeitSeq = this.onlineForfeitSeqs.get(active.team);
      if (forfeitSeq === undefined || this.action.seq < forfeitSeq) break;
      this.eliminateOnlineTeam(active.team);
      this.onlineForfeitSeqs.delete(active.team);
      this.flow.skip();
      skipped = true;
    }
    if (!skipped) return;
    this.skipEliminatedActiveTurns();
    this.startAction();
    const teamIndex = this.actors[this.turns.active]!.team;
    this.announceTurn(this.match.teams[teamIndex]!.name, teamIndex);
  }

  private skipEliminatedActiveTurns(): void {
    let attempts = this.match.teams.length;
    while (attempts-- > 0) {
      const active = this.actors[this.turns.active];
      if (active && (active.hp > 0 || active.waitingToRespawn || this.flow.respawnQueue.some((item) => item.team === active.team))) break;
      this.flow.skip();
    }
  }

  private totals(): number[] { return this.match.teams.map((_team, i) => this.actors.filter((actor) => actor.team === i).reduce((sum, actor) => sum + Math.max(0, actor.hp), 0)); }

  private endRound(winner: number): void {
    if (this.online) this.queueOnlineSnapshot(this.actions.at(-1)!);
    this.gangVictoryTeam = winner;
    this.ending = true;
    sfx.play('round');
    const round = this.flow.round;
    const outcome = this.flow.completeRound(winner);
    if (this.replay && outcome.type === 'round') {
      this.scene.restart({ match: this.match, scores: this.flow.scores, round: this.flow.round, playlistOffset: this.playlistOffset, playlistAnchorId: this.playlistAnchorId, matchMs: this.flow.matchMs, roundMs: this.flow.roundMs, actions: this.actions, stats: this.matchStats, replay: this.replay,
        ...(this.match.scheme.ammoBetweenRounds === 'accumulate' ? { inventory: this.inventory } : {}) });
      return;
    }
    this.pendingRoundBanner = { title: Hud.roundTitle(round, winner, this.match.teams), outcome };
  }

  private endMatch(winner: number, snapshotAlreadyQueued = false): void {
    if (this.matchEndHandled) return;
    this.matchEndHandled = true;
    if (this.online && !snapshotAlreadyQueued) this.queueOnlineSnapshot(this.actions.at(-1)!);
    this.ending = true; sfx.play('win');
    if (this.online) {
      const finish = this.persistOnlineFinish(winner);
      this.onlineResultHandled = true;
      this.clearOnlineSession();
      this.scene.start('Score', { match: this.match, scores: this.flow.scores, winner, online: true, roomCode: this.onlineRoomCode, playerToken: this.onlinePlayerToken, finish, insectNames: this.scoreInsectNames(), voices: this.scoreVoices(), emblems: this.scoreEmblems(), victoryLines: this.scoreVictoryLines(), scoreEntries: this.scoreEntries(), matchStats: this.matchStats, killCounts: this.flow.kills, topKillerName: this.topKillerSummary(), localTeam: this.onlineTeam, levelId: this.level.id, schemeId: this.onlineStart?.schemeId, playlistOffset: this.round + this.playlistOffset, playlistAnchorId: this.playlistAnchorId, finishedMatch: !this.replaySession && !this.replay, actions: this.actions });
      return;
    }
    let nemesisTaunt: string | undefined;
    const rivalTeam = this.nemesisTeamIndex();
    if (this.match.nemesis && !this.replaySession && !this.replay && !this.nemesisMemoryUpdated) {
      this.nemesisMemoryUpdated = true;
      const playerWon = winner === 0 ? true : winner === rivalTeam ? false : null;
      recordNemesisResult(this.match.nemesis.id, playerWon, this.nemesisDamageCategory());
      if (playerWon === true) nemesisTaunt = selectNemesisTaunt('rivalLoses');
      else if (playerWon === false) nemesisTaunt = selectNemesisTaunt('rivalWins');
    }
    this.scene.start('Score', { match: this.match, scores: this.flow.scores, winner, online: false, insectNames: this.scoreInsectNames(), voices: this.scoreVoices(), emblems: this.scoreEmblems(), victoryLines: this.scoreVictoryLines(), scoreEntries: this.scoreEntries(), matchStats: this.matchStats, killCounts: this.flow.kills, topKillerName: this.topKillerSummary(), levelId: this.level.id, schemeId: this.match.scheme.id, playlistOffset: this.round + this.playlistOffset, playlistAnchorId: this.playlistAnchorId, finishedMatch: !this.replaySession && !this.replay, actions: this.actions, ...(nemesisTaunt ? { nemesisTaunt } : {}) });
  }

  private nemesisDamageCategory(): NemesisWeaponCategory | null {
    const totals: Record<NemesisWeaponCategory, number> = { launchers: 0, grenades: 0, melee: 0, other: 0 };
    for (const [id, amount] of Object.entries(this.matchStats[0]?.weaponDamage ?? {})) {
      const action = weaponCategories.find((category) => category.weapons.includes(id))?.action;
      const category = action === 'category1' ? 'launchers' : action === 'category2' ? 'grenades' : action === 'category4' ? 'melee' : 'other';
      totals[category] += amount;
    }
    const best = (Object.keys(totals) as NemesisWeaponCategory[]).reduce((left, right) => totals[right] > totals[left] ? right : left);
    return totals[best] > 0 ? best : null;
  }

  private profileForTeam(index: number): TeamProfile {
    const saved = (this.online ? teamFromPayload(this.onlineStart?.roster[index]?.profile) : null) ?? profileState.teams[index];
    const fallback = teamDefaults[index] ?? teamDefaults[0]!;
    const color = TEAM_TRIMS[index] ?? TEAM_TRIMS[0];
    const profile = saved ?? {
      name: fallback.name, species: fallback.species, color, insectNames: ['', '', '', ''],
      accessory: ACCESSORY_IDS[index] ?? ACCESSORY_IDS[0], tombstone: TOMBSTONE_IDS[index] ?? TOMBSTONE_IDS[0],
      emblem: { icon: EMBLEM_ICONS[index] ?? EMBLEM_ICONS[0], color }, voice: VOICE_IDS[index] ?? VOICE_IDS[0],
    };
    const nemesisId = !this.online && this.match.teams[index]?.controller === 'cpu' ? this.match.nemesis?.id : undefined;
    if (!nemesisId) return profile;
    const definition = nemesisDefinitions[nemesisId];
    return nemesisProfile(nemesisId, profile, t(definition.nameKey), definition.insectNameKeys.map((key) => t(key)));
  }

  private scoreInsectNames(): string[][] { return this.match.teams.map((_team, index) => this.actors.filter((actor) => actor.team === index).map((actor) => actor.displayName)); }
  private topKillerSummary(): string {
    let leader: Actor | undefined; let kills = 0;
    for (const actor of this.actors) {
      const count = this.actorKills[actor.id] ?? 0;
      if (count > kills) { leader = actor; kills = count; }
    }
    return leader ? `${leader.displayName} · ${kills}` : t('noTopKiller');
  }
  private scoreVoices(): TeamProfile['voice'][] { return this.match.teams.map((_team, index) => this.profileForTeam(index).voice); }
  private scoreEmblems(): TeamProfile['emblem'][] { return this.match.teams.map((_team, index) => this.profileForTeam(index).emblem); }
  private scoreVictoryLines(): (string | undefined)[] { return this.match.teams.map((_team, index) => this.profileForTeam(index).victoryLine); }
  private scoreEntries(scores = this.flow.scores): ScoreEntry[] {
    return this.match.teams.map((team, teamIndex) => {
      const profile = this.profileForTeam(teamIndex);
      const playerName = this.online ? this.onlineStart?.roster[teamIndex]?.name ?? profileState.playerName : teamIndex === profileState.activeTeam ? profileState.playerName : profile.name;
      return {
        teamIndex, playerName, teamName: profile.name, species: team.species, faction: profile.faction, insectNames: this.scoreInsectNames()[teamIndex] ?? [],
        kills: this.match.mode === 'deathmatch' ? this.flow.kills[teamIndex] ?? 0 : this.matchStats[teamIndex]?.kills ?? 0, damageDealt: this.matchStats[teamIndex]?.damageDealt ?? 0,
        roundsWon: scores[teamIndex] ?? 0,
      };
    });
  }

  private async persistOnlineFinish(winner: number): Promise<void> {
    const finalSeq = this.actions.length - 1;
    const finalAction = this.pendingOnlineActions.find((item) => item.seq === finalSeq);
    for (let attempt = 0; attempt < 12; attempt++) {
      if (finalAction) {
        try {
          await onlineRequest(`/api/rooms/${this.onlineRoomCode}/actions`, { playerToken: this.onlinePlayerToken, action: finalAction });
        } catch (error) {
          if (!(error instanceof OnlineApiError) || error.status !== 409) return;
          await new Promise((resolve) => window.setTimeout(resolve, 200));
          continue;
        }
      }
      try {
        await onlineRequest(`/api/rooms/${this.onlineRoomCode}/finish`, {
          playerToken: this.onlinePlayerToken, winnerTeam: winner, finalSeq,
        });
        return;
      } catch (error) {
        if (!(error instanceof OnlineApiError) || error.status !== 409) return;
        await new Promise((resolve) => window.setTimeout(resolve, 200));
      }
    }
  }

  private actorHitTest(pos: Vec2, projectileRadius: number): boolean {
    const radius = projectileRadius + 14;
    return this.actors.some((actor) => {
      if (actor.hp <= 0) return false;
      const dx = actor.position.x + actor.localUp.x * 20 - pos.x;
      const dy = actor.position.y + actor.localUp.y * 20 - pos.y;
      return dx * dx + dy * dy <= radius * radius;
    });
  }

  private carveTerrain(pos: Vec2, radius: number, excludeMushroomId?: number): void {
    this.terrain.carve(pos, radius);
    for (const body of this.objects.bodies) {
      const view = this.objectViews.get(body.id);
      if (view && body.data.static && !view.falling && Math.hypot(body.pos.x - pos.x, body.pos.y - pos.y) <= radius + 12) {
        view.invalidated = true;
      }
    }
    this.triggerMushrooms(pos, radius, excludeMushroomId);
  }

  private createWorldObjectTextures(): void {
    const shapes: { key: string; width: number; height: number; draw: (graphics: Phaser.GameObjects.Graphics) => void }[] = [
      {
        key: 'obj-mushroom', width: 36, height: 32,
        draw: (graphics) => {
          graphics.fillStyle(0xf0dfbb).fillRoundedRect(14, 14, 8, 14, 3);
          graphics.fillStyle(0xd9564d).fillEllipse(18, 11, 28, 17);
          graphics.lineStyle(2, 0x372b2a).strokeEllipse(18, 11, 28, 17);
          graphics.fillStyle(0xffedc9).fillCircle(12, 8, 2).fillCircle(23, 12, 2.5);
        },
      },
      {
        key: 'obj-crate', width: 32, height: 30,
        draw: (graphics) => {
          graphics.fillStyle(0x9a6b3f).fillRoundedRect(3, 3, 26, 24, 4);
          graphics.lineStyle(3, 0x30271f).strokeRoundedRect(3, 3, 26, 24, 4);
          graphics.lineStyle(3, 0xe7bf79).lineBetween(7, 13, 25, 13);
          graphics.lineBetween(16, 5, 16, 25);
        },
      },
      {
        key: 'obj-pit', width: 32, height: 20,
        draw: (graphics) => {
          graphics.fillStyle(0x805b3d).fillEllipse(16, 10, 24, 12);
          graphics.lineStyle(2, 0x33231f).strokeEllipse(16, 10, 24, 12);
          graphics.fillStyle(0x2d2925, 0.8).fillEllipse(16, 11, 13, 5);
        },
      },
      {
        key: 'obj-seed', width: 24, height: 24,
        draw: (graphics) => {
          graphics.fillStyle(0xb98a55).fillCircle(12, 12, 8);
          graphics.lineStyle(2, 0x493729).strokeCircle(12, 12, 8);
        },
      },
    ];
    for (const shape of shapes) {
      if (this.textures.exists(shape.key)) continue;
      const graphics = this.add.graphics();
      shape.draw(graphics);
      graphics.generateTexture(shape.key, shape.width, shape.height);
      graphics.destroy();
      this.textures.get(shape.key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  }

  private clearObjectViews(): void {
    for (const view of this.objectViews.values()) if (view.image.active) view.image.destroy();
    this.objectViews.clear();
  }

  private objectSurfaceUp(pos: Vec2): Vec2 {
    if (this.terrain.isFlat) {
      const normal = this.terrain.normalAt(pos, new Phaser.Math.Vector2());
      const length = Math.hypot(normal.x, normal.y);
      return length ? { x: normal.x / length, y: normal.y / length } : { x: 0, y: -1 };
    }
    const planet = this.terrain.planets[this.terrain.nearestPlanetIndex(pos)];
    const radialX = (planet?.center.x ?? CENTER.x) - pos.x;
    const radialY = (planet?.center.y ?? CENTER.y) - pos.y;
    const radialLength = Math.hypot(radialX, radialY);
    const normal = this.terrain.normalAt(pos, new Phaser.Math.Vector2());
    const normalLength = Math.hypot(normal.x, normal.y);
    if (!normalLength || !Number.isFinite(normalLength) || (radialLength && normal.x * -radialX + normal.y * -radialY <= 0)) {
      return radialLength ? { x: -radialX / radialLength, y: -radialY / radialLength } : { x: 0, y: -1 };
    }
    return { x: normal.x / normalLength, y: normal.y / normalLength };
  }

  private drawWorldObjects(): void {
    const present = new Set<number>();
    for (const body of this.objects.bodies) {
      present.add(body.id);
      let view = this.objectViews.get(body.id);
      if (!view) {
        const up = this.objectSurfaceUp(body.pos);
        const kind = body.kind === 'mushroom' ? 'mushroom' : body.kind === 'crate' ? 'crate' : body.kind === 'antlion_pit' ? 'pit' : 'seed';
        const image = this.add.image(body.pos.x, body.pos.y, `obj-${kind}`).setOrigin(0.5).setRotation(Math.atan2(up.y, up.x) + Math.PI / 2);
        this.worldLayer.add(image);
        this.lightRig.apply(image);
        view = { image, x: body.pos.x, y: body.pos.y, up, falling: !body.data.static, invalidated: false };
        this.objectViews.set(body.id, view);
      } else {
        const moved = body.pos.x !== view.x || body.pos.y !== view.y;
        if (!view.falling && (view.invalidated || (body.data.static && moved))) {
          view.up = this.objectSurfaceUp(body.pos);
          view.invalidated = false;
        }
        if (!body.data.static) view.falling = true;
        view.x = body.pos.x;
        view.y = body.pos.y;
        view.image.setRotation(Math.atan2(view.up.y, view.up.x) + Math.PI / 2);
      }
      view.image.setPosition(body.pos.x, body.pos.y);
    }
    for (const [id, view] of this.objectViews) {
      if (present.has(id)) continue;
      view.image.destroy();
      this.objectViews.delete(id);
    }
  }

  private triggerMushrooms(pos: Vec2, radius: number, excludeId?: number): void {
    for (const body of this.objects.bodies) {
      if (body.kind !== 'mushroom' || body.id === excludeId || body.data.triggered) continue;
      if (Math.hypot(body.pos.x - pos.x, body.pos.y - pos.y) <= radius + 14) {
        body.data.triggered = true; body.fuseMs = 0;
      }
    }
  }

  private explodeMushroom(body: WorldObjects['bodies'][number]): void {
    this.carveTerrain(body.pos, 18, body.id);
    const ownerTeam = this.actors.find((actor) => actor.id === body.ownerId)?.team ?? -1;
    for (const actor of this.actors) {
      if (actor.hp <= 0 || actor.spawnShield || Math.hypot(actor.position.x - body.pos.x, actor.position.y - body.pos.y) > 58) continue;
      const status = this.statuses[actor.id] ??= {};
      applyPoison(status, 2, 2);
      applyOil(status, 2);
      this.statusSources[actor.id] = ownerTeam;
      if (this.match.mode === 'deathmatch') this.statusActorSources[actor.id] = body.ownerId;
    }
    for (let index = 0; index < 8; index++) {
      const angle = index * Math.PI / 4 + (this.turnRandom() - 0.5) * 0.35;
      const speed = 70 + this.turnRandom() * 50;
      this.simParticles.spawn({ kind: 'gas', x: body.pos.x, y: body.pos.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, lifeMs: 1200,
        data: { spray: -(body.id + 1), owner: body.ownerId, turn: this.actions.length, hits: [], mushroom: true } });
    }
    this.particles.emit(body.pos, 10, 90, 'dust', presets[this.match.planetPreset].palette);
    this.lightRig.flash('explosion', body.pos, 28);
    sfx.play('explosion', 18);
  }

  private checkCratePickups(): void {
    for (const actor of this.actors) {
      if (actor.hp <= 0) continue;
      const index = this.objects.bodies.findIndex((body) => body.kind === 'crate' && Math.hypot(actor.position.x - body.pos.x, actor.position.y - body.pos.y) <= 28);
      if (index < 0) continue;
      const [crate] = this.objects.bodies.splice(index, 1);
      if (!crate) continue;
      if (crate.data.crateType === 'health') {
        actor.hp = Math.min(this.match.hp, actor.hp + crate.data.crateAmount);
        delete this.statuses[actor.id]?.poison; delete this.statuses[actor.id]?.burn;
        this.hint.setText(t('crateHealthPick')).setVisible(true);
      } else if (crate.data.cratePayload) {
        const stock = this.inventory[actor.team][crate.data.cratePayload];
        if (stock && stock.ammo !== 'infinite') stock.ammo += crate.data.crateAmount;
        this.hint.setText(t('crateAmmoPick')).setVisible(true);
      }
      const teamStats = this.matchStats[actor.team];
      if (teamStats) {
        teamStats.cratesPicked++;
        insectMatchStats(teamStats, actor.id).cratesPicked++;
      }
      this.time.delayedCall(1500, () => { if (this.hint.active) this.hint.setText(t('gameHint')).setVisible(state.settings.showHints); });
      break;
    }
  }

  private scaleDamage(amount: number): number {
    return Math.round(amount * this.match.scheme.damagePct / 100);
  }

  private recordFiredShot(actor: Actor, weaponId: string, origin: Vec2, key?: string): string {
    const shotKey = key ?? `${this.action.turn}:${this.tick}:${actor.id}:${weaponId}:${this.action.shots?.length ?? 0}`;
    const team = this.matchStats[actor.team];
    if (team) registerMatchShot(team, actor.id, weaponId, shotKey, origin);
    return shotKey;
  }

  private stepBiomeHazards(actor: Actor, elapsed: number): void {
    for (const hazard of this.biomeHazards) {
      hazard.damageCooldownMs = Math.max(0, hazard.damageCooldownMs - elapsed);
      if (hazard.kind === 'vent') hazard.phaseMs = (hazard.phaseMs + elapsed) % 4200;
      const touching = actor.grounded && Math.hypot(actor.position.x - hazard.pos.x, actor.position.y - hazard.pos.y) <= hazard.radius + 22;
      if (hazard.kind === 'spark') {
        if (!touching) {
          if (hazard.occupiedActorId === actor.id) hazard.occupiedActorId = null;
          continue;
        }
        if (hazard.occupiedActorId === actor.id) continue;
        hazard.occupiedActorId = actor.id;
      } else if (!touching || hazard.phaseMs >= 1400 || hazard.damageCooldownMs > 0) continue;
      if (actor.hp <= 0 || actor.spawnShield) continue;
      this.damage(hazard.pos, hazard.radius + 42, hazard.kind === 'vent' ? 9 : 8, 0, -1, actor);
      if (hazard.kind === 'vent') hazard.damageCooldownMs = 1800;
      if (!hazard.announced) {
        hazard.announced = true;
        this.pendingTurnBanner = t(hazard.kind === 'vent' ? 'biomeVentHint' : 'biomeSparkHint');
      }
    }
  }

  private damage(
    pos: Vec2, radius: number, max: number, force = 520, attackerTeam = this.action?.team ?? -1,
    exactTarget?: Actor, attackerId?: string, shotKey?: string, damageKind: 'explosion' | 'other' = 'other',
  ): void {
    for (const actor of this.actors) {
      if (exactTarget && actor !== exactTarget) continue;
      if (actor.hp <= 0 || actor.spawnShield) continue;
      const localUp = actor.localUp;
      const insectCenter = new Phaser.Math.Vector2(actor.position.x + localUp.x * 20, actor.position.y + localUp.y * 20);
      const offset = insectCenter.subtract(pos);
      const scale = Math.max(0, 1 - offset.length() / radius);
      const explosionScale = damageKind === 'explosion' ? getSpeciesDef(this.match.teams[actor.team]!.species).passive.explosionDamageScale : 1;
      const amount = this.scaleDamage(Math.round(max * scale * explosionScale));
      if (!amount) continue;
      actor.hp -= amount;
      this.recordDamage(actor, amount, attackerTeam, attackerId, shotKey);
      sfx.play('hit');
      this.hitStop = 60;
      this.pendingFlashes.push(actor);
      if (exactTarget) {
        this.pendingDamageNumbers.push({ x: actor.position.x, y: actor.position.y - 35, amount });
        if (actor.hp <= 0) this.kill(actor);
        continue;
      }
      const knockback = offset.normalize().add(localUp.clone().scale(0.8)).normalize();
      actor.position.add(localUp.clone().scale(2));
      actor.velocity.copy(knockback.scale(force * scale)); actor.grounded = false;
      this.pendingDamageNumbers.push({ x: actor.position.x, y: actor.position.y - 35, amount });
      if (actor.hp <= 0) this.kill(actor);
    }
  }

  private directHit(actor: Actor, amount: number, direction: Vec2, force: number, attackerTeam = this.action?.team ?? -1, attackerId?: string, shotKey?: string): void {
    if (actor.hp <= 0 || actor.spawnShield) return;
    amount = this.scaleDamage(amount);
    if (!amount) return;
    actor.hp -= amount;
    this.recordDamage(actor, amount, attackerTeam, attackerId, shotKey);
    actor.position.add(actor.localUp.clone().scale(2));
    actor.velocity.set(direction.x * force, direction.y * force); actor.grounded = false;
    this.pendingFlashes.push(actor);
    this.pendingDamageNumbers.push({ x: actor.position.x, y: actor.position.y - 35, amount });
    if (actor.hp <= 0) this.kill(actor);
  }

  private applyFallDamage(actor: Actor, landingSpeed: number): void {
    if (!this.match.scheme.fallDamage || landingSpeed <= 620 || actor.hp <= 0 || actor.spawnShield) return;
    const amount = this.scaleDamage(Math.min(30, 1 + Math.floor((landingSpeed - 620) / 35)));
    if (!amount) return;
    actor.hp -= amount;
    this.recordDamage(actor, amount, this.action?.team ?? -1, undefined, undefined, false);
    this.pendingFlashes.push(actor);
    this.pendingDamageNumbers.push({ x: actor.position.x, y: actor.position.y - 35, amount });
    sfx.play('hit');
    if (actor.hp <= 0) this.kill(actor);
  }

  private particleContact(particle: SimParticle, solid: boolean): void {
    const sprayWeapon = this.sprayWeaponByTurn.get(particle.data.spray);
    if (solid && sprayWeapon) this.playSprayImpact(sprayWeapon, particle);
    if (particle.kind === 'fire') {
      if (solid) this.carveTerrain(particle, 2);
      this.triggerMushrooms(particle, 14);
    }
    for (const actor of this.actors) {
      if (actor.hp <= 0 || actor.spawnShield || Math.hypot(actor.position.x + actor.localUp.x * 20 - particle.x, actor.position.y + actor.localUp.y * 20 - particle.y) > 14) continue;
      if (sprayWeapon) this.playSprayImpact(sprayWeapon, particle);
      const owner = this.actors.find((item) => item.id === particle.data.owner);
      const attackerTeam = this.match.mode === 'deathmatch' ? owner?.team ?? -1 : this.action?.team ?? -1;
      const shotKey = !particle.data.mushroom && typeof particle.data.spray === 'number' && particle.data.spray >= 0 && owner
        ? `spray:${particle.data.spray}:${owner.id}` : undefined;
      if (particle.kind === 'gas') {
        if (particle.data.hits.includes(actor.id)) continue;
        particle.data.hits.push(actor.id);
        const counts = this.sprayHits[particle.data.spray] ??= {};
        const count = counts[actor.id] = (counts[actor.id] ?? 0) + 1;
        if (count <= (particle.data.mushroom ? 3 : 10)) this.directHit(actor, particle.data.mushroom ? 1 : 2, { x: particle.vx / (Math.hypot(particle.vx, particle.vy) || 1), y: particle.vy / (Math.hypot(particle.vx, particle.vy) || 1) }, 40, attackerTeam, owner?.id, shotKey);
        if (count === (particle.data.mushroom ? 2 : 3)) {
          const status = this.statuses[actor.id] ??= {};
          applyPoison(status, particle.data.mushroom ? 2 : 4, particle.data.mushroom ? 2 : 3);
          if (particle.data.mushroom) applyOil(status, 2);
          this.statusSources[actor.id] = attackerTeam;
          if (this.match.mode === 'deathmatch') {
            if (owner) this.statusActorSources[actor.id] = owner.id; else delete this.statusActorSources[actor.id];
          }
          const stats = insectMatchStats(this.matchStats[actor.team]!, actor.id);
          stats.statusShotKey = shotKey; stats.statusActorId = owner?.id;
        }
      } else if ((this.fireCooldown[actor.id] ?? -1000) + 150 <= this.simTicks * 1000 / 60) {
        this.fireCooldown[actor.id] = this.simTicks * 1000 / 60;
        const amount = this.scaleDamage(3);
        actor.hp -= amount;
        this.recordDamage(actor, amount, attackerTeam, owner?.id, shotKey);
        this.pendingFlashes.push(actor);
        this.pendingDamageNumbers.push({ x: actor.position.x, y: actor.position.y - 35, amount });
        if (actor.hp <= 0) this.kill(actor);
        applyBurn(this.statuses[actor.id] ??= {}, 2, 2); this.statusSources[actor.id] = attackerTeam;
        if (this.match.mode === 'deathmatch') {
          if (owner) this.statusActorSources[actor.id] = owner.id; else delete this.statusActorSources[actor.id];
        }
        const stats = insectMatchStats(this.matchStats[actor.team]!, actor.id);
        stats.statusShotKey = shotKey; stats.statusActorId = owner?.id;
      }
    }
  }

  private kill(actor: Actor, environmental = false, cause?: 'drowning' | 'fall'): void {
    if (!actor.insect.active || actor.deadAt !== null) return;
    const sourceTeam = this.match.mode === 'deathmatch' && environmental ? -1 : this.damageSources[actor.id] ?? -1;
    const lastSource = insectMatchStats(this.matchStats[actor.team]!, actor.id).lastDamageSource;
    const killerId = this.match.mode === 'deathmatch' ? this.damageActorSources[actor.id] : lastSource?.team === sourceTeam ? lastSource.insectId : undefined;
    const statsTeam = this.match.mode === 'deathmatch' && environmental ? -1 : lastSource?.team ?? -1;
    recordMatchKill(this.matchStats, actor.team, actor.id, statsTeam, lastSource?.insectId);
    if (cause === 'drowning') {
      this.matchStats[actor.team]!.drownings++;
      insectMatchStats(this.matchStats[actor.team]!, actor.id).drownings++;
    } else if (cause === 'fall') {
      this.matchStats[actor.team]!.fallsOutOfWorld++;
      insectMatchStats(this.matchStats[actor.team]!, actor.id).fallsOutOfWorld++;
    }
    if (this.match.mode === 'deathmatch') {
      this.flow.recordDeath(actor.id, actor.team, sourceTeam, this.actions.length);
      actor.waitingToRespawn = true;
      if (sourceTeam >= 0 && sourceTeam !== actor.team) {
        if (killerId) this.actorKills[killerId] = (this.actorKills[killerId] ?? 0) + 1;
      }
    }
    sfx.play('death');
    actor.hp = 0; actor.deadAt = this.time.now; actor.marker.setVisible(false); this.pendingDeaths.push(actor);
  }

  private recordDamage(target: Actor, amount: number, attackerTeam: number, attackerId?: string, shotKey?: string, countAsDealt = true, statsActorId?: string): void {
    const targetStats = insectMatchStats(this.matchStats[target.team]!, target.id);
    const shotTeam = countAsDealt && shotKey ? this.matchStats.findIndex((team) => team.shots[shotKey]) : -1;
    const statsTeam = countAsDealt ? shotTeam >= 0 ? shotTeam : attackerTeam : -1;
    const shot = shotTeam >= 0 ? this.matchStats[shotTeam]!.shots[shotKey!] : undefined;
    const currentActor = this.action?.team === statsTeam ? this.actors[this.action.insectId] : undefined;
    const sourceId = shot?.insectId ?? statsActorId ?? attackerId ?? currentActor?.id;
    recordMatchDamage(this.matchStats, target.team, target.id, amount, statsTeam, sourceId, shotKey, {
      x: target.position.x + target.localUp.x * 20,
      y: target.position.y + target.localUp.y * 20,
    });
    if (countAsDealt && amount > 0 && statsTeam >= 0) targetStats.lastDamageSource = { team: statsTeam, insectId: sourceId, shotKey };
    if (this.match.mode === 'deathmatch' && amount > 0) {
      const previousSource = this.damageSources[target.id];
      this.damageSources[target.id] = attackerTeam;
      const currentActor = attackerId ? this.actors.find((actor) => actor.id === attackerId) : this.actors[this.action?.insectId ?? -1];
      if (attackerTeam < 0) delete this.damageActorSources[target.id];
      else if (currentActor?.team === attackerTeam) this.damageActorSources[target.id] = currentActor.id;
      else if (previousSource !== attackerTeam) delete this.damageActorSources[target.id];
    }
    if (amount <= 0 || attackerTeam < 0 || attackerTeam === target.team || !this.matchStats[attackerTeam]) return;
    this.damageSources[target.id] = attackerTeam;
    if (target.hp <= 0 && attackerTeam === this.action?.team && this.action.turn === this.actions.length && this.action.fire) this.flow.recordKill();
  }

  private respawnQueuedTeam(team: number): void {
    const dueIds = this.flow.takeRespawns(team, this.actions.length);
    if (!dueIds.length) return;
    const planets = this.terrain.planets;
    const samples = this.respawnSamples.filter((sample) => planets[sample.planetIndex]?.isSolid(sample.point) &&
      (this.terrain.waterLevel === undefined || sample.point.y <= this.terrain.waterLevel));
    const enemies = this.actors.filter((actor) => actor.team !== team && actor.hp > 0);
    const tieBreak = matchRandom(this.roundSeed, this.actions.length, 37);
    for (const actorId of dueIds) {
      const actor = this.actors.find((item) => item.id === actorId);
      if (!actor) continue;
      const safeSamples = samples.filter((sample) => {
        const position = new Phaser.Math.Vector2(sample.point.x, sample.point.y).add(new Phaser.Math.Vector2(sample.up.x, sample.up.y).scale(2));
        const tooCloseToActor = this.actors.some((other) => other.hp > 0 && other !== actor && Phaser.Math.Distance.Between(other.position.x, other.position.y, position.x, position.y) < this.level.spawnRules.minSeparation);
        const tooCloseToObject = this.objects.bodies.some((body) => Phaser.Math.Distance.Between(body.pos.x, body.pos.y, position.x, position.y) < 70);
        return !tooCloseToActor && !tooCloseToObject && this.isHazardSpawnSafe(position);
      });
      const candidates = safeSamples.length ? safeSamples : samples;
      let bestDistance = -1; let best: typeof candidates = [];
      for (const sample of candidates) {
        const nearestEnemy = enemies.length
          ? Math.min(...enemies.map((enemy) => Math.hypot(enemy.position.x - sample.point.x, enemy.position.y - sample.point.y)))
          : Number.POSITIVE_INFINITY;
        if (nearestEnemy > bestDistance) { bestDistance = nearestEnemy; best = [sample]; }
        else if (nearestEnemy === bestDistance) best.push(sample);
      }
      const sample = best[Math.floor(tieBreak() * best.length)] ?? samples[0];
      const planet = planets[sample?.planetIndex ?? 0];
      const up = sample ? new Phaser.Math.Vector2(sample.up.x, sample.up.y) : new Phaser.Math.Vector2(0, -1);
      const position = sample
        ? new Phaser.Math.Vector2(sample.point.x, sample.point.y).add(up.clone().scale(2))
        : new Phaser.Math.Vector2(planet?.center.x ?? CENTER.x, (planet?.center.y ?? CENTER.y) - (planet?.gravityRadius ?? baseRadius[this.match.planetPreset]) - 30);
      actor.position.copy(position); actor.velocity.set(0, 0); actor.localUp.copy(up);
      actor.planetIndex = sample?.planetIndex ?? 0; actor.hp = this.match.hp; actor.grounded = true; actor.deadAt = null;
      actor.waitingToRespawn = false; actor.spawnShield = true; actor.spawnViewAt = this.time.now;
      actor.insect.setVisible(true).setAlpha(0).setScale(0.72); actor.marker.setVisible(false);
      const pendingDeath = this.pendingDeaths.indexOf(actor);
      if (pendingDeath >= 0) { this.pendingDeaths.splice(pendingDeath, 1); actor.label.destroy(); }
      actor.label = this.add.text(0, 0, '', { ...textStyle(accessibleTextSize(18)), backgroundColor: state.settings.highContrastHud ? '#000000' : '#18212c' }).setOrigin(0.5, 1);
      actor.labelHp = -1; actor.labelDisplayName = ''; actor.labelColorValue = -1;
      this.worldLayer.add(actor.label);
      delete this.statuses[actor.id]; delete this.statusSources[actor.id]; delete this.statusActorSources[actor.id]; delete this.damageSources[actor.id]; delete this.damageActorSources[actor.id];
      const stats = insectMatchStats(this.matchStats[actor.team]!, actor.id);
      delete stats.lastDamageSource; delete stats.statusShotKey; delete stats.statusActorId;
      const tombstone = actor.tombstoneView;
      if (tombstone?.active) {
        this.tweens.killTweensOf(tombstone);
        this.tweens.add({ targets: tombstone, alpha: 0, scale: 0.4, duration: 260, onComplete: () => {
          tombstone.destroy();
          if (actor.tombstoneView === tombstone) delete actor.tombstoneView;
        } });
      }
    }
  }

  private renderFrame(time: number, delta: number): void {
    const active = this.actors[this.turns.active];
    if (!active) return;
    this.observeVoiceEvents(active);
    this.flushViewEvents();
    this.drawStars(time);
    const canMove = active.hp > 0 && this.turnTimeAvailable() && (this.flow.shotMs < 0 || this.flow.shotMs < this.match.scheme.retreatTimeSec * 1000);
    for (const actor of this.actors) {
      if (actor.hp <= 0 && actor.deadAt === null) {
        actor.heldWeapon.setVisible(false);
        actor.heldAimInitialized = false;
        continue;
      }
      const status = this.statuses[actor.id];
      const statusText = [
        status?.poison ? t('statusPoison') : '', status?.burn ? t('statusBurn') : '',
        status?.wet ? t('statusWet') : '', status?.oily ? t('statusOil') : '', status?.chilled ? t('statusChill') : '',
      ].filter(Boolean).join(' · ');
      drawInsectView(
        actor, { ...this.match.teams[actor.team]!, color: teamDisplayColor(this.match.teams[actor.team]!.color, actor.team), mark: teamPatternMark(actor.team) }, actor === active && actor.hp > 0,
        actor === active && actor.hp > 0 && canMove && this.walkDirection !== 0,
        this.charging && actor.hp > 0, time, this.walkDirection,
        this.wingActive && actor === active, actor.team === this.gangVictoryTeam, statusText,
      );
      const canShowHeldWeapon = actor === active && actor.hp > 0 && !this.ending && !this.pendingWeapon && !this.pendingSkip &&
        !this.weaponMenu.isOpen && !this.menuInputLatch && !this.wingActive && this.walkDirection === 0 && this.touchWalk === 0 &&
        this.projectiles.bodies.length === 0 && this.flow.shotMs < 0 && this.sprayMs < 0 && this.turnTimeAvailable() &&
        (this.weapon.aimMode !== 'none' || this.weapon.id === 'hopper_kick');
      updateHeldWeaponView(actor, canShowHeldWeapon ? this.weapon.id : undefined, canShowHeldWeapon,
        this.match.teams[actor.team].species, delta, time, this.isReplayInput(),
        this.charging && canShowHeldWeapon ? Phaser.Math.Clamp(this.chargeMs / Math.max(1, this.weapon.chargeTimeMs), 0, 1) : 0);
    }
    this.shadowRig.update(this.actors, this.terrain);
    this.surfaceProps.update(delta, time);
    this.glowSources.length = 0;
    for (const body of this.objects.bodies) {
      if (body.kind !== 'mushroom' && !(body.kind === 'crate' && body.data.crateType === 'health')) continue;
      this.glowSources.push(body.pos);
      if (this.glowSources.length === 2) break;
    }
    const flame = this.simParticles.pool.find((particle) => particle?.kind === 'fire');
    this.lightRig.update(delta, time, this.projectiles.bodies, this.glowSources, flame ?? undefined, this.surfaceProps.glowSources);
    this.postFx.update(delta);
    this.liveInput.suspended = this.controlsEditorOpen || this.weaponMenu.isOpen || this.menuInputLatch;
    const liveInput = this.liveInput.read();
    const canBreathe = this.projectiles.bodies.length === 0 && !this.charging && this.walkDirection === 0 && this.touchWalk === 0
      && liveInput.walk === 0 && liveInput.aim === 0 && !liveInput.charge;
    const breathingOffset = this.cameraRig.update(active.position, this.projectiles.bodies[0]?.pos, this.time.now, delta, canBreathe);
    this.syncWeaponFlightSounds();
    this.updateWeaponTrails(time);
    if (this.terrain.isFlat && (this.waterCameraX !== this.cameras.main.scrollX || this.waterCameraY !== this.cameras.main.scrollY || this.waterCameraZoom !== this.cameras.main.zoom)) {
      this.waterCameraX = this.cameras.main.scrollX; this.waterCameraY = this.cameras.main.scrollY; this.waterCameraZoom = this.cameras.main.zoom;
      this.drawFlatWater(time);
    }
    this.backgroundCamera.setScroll(breathingOffset.x * 0.3, breathingOffset.y * 0.3);
    if (this.backdrop?.available) this.backdrop.update(this.cameras.main, this.actors, delta, time, this.wind);
    const activeStatus = this.statuses[active.id];
    const statusMessage = activeStatus?.wetFire || activeStatus?.wet && activeStatus.burn ? t('statusComboWetBurn')
      : activeStatus?.poisonWetExtended || activeStatus?.wet && activeStatus.poison ? t('statusComboWetPoison')
        : activeStatus?.oilIgnited || activeStatus?.oily && activeStatus.burn ? t('statusComboOilBurn')
          : activeStatus?.poison ? t('statusPoisonDesc') : activeStatus?.burn ? t('statusBurnDesc')
            : activeStatus?.wet ? t('statusWetDesc') : activeStatus?.oily ? t('statusOilDesc')
              : activeStatus?.chilled ? t('statusChillDesc') : '';
    this.hud.update(this.match, this.flow.scores, active.team, this.flow.turnMs, this.flow.roundMs, this.totals(), this.wind, this.flow.kills,
      this.match.teams.map((_team, index) => this.actors.filter((actor) => actor.team === index && actor.hp > 0).length),
      this.inputSource instanceof PlagaInput && this.inputSource.thinking, this.match.teams.map((_team, index) => this.profileForTeam(index).faction), statusMessage);
    const wingText = this.wingActive ? `${t('wings')}: ${'▰'.repeat(Math.ceil(this.wingEnergy / 500))} ${(this.wingEnergy / 1000).toFixed(1)}s` : '';
    if (this.wingLabel.text !== wingText) this.wingLabel.setText(wingText);
    this.weaponMenu.update(this.availableWeapons(), this.inventory[active.team], this.weapon, this.fuseMs, this.bounceMode, this.match.scheme.fuseChoice === 'fixed');
    this.drawWeapons(delta, active);
    this.drawAtmosphere();
    if (this.online) this.updateOnlineStatus();
  }

  private drawAtmosphere(): void {
    this.atmosphereGraphics.clear();
    if (!this.suddenDeathStarted || this.match.scheme.suddenDeath !== 'atmosphere') return;
    const reduction = state.settings.flashReduction ? 0.4 : 1;
    const pulse = (0.1 + (Math.sin(this.time.now * 0.003) + 1) * 0.035) * reduction;
    this.atmosphereGraphics.fillStyle(0x731b2a, pulse);
    this.atmosphereGraphics.fillRect(0, 0, WIDTH, 44).fillRect(0, HEIGHT - 44, WIDTH, 44).fillRect(0, 0, 44, HEIGHT).fillRect(WIDTH - 44, 0, 44, HEIGHT);
    this.atmosphereGraphics.lineStyle(7, 0xff796a, 0.75 * reduction).strokeRoundedRect(10, 10, WIDTH - 20, HEIGHT - 20, 32);
  }

  private observeVoiceEvents(active: Actor): void {
    if (this.match.nemesis && !this.nemesisStartTauntShown) {
      this.nemesisStartTauntShown = true;
      this.showNemesisTaunt('start');
    }
    if (this.barkAction !== this.action) { this.barkAction = this.action; this.barkSelectCount = 0; this.barkFireSeen = false; }
    const selectionCount = this.action.selects?.length ?? 0;
    const selected = selectionCount > this.barkSelectCount;
    const fired = Boolean(this.action.fire) && !this.barkFireSeen;
    this.barkSelectCount = selectionCount;
    if (fired) this.barkFireSeen = true;
    if (selected || fired) this.tryWeaponBark(active);
    if (this.barkBubble.visible) {
      if (this.time.now >= this.barkUntil || this.replaySession || this.isReplayInput()) {
        this.barkBubble.setVisible(false); this.nemesisBubbleActorId = null;
      } else {
        const bubbleActor = this.nemesisBubbleActorId ? this.actors.find((actor) => actor.id === this.nemesisBubbleActorId) : undefined;
        const speaker = bubbleActor ?? active;
        this.barkBubble.setPosition(speaker.position.x, speaker.position.y - 65);
      }
    }
    const turnChanged = this.voiceTurnId !== active.id;
    const previousShotActorId = turnChanged ? this.voiceShotActorId : null;
    let previousShotHit = turnChanged && this.voiceShotHit;
    if (turnChanged) {
      this.voiceTurnId = active.id;
      this.voiceShotActorId = null; this.voiceShotHit = false;
    }
    if (this.gangObservedAction !== this.action) {
      this.gangObservedAction = this.action;
      this.gangObservedShotCount = 0;
    }
    const observedShots = Math.max(this.action.shots?.length ?? 0, this.action.fire ? 1 : 0);
    if (observedShots > this.gangObservedShotCount) {
      active.gangFireUntil = this.time.now + 250;
      active.heldRecoilAt = this.time.now;
      this.gangObservedShotCount = observedShots;
    }
    if (this.action.fire && this.voiceActionTurn !== this.action.turn) {
      this.voiceActionTurn = this.action.turn;
      this.voiceShotActorId = active.id; this.voiceShotHit = false;
      sfx.playVoice(this.match.teams[active.team].species, 'taunt', this.profileForTeam(active.team).voice);
    }

    for (const actor of this.actors) {
      const previousHp = this.voiceHp.get(actor.id);
      this.voiceHp.set(actor.id, actor.hp);
      if (previousHp === undefined || actor.hp >= previousHp) continue;
      actor.gangHurtUntil = this.time.now + 450;
      const died = previousHp > 0 && actor.hp <= 0;
      const shooterId = this.voiceShotActorId ?? previousShotActorId;
      const shooter = this.actors.find((item) => item.id === shooterId) ?? active;
      const rivalTeam = this.nemesisTeamIndex();
      const sourceTeam = this.damageSources[actor.id];
      if (rivalTeam >= 0 && actor.team === rivalTeam && sourceTeam === 0) this.showNemesisTaunt(died ? 'rivalDies' : 'playerHits', actor);
      else if (rivalTeam >= 0 && actor.team === 0 && sourceTeam === rivalTeam) {
        const rival = this.actors.find((item) => item.team === rivalTeam);
        if (rival) this.showNemesisTaunt('rivalHits', rival);
      }
      if (actor.team !== shooter.team) {
        if (shooterId !== null && this.damageSources[actor.id] === shooter.team) shooter.gangTauntUntil = this.time.now + 1500;
        sfx.playVoice(this.match.teams[shooter.team].species, died ? 'kill' : 'hit', this.profileForTeam(shooter.team).voice);
        if (this.voiceShotActorId === shooter.id) this.voiceShotHit = true;
        if (previousShotActorId === shooter.id) previousShotHit = true;
      }
      sfx.playVoice(this.match.teams[actor.team].species, died ? 'death' : 'hurt', this.profileForTeam(actor.team).voice);
    }
    if (turnChanged) {
      if (previousShotActorId && !previousShotHit) {
        const previousActor = this.actors.find((actor) => actor.id === previousShotActorId);
        if (previousActor) sfx.playVoice(this.match.teams[previousActor.team].species, 'miss', this.profileForTeam(previousActor.team).voice);
      }
      sfx.playVoice(this.match.teams[active.team].species, 'turn_start', this.profileForTeam(active.team).voice);
    }
  }

  private nemesisTeamIndex(): number {
    return this.match.nemesis ? this.match.teams.findIndex((team, index) => index > 0 && team.controller === 'cpu') : -1;
  }

  private showNemesisTaunt(event: NemesisTauntEvent, rival?: Actor): void {
    if (!this.match.nemesis || this.online || this.replaySession || this.replay || !state.settings.insectBarks || this.isReplayInput()) return;
    const rivalTeam = this.nemesisTeamIndex();
    const speaker = rival ?? this.actors.find((actor) => actor.team === rivalTeam);
    if (rivalTeam < 0 || !speaker || this.nemesisTauntTurn === this.action.turn) return;
    this.nemesisTauntTurn = this.action.turn;
    this.barkTurn = this.action.turn;
    this.nemesisBubbleActorId = speaker.id;
    this.barkBubble.setText(selectNemesisTaunt(event)).setPosition(speaker.position.x, speaker.position.y - 65).setVisible(true);
    this.barkUntil = this.time.now + 1800;
    sfx.playVoice(this.match.teams[rivalTeam]!.species, 'taunt', this.profileForTeam(rivalTeam).voice);
  }

  private tryWeaponBark(active: Actor): void {
    const key = barkKeys[this.weapon.id];
    if (!key || !state.settings.insectBarks || this.isReplayInput() || this.barkTurn === this.action.turn || this.nemesisTauntTurn === this.action.turn || sfx.hasActiveVoice() || viewRandom() >= 0.4) return;
    this.barkTurn = this.action.turn;
    this.nemesisBubbleActorId = null;
    sfx.playBark(this.match.teams[active.team].species, this.profileForTeam(active.team).voice);
    const lines = t(key).split('|');
    const faction = this.profileForTeam(active.team).faction;
    const line = faction && viewRandom() < 0.5 ? selectFactionBark(faction) : lines[Math.floor(viewRandom() * lines.length)] ?? '';
    this.barkBubble.setText(line).setPosition(active.position.x, active.position.y - 65).setVisible(true);
    this.barkUntil = this.time.now + 1800;
  }

  private flushViewEvents(): void {
    if (this.pendingTurnBanner) {
      this.hud.turnBanner(this.pendingTurnBanner, this.uiLayer); this.pendingTurnBanner = null;
    }
    if (this.pendingRoundBanner) {
      const { title, outcome } = this.pendingRoundBanner; this.pendingRoundBanner = null;
      this.suspendPerformanceGuardian(2000);
      this.hud.roundBanner(title, this.uiLayer);
      this.time.delayedCall(1800, () => {
        if (outcome.type === 'match') this.endMatch(outcome.winner, true);
        else this.scene.restart({
          match: this.match, scores: this.flow.scores, round: this.flow.round, playlistOffset: this.playlistOffset, playlistAnchorId: this.playlistAnchorId, matchMs: this.flow.matchMs, roundMs: this.flow.roundMs, actions: this.actions, stats: this.matchStats,
          replaySession: this.replaySession,
          performanceLow: this.autoQualityDowngraded,
          ...(this.match.scheme.ammoBetweenRounds === 'accumulate' ? { inventory: this.inventory } : {}),
          ...(this.online ? { online: true, roomCode: this.onlineRoomCode, playerToken: this.onlinePlayerToken, playerId: this.onlinePlayerId, startPayload: this.onlineStart, pendingOnlineActions: this.pendingOnlineActions, pendingOnlineSnapshots: this.pendingOnlineSnapshots } : {}),
        });
      });
    }
    for (const actor of this.pendingFlashes.splice(0)) {
      if (!this.replay) this.goo.hit(actor.position, actor.localUp, this.match.teams[actor.team]!.species, false);
      if (!state.settings.flashReduction) {
        actor.flash.setVisible(true);
        this.time.delayedCall(100, () => { if (actor.flash.active) actor.flash.setVisible(false); });
      }
    }
    for (const actor of this.pendingDeaths.splice(0)) {
      if (!this.replay) this.goo.hit(actor.position, actor.localUp, this.match.teams[actor.team]!.species, true);
      actor.label.destroy();
      const teamColor = teamDisplayColor(this.match.teams[actor.team]!.color, actor.team);
      const ring = this.add.circle(actor.position.x, actor.position.y, 10).setStrokeStyle(3, teamColor);
      this.worldLayer.add(ring);
      this.tweens.add({ targets: ring, scale: 4, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
      const tombstone = createTombstone(this, actor.position, actor.tombstone, teamColor)
        .setPosition(actor.position.x + actor.localUp.x * 17, actor.position.y + actor.localUp.y * 17)
        .setRotation(Math.atan2(actor.localUp.y, actor.localUp.x) + Math.PI / 2).setAlpha(0.15).setScale(0.55);
      actor.tombstoneView = tombstone;
      this.worldLayer.add(tombstone);
      this.tweens.add({ targets: tombstone, scale: 1, alpha: 1, duration: 320, ease: 'Back.Out' });
    }
    for (const item of this.pendingDamageNumbers.splice(0)) {
      const text = this.add.text(item.x, item.y, `-${item.amount}`, textStyle(accessibleTextSize(26)));
      this.worldLayer.add(text);
      this.tweens.add({ targets: text, y: text.y - 50, alpha: 0, duration: 700, onComplete: () => text.destroy() });
    }
  }

  private drawWeapons(delta: number, active: Actor): void {
    const g = this.weaponGraphics;
    g.clear();
    for (const actor of this.actors) {
      const line = this.silkLines[actor.id];
      if (!line?.attached || actor.hp <= 0) continue;
      const start = actor.position.clone().add(actor.localUp.clone().scale(20));
      const dx = line.anchor.x - start.x, dy = line.anchor.y - start.y;
      const length = Math.hypot(dx, dy);
      if (length <= 0) continue;
      const color = teamDisplayColor(0xe4c6ff, actor.team);
      g.lineStyle(2, color, 0.88);
      for (let distance = 0; distance < length; distance += 14) {
        const end = Math.min(length, distance + 8);
        g.lineBetween(start.x + dx * distance / length, start.y + dy * distance / length,
          start.x + dx * end / length, start.y + dy * end / length);
      }
      g.fillStyle(color, 0.92).fillCircle(line.anchor.x, line.anchor.y, 3);
    }
    if (this.weapon.id === 'silk_line' && active.hp > 0 && !this.silkLines[active.id]?.attached) {
      const origin = active.position.clone().add(active.localUp.clone().scale(20));
      const direction = active.localUp.clone().rotate(active.aimAngle);
      const hit = this.findSilkHook(active, active.aimAngle);
      const range = hit?.length ?? SILK_LINE_MAX_LENGTH;
      const color = teamDisplayColor(0xe4c6ff, active.team);
      g.fillStyle(color, 0.7);
      for (let distance = 12; distance <= range; distance += 18) {
        g.fillCircle(origin.x + direction.x * distance, origin.y + direction.y * distance, 2);
      }
      if (hit) g.lineStyle(2, color, hit.hookable ? 0.95 : 0.55).strokeCircle(hit.anchor.x, hit.anchor.y, 6);
    }
    if (this.inputSource.read().precise && active.hp > 0) {
      const direction = active.localUp.clone().rotate(active.aimAngle);
      const origin = active.position.clone().add(active.localUp.clone().scale(30));
      g.fillStyle(teamDisplayColor(0xd7f4ff, active.team), 0.72);
      for (let distance = 12; distance <= 240; distance += 18) {
        g.fillCircle(origin.x + direction.x * distance, origin.y + direction.y * distance, 2);
      }
    }
    if (this.wingActive && active.hp > 0 && this.wingEnergy > 0) {
      const up = active.localUp, tangent = new Phaser.Math.Vector2(-up.y, up.x);
      const center = active.position.clone().add(up.clone().scale(18));
      const span = 15 + 5 * Math.sin(this.time.now * 0.02);
      g.lineStyle(4, teamDisplayColor(0xb9e8ff, active.team), 0.8).lineBetween(center.x - tangent.x * span, center.y - tangent.y * span, center.x + tangent.x * span, center.y + tangent.y * span);
    }
    for (const particle of this.simParticles.pool) if (particle) g.fillStyle(particle.kind === 'gas' ? 0x8dd64b : 0xff7c22, 0.55).fillCircle(particle.x, particle.y, particle.kind === 'gas' ? 8 : 5);
    for (const actor of this.actors) {
      const status = this.statuses[actor.id];
      if (actor.hp > 0 && status?.poison) g.fillStyle(0x82e04c, 0.65).fillCircle(actor.position.x, actor.position.y - 28, 5);
      if (actor.hp > 0 && status?.burn) g.fillStyle(0xff8020, 0.8).fillCircle(actor.position.x + 8, actor.position.y - 32, 5);
    }
    for (const scorch of this.scorches) g.fillStyle(0x64b93c, 0.65).fillCircle(scorch.pos.x, scorch.pos.y, 10);
    this.drawWorldObjects();
    for (const body of this.projectiles.bodies) {
      if (this.weapon.projectile.trail) this.addTrail(body.pos);
      g.fillStyle(0xff9b3d, 0.1).fillCircle(body.pos.x, body.pos.y, body.radius * 4);
      g.fillStyle(0xffc45f, 0.2).fillCircle(body.pos.x, body.pos.y, body.radius * 2.4);
      g.fillStyle(0xa8652a).fillEllipse(body.pos.x, body.pos.y, body.radius * 2, body.radius * 2.5);
      g.fillStyle(0x70421e).fillEllipse(body.pos.x, body.pos.y - body.radius * 0.6, body.radius * 2, body.radius);
    }
    for (let index = 0; index < this.trailCount; index++) {
      const dot = this.trailBuffer[(this.trailStart + index) % this.trailBuffer.length]!;
      dot.life -= delta;
      g.fillStyle(0xffa34f, Math.max(0, dot.life / 200));
      g.fillCircle(dot.x, dot.y, 3);
    }
    while (this.trailCount && this.trailBuffer[this.trailStart]!.life <= 0) {
      this.trailStart = (this.trailStart + 1) % this.trailBuffer.length;
      this.trailCount--;
    }
    this.particles.draw(g, delta, this.gravityAt, this.terrain);
    this.goo.update(g, delta, this.gravityAt);
  }

  private addTrail(pos: Vec2): void {
    if (this.trailCount === this.trailBuffer.length) {
      const old = this.trailBuffer;
      this.trailBuffer = Array.from({ length: old.length * 2 }, (_, index) =>
        index < old.length ? old[(this.trailStart + index) % old.length]! : { x: 0, y: 0, life: 0 });
      this.trailStart = 0;
    }
    const index = (this.trailStart + this.trailCount) % this.trailBuffer.length;
    const dot = this.trailBuffer[index]!;
    dot.x = pos.x; dot.y = pos.y; dot.life = 200;
    this.trailCount++;
  }

  private drawStaticHazards(): void {
    const g = this.hazardGraphics;
    g.clear();
    for (const hazard of this.level.hazards ?? []) {
      if (hazard.type === 'gravity-well') {
        const x = CENTER.x + hazard.offset.x; const y = CENTER.y + hazard.offset.y;
        g.fillStyle(0x281638, 0.78).fillCircle(x, y, hazard.radius);
        g.lineStyle(4, 0xc07bff, 0.88).strokeCircle(x, y, hazard.radius + 3);
        g.lineStyle(2, 0x7d4ca8, 0.65).strokeCircle(x, y, hazard.radius + 14);
      } else {
        g.lineStyle(6, 0xff627e, 0.58).strokeCircle(CENTER.x, CENTER.y, hazard.radius);
        g.lineStyle(2, 0xffb3bc, 0.44).strokeCircle(CENTER.x, CENTER.y, hazard.radius - 9);
      }
    }
    for (const hazard of this.biomeHazards) {
      if (hazard.kind === 'vent') {
        g.fillStyle(0xd94b28, 0.34).fillCircle(hazard.pos.x, hazard.pos.y, hazard.radius + 9);
        g.fillStyle(0xff713b, 0.88).fillCircle(hazard.pos.x, hazard.pos.y, hazard.radius * 0.55);
        g.lineStyle(3, 0xffc078, 0.82).strokeCircle(hazard.pos.x, hazard.pos.y, hazard.radius);
      } else {
        g.fillStyle(0x263344, 0.92).fillRoundedRect(hazard.pos.x - 25, hazard.pos.y - 7, 50, 14, 3);
        g.lineStyle(3, 0xffd25c, 0.9).strokeRoundedRect(hazard.pos.x - 25, hazard.pos.y - 7, 50, 14, 3);
        g.lineStyle(2, 0x7fe8ff, 0.82).lineBetween(hazard.pos.x - 13, hazard.pos.y - 4, hazard.pos.x - 5, hazard.pos.y + 4)
          .lineBetween(hazard.pos.x + 5, hazard.pos.y - 4, hazard.pos.x + 13, hazard.pos.y + 4);
      }
    }
    const acidCenter = this.terrain.planets[0]?.center;
    if (acidCenter && this.levelMotion.acidRadius > 0) {
      const liquid = this.activeBiome.liquid;
      g.fillStyle(liquid?.color ?? 0x9acf26, 0.25).fillCircle(acidCenter.x, acidCenter.y, this.levelMotion.acidRadius);
      g.lineStyle(5, liquid?.glow ?? 0xcaff45, 0.9).strokeCircle(acidCenter.x, acidCenter.y, this.levelMotion.acidRadius);
    }
    if (this.suddenDeathStarted && this.match.scheme.suddenDeath === 'atmosphere') {
      g.lineStyle(8, 0xff796a, 0.55).strokeRect(CENTER.x - this.worldHalf, CENTER.y - this.worldHalf, this.worldHalf * 2, this.worldHalf * 2);
    }
  }

  private drawFlatWater(time = 0): void {
    const flat = this.terrain.flatWorld;
    if (!flat) return;
    if (!this.waterGraphics) {
      this.waterGraphics = this.add.graphics();
      this.worldLayer.add(this.waterGraphics);
    }
    const graphics = this.waterGraphics;
    const { left, top, width, height } = flat.bounds;
    const bottom = top + height;
    graphics.clear();
    if (flat.waterLevel < bottom) {
      const liquid = this.activeBiome.liquid;
      graphics.fillStyle(liquid?.color ?? 0x167da2, 0.38).fillRect(left, flat.waterLevel, width, bottom - flat.waterLevel);
      graphics.lineStyle(4, liquid?.foam ?? 0x7cecff, 0.82).beginPath();
      const step = Math.max(12, width / 160);
      const phase = time * 0.001;
      graphics.moveTo(left, flat.waterLevel + Math.sin(left * 0.009 + phase) * 3);
      for (let x = left + step; x < left + width; x += step) graphics.lineTo(x, flat.waterLevel + Math.sin(x * 0.009 + phase) * 3);
      graphics.lineTo(left + width, flat.waterLevel + Math.sin((left + width) * 0.009 + phase) * 3).strokePath();
    }
  }

  private drawStars(time: number): void {
    if (this.backdrop?.available) return;
    for (const layer of this.starLayers) {
      layer.graphics.clear();
      for (const star of layer.stars) {
        const shimmer = star.twinkle ? 0.55 + 0.45 * Math.sin(time * 0.001 + star.phase) : 1;
        layer.graphics.fillStyle(0xdce9ff, star.alpha * shimmer).fillCircle(star.x, star.y, star.radius);
      }
    }
  }
}