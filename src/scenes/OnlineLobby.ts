import Phaser from 'phaser';
import { defaultMatch, saveMatch, state, teamDefaults, type PlanetPreset } from '../config/matchConfig';
import { applySchemeToMatch, saveScheme, sanitizeScheme } from '../config/scheme';
import { cycleSchemeField, schemeBiomePickerHtml, schemeEditorHtml, schemeFingerprint, schemePresetCardsHtml, schemeSummaryHtml, selectSchemePreset } from '../config/schemeEditor';
import { t, type TextKey } from '../i18n';
import { getLevelDef, levelDefs } from '../levels/registry';
import { OnlineApiError, normalizeRoomCode, onlineRequest, type OnlineRoom, type OnlineStartPayload, type PublicRoom } from '../online/api';
import { profileState, profilePayload, saveProfile, teamFromPayload, trimHex, type TeamProfile } from '../profile/playerProfile';
import { factionEmblemTexture, factionName } from '../profile/factions';
import { accessoryIcon, accessoryLabel, profileEditorHtml, randomizeProfileTeam, refreshProfilePreview, updateProfileField } from '../profile/profileEditor';
import { insectPreviewTexture } from '../game/Insect';
import { getSpeciesDef } from '../game/species';
import { FONT_TITLE, FONT_UI } from '../ui/theme';
import { schemeIconSources, textureDataUrl } from '../ui/schemeIcons';
import { weaponIconIds, type WeaponIconId } from '../ui/weaponIcons';
import { BIOME_CHOICES, type BiomeChoice } from '../fx/biomeIds';
import { biomeForLevel, resolveBiomeForLevel } from '../fx/biomes';

const CODE_KEY = 'killsect.online.room';
const TOKEN_KEY = 'killsect.online.token';
const NAME_KEY = 'killsect.online.name';
const weaponNames: Record<WeaponIconId, TextKey> = {
  bazooka: 'bazooka', gall_grenade: 'gall', egg_sac: 'eggSac', skip: 'skip', formic_spit: 'spit', hopper_kick: 'kick',
  blast_cocoon: 'cocoon', antlion_pit: 'pit', insecticide: 'insecticide', flamethrower: 'flamethrower', wings: 'wings', silk_line: 'silkLine',
};
function schemeTitle(id: string): string {
  const keys: Record<string, TextKey> = {
    'acorn-only': 'presetAcornOnly', melee: 'presetMelee', ultraviolento: 'presetUltraviolento',
    ajedrecista: 'presetAjedrecista', 'armas-limitadas': 'presetArmasLimitadas', relampago: 'presetRelampago',
    custom: 'schemeCustom',
  };
  return t(keys[id] ?? 'classic');
}

function levelName(levelId: string): string { return t(getLevelDef(levelId).nameKey as TextKey); }
function levelPreset(levelId: string): PlanetPreset { return getLevelDef(levelId).planets[0]?.preset ?? 'medium'; }

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}

export class OnlineLobby extends Phaser.Scene {
  private root!: HTMLElement;
  private dom!: Phaser.GameObjects.DOMElement;
  private room: OnlineRoom | null = null;
  private startPayload: OnlineStartPayload | null = null;
  private playerId = '';
  private playerToken = '';
  private isHost = false;
  private publicRooms: PublicRoom[] = [];
  private roomListTimer = 0;
  private roomTimer = 0;
  private error = '';
  private notice = '';
  private name = '';
  private roomName = '';
  private joinCode = '';
  private visibility: 'public' | 'private' = 'public';
  private busy = false;
  private closed = false;
  private draftLevelId: string | null = null;
  private draftPlaylist: boolean | null = null;
  private draftMaxPlayers: number | null = null;
  private initialRender = true;
  private transitionPending = false;
  private noticeTimer = 0;
  private guestResetKey = '';
  private readonly previewImage = (team: TeamProfile, slot: number): string => insectPreviewTexture(this, team.species, trimHex(team.color), team.insectAccessories?.[slot] ?? team.accessory);
  private readonly onInput = (event: Event): void => {
    const input = event.target as HTMLInputElement | HTMLSelectElement;
    if (input instanceof HTMLSelectElement && input.dataset.profileVictory !== undefined) {
      const index = Number(input.dataset.profileVictory);
      const field = this.root.querySelector<HTMLInputElement>(`[name="profile.team.${index}.victoryLine"]`);
      if (field) { field.value = input.value; updateProfileField(profileState, field.name, field.value); saveProfile(); }
      return;
    }
    if (input.name === 'playerName') {
      this.name = input.value; updateProfileField(profileState, 'profile.playerName', input.value); sessionStorage.setItem(NAME_KEY, this.name); saveProfile();
    }
    if (input.name?.startsWith('profile.')) {
      updateProfileField(profileState, input.name, input.value); this.name = profileState.playerName; sessionStorage.setItem(NAME_KEY, this.name); saveProfile();
      const index = Number(input.name.match(/^profile\.team\.([01])\./)?.[1]);
      if (Number.isInteger(index) && profileState.teams[index]) {
        if (input.name.endsWith('.species')) {
          const trait = this.root.querySelector<HTMLElement>(`[data-profile-species-trait="${index}"]`);
          if (trait) trait.textContent = t(getSpeciesDef(profileState.teams[index]!.species).passive.traitTextKey);
        }
        if (input.name.endsWith('.victoryLine')) {
          const preset = this.root.querySelector<HTMLSelectElement>(`[data-profile-victory="${index}"]`);
          if (preset) preset.value = Array.from(preset.options).some((option) => option.value && option.value === input.value) ? input.value : '';
        }
        refreshProfilePreview(this.root, profileState, index, this.previewImage);
      }
    }
    if (input.name === 'roomName') this.roomName = input.value;
    if (input.name === 'roomCode') this.joinCode = input.value;
    if (input.name === 'visibility') this.visibility = input.value === 'private' ? 'private' : 'public';
    if (input.name === 'hostLevel') this.draftLevelId = input.value;
    if (input.name === 'hostPlaylist') this.draftPlaylist = (input as HTMLInputElement).checked;
    if (input.name === 'hostMaxPlayers') this.draftMaxPlayers = Number(input.value);
  };
  private readonly onClick = (event: Event): void => {
    const target = event.target as HTMLElement;
    const randomButton = target.closest<HTMLButtonElement>('[data-profile-random]');
    if (randomButton) {
      const index = Number(randomButton.dataset.profileRandom);
      randomizeProfileTeam(profileState, index, state.settings.language); saveProfile();
      profileState.teams[index]?.insectNames.forEach((name, slot) => {
        const input = this.root.querySelector<HTMLInputElement>(`[name="profile.team.${index}.insect.${slot}"]`);
        if (input) input.value = name;
      });
      refreshProfilePreview(this.root, profileState, index, this.previewImage);
      return;
    }
    if (this.room && this.isHost) {
      const onlineMode = target.closest<HTMLButtonElement>('[data-online-mode]')?.dataset.onlineMode;
      const killTarget = target.closest<HTMLButtonElement>('[data-online-kill-target]');
      const preset = target.closest<HTMLButtonElement>('[data-scheme-preset]');
      const field = target.closest<HTMLButtonElement>('[data-scheme-field]')?.dataset.schemeField;
      const biomeChoice = target.closest<HTMLButtonElement>('[data-biome-choice]')?.dataset.biomeChoice;
      let changed = false;
      if (onlineMode === 'classic' || onlineMode === 'deathmatch' || onlineMode === 'ffa') {
        if (state.scheme.onlineMode !== onlineMode) {
          if (onlineMode === 'classic' && this.room.players.length > 2) {
            this.notice = t('onlineClassicNeedsTwo');
            window.clearTimeout(this.noticeTimer);
            this.noticeTimer = window.setTimeout(() => {
              if (this.notice === t('onlineClassicNeedsTwo')) { this.notice = ''; this.render(); }
            }, 4000);
            this.render();
            return;
          }
          const currentCapacity = this.selectedMaxPlayers();
          state.scheme.onlineMode = onlineMode;
          this.draftMaxPlayers = onlineMode === 'classic' ? 2 : onlineMode === 'ffa' && currentCapacity < 3 ? 3 : currentCapacity;
          state.scheme.id = 'custom';
          changed = true;
        }
      } else if (killTarget) {
        const values = [5, 10, 15] as const;
        state.scheme.killTarget = values[(values.indexOf(state.scheme.killTarget) + 1) % values.length]!;
        state.scheme.id = 'custom';
        changed = true;
      } else if (biomeChoice && BIOME_CHOICES.includes(biomeChoice as BiomeChoice)) {
        state.scheme.biome = biomeChoice as BiomeChoice;
        state.scheme.id = 'custom';
        changed = true;
      } else if (preset) {
        const selected = selectSchemePreset(preset.dataset.schemePreset ?? '');
        if (selected) {
          const currentMode = state.scheme.onlineMode;
          const currentKillTarget = state.scheme.killTarget;
          Object.assign(state.scheme, selected, { onlineMode: currentMode, killTarget: currentKillTarget });
          changed = true;
        }
      } else if (field) {
        cycleSchemeField(state.scheme, field);
        changed = true;
      }
      if (changed) {
        state.match.scheme = state.scheme; applySchemeToMatch(state.match, state.scheme); saveScheme(state.scheme); saveMatch(); this.render();
        return;
      }
    }
    const button = target.closest<HTMLButtonElement>('button[data-action]');
    if (button && !button.disabled) void this.action(button.dataset.action ?? '');
  };

  constructor() { super('OnlineLobby'); }

  create(): void {
    this.closed = false;
    window.clearTimeout(this.noticeTimer); this.noticeTimer = 0; this.guestResetKey = '';
    this.initialRender = true; this.transitionPending = false;
    this.draftLevelId = null; this.draftPlaylist = null; this.draftMaxPlayers = null;
    this.name = profileState.playerName || sessionStorage.getItem(NAME_KEY) || '';
    const root = document.createElement('div');
    root.id = 'online-lobby';
    root.style.width = '1920px'; root.style.height = '1080px'; root.style.boxSizing = 'border-box';
    this.dom = this.add.dom(0, 0, root).setOrigin(0, 0);
    this.root = root;
    this.root.addEventListener('input', this.onInput);
    this.root.addEventListener('change', this.onInput);
    this.root.addEventListener('click', this.onClick);
    this.input.keyboard?.on('keydown-ESC', this.back);
    this.events.once('shutdown', this.shutdown, this);
    this.render();
    void this.resumeOrJoinLink();
  }

  private readonly back = (): void => { void this.leaveAndReturn(); };

  private shutdown(): void {
    this.closed = true;
    window.clearInterval(this.roomListTimer);
    window.clearInterval(this.roomTimer);
    window.clearTimeout(this.noticeTimer);
    this.root?.removeEventListener('input', this.onInput);
    this.root?.removeEventListener('change', this.onInput);
    this.root?.removeEventListener('click', this.onClick);
    this.input.keyboard?.off('keydown-ESC', this.back);
    this.dom?.destroy();
  }

  private async resumeOrJoinLink(): Promise<void> {
    if (!navigator.onLine) {
      this.error = t('offline');
      this.render();
      return;
    }
    const urlCode = new URLSearchParams(window.location.search).get('room');
    const savedCode = sessionStorage.getItem(CODE_KEY);
    const savedToken = sessionStorage.getItem(TOKEN_KEY);
    let resumeFailed = false;
    if (savedCode && savedToken && (!urlCode || urlCode.toUpperCase() === savedCode)) {
      try {
        const result = await onlineRequest<{ room: OnlineRoom; playerId: string }>(`/api/rooms/${savedCode}/resume`, { playerToken: savedToken });
        if (this.closed) return;
        this.useRoom(savedCode, savedToken, result.room, result.playerId);
        return;
      } catch (error) {
        if (this.closed) return;
        if (error instanceof OnlineApiError && error.status === 409) {
          window.setTimeout(() => { if (!this.closed) void this.resumeOrJoinLink(); }, 2000);
          return;
        }
        sessionStorage.removeItem(CODE_KEY); sessionStorage.removeItem(TOKEN_KEY);
        this.error = this.message(error);
        resumeFailed = true;
      }
    }
    if (savedCode && savedToken && urlCode && urlCode.toUpperCase() !== savedCode) {
      void onlineRequest(`/api/rooms/${savedCode}/leave`, { playerToken: savedToken }).catch(() => undefined);
      sessionStorage.removeItem(CODE_KEY); sessionStorage.removeItem(TOKEN_KEY);
    }
    this.render();
    if (urlCode && !resumeFailed) await this.join(urlCode);
    else this.startRoomListPolling();
  }

  private async action(name: string): Promise<void> {
    if (name === 'back') { await this.leaveAndReturn(); return; }
    if (name === 'retry') { await this.retryConnection(); return; }
    if (name === 'create') { await this.createRoom(); return; }
    if (name === 'join') { await this.join(this.joinCode); return; }
    if (name === 'quick') { await this.quickJoin(); return; }
    if (name === 'copy') { await this.copyLink(); return; }
    if (name === 'ready') { await this.toggleReady(); return; }
    if (name === 'save-settings') { await this.saveSettings(); return; }
    if (name === 'start') { await this.startMatch(); return; }
    if (name === 'enter') { this.enterMatch(); return; }
    if (name.startsWith('join:')) { await this.join(name.slice(5)); }
  }

  private async createRoom(): Promise<void> {
    const name = this.roomName.trim();
    if (!name) { this.error = t('roomName'); this.render(); return; }
    await this.perform(async () => {
      const result = await onlineRequest<{ code: string; playerToken: string }>('/api/rooms', {
        name, visibility: this.visibility, hostName: this.playerName(), profile: profilePayload(profileState), schemeId: state.scheme.id, scheme: state.scheme,
        levelId: state.match.levelId, playlist: state.match.playlist, maxPlayers: state.scheme.onlineMode === 'ffa' ? 3 : 2,
      });
      await this.enterRoom(result.code, result.playerToken);
    });
  }

  private async join(value: string): Promise<void> {
    const normalized = normalizeRoomCode(value);
    if (!normalized.code) { this.error = t('roomCodeInvalid'); this.render(); return; }
    await this.perform(async () => {
      const result = await onlineRequest<{ playerToken: string }>(`/api/rooms/${normalized.code}/join`, { name: this.playerName(), profile: profilePayload(profileState) });
      await this.enterRoom(normalized.code!, result.playerToken);
    });
  }

  private async quickJoin(): Promise<void> {
    await this.perform(async () => {
      const result = await onlineRequest<{ code: string; playerToken: string }>('/api/quick', { name: this.playerName(), profile: profilePayload(profileState) });
      await this.enterRoom(result.code, result.playerToken);
    });
  }

  private playerName(): string { return (profileState.playerName.trim() || this.name.trim() || 'Player').slice(0, 16); }

  private maxPlayerChoices(): number[] {
    if (state.scheme.onlineMode === 'classic') return [2];
    return state.scheme.onlineMode === 'ffa' ? [3, 4] : [2, 3, 4];
  }

  private selectedMaxPlayers(): number {
    const choices = this.maxPlayerChoices();
    const desired = this.draftMaxPlayers ?? this.room?.maxPlayers ?? (state.scheme.onlineMode === 'ffa' ? 3 : 2);
    return choices.includes(desired) ? desired : choices[0]!;
  }

  private async enterRoom(code: string, token: string): Promise<void> {
    const result = await onlineRequest<{ room: OnlineRoom; playerId: string }>(`/api/rooms/${code}/resume`, { playerToken: token });
    if (this.closed) return;
    sessionStorage.setItem(CODE_KEY, code); sessionStorage.setItem(TOKEN_KEY, token);
    this.useRoom(code, token, result.room, result.playerId);
  }

  private useRoom(code: string, token: string, room: OnlineRoom, playerId: string): void {
    this.room = room; this.playerId = playerId; this.playerToken = token;
    this.guestResetKey = '';
    this.isHost = room.hostId === playerId;
    if (this.isHost && room.status === 'waiting' && room.scheme) {
      state.scheme = sanitizeScheme(room.scheme); state.match.scheme = state.scheme;
      applySchemeToMatch(state.match, state.scheme); saveScheme(state.scheme); saveMatch();
    }
    if (room.status === 'waiting') {
      state.match.levelId = room.levelId; state.match.planetPreset = levelPreset(room.levelId); state.match.playlist = room.playlist ?? false;
    }
    this.startPayload = room.status === 'waiting' ? null : this.payloadFromRoom(room);
    this.error = ''; this.notice = '';
    this.stopRoomListPolling();
    this.render();
    if (room.status !== 'finished') this.startRoomPolling(code);
  }

  private async perform(operation: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true; this.error = ''; this.render();
    try { await operation(); }
    catch (error) {
      if (error instanceof OnlineApiError && error.status === 409 && /room is busy/i.test(error.message)) {
        window.setTimeout(() => { if (!this.closed) void this.perform(operation); }, 2000);
      } else { this.error = this.message(error); this.render(); }
    }
    finally { this.busy = false; if (!this.closed) this.render(); }
  }

  private message(error: unknown): string {
    if (!navigator.onLine || error instanceof OnlineApiError && error.status === 0) return t('offline');
    if (!(error instanceof OnlineApiError)) return t('onlineNetworkError');
    if (error.status === 404) return t('roomNotFound');
    if (error.status === 409 && /two players|ready/i.test(error.message)) return t('startRequirements');
    if (error.status === 409) return /full/i.test(error.message) ? t('roomFull') : /started|progress/i.test(error.message) ? t('roomStarted') : t('onlineError');
    if (error.status === 429) return t('onlineRateLimited');
    if (error.status === 503) return /not configured/i.test(error.message) ? t('onlineNotConfigured') : t('onlineUnavailable');
    return t('onlineError');
  }

  private async fetchPublicRooms(): Promise<void> {
    if (!navigator.onLine) {
      this.error = t('offline');
      this.updateMessage();
      return;
    }
    try {
      this.publicRooms = await onlineRequest<PublicRoom[]>('/api/rooms?status=open');
      if (this.closed) return;
      this.updatePublicRooms();
    } catch (error) {
      if (this.closed) return;
      this.error = this.message(error);
      this.updateMessage();
      if (this.error === t('offline')) this.stopRoomListPolling();
    }
  }

  private startRoomListPolling(): void {
    this.stopRoomListPolling();
    if (!navigator.onLine) {
      this.error = t('offline');
      this.render();
      return;
    }
    void this.fetchPublicRooms();
    this.roomListTimer = window.setInterval(() => { if (!this.room && !this.closed) void this.fetchPublicRooms(); }, 2000);
  }

  private stopRoomListPolling(): void { window.clearInterval(this.roomListTimer); this.roomListTimer = 0; }

  private async retryConnection(): Promise<void> {
    if (!navigator.onLine) {
      this.error = t('offline');
      this.render();
      return;
    }
    this.error = '';
    if (this.room) {
      this.render();
      this.startRoomPolling(this.room.code);
      return;
    }
    await this.resumeOrJoinLink();
  }

  private startRoomPolling(code: string): void {
    window.clearInterval(this.roomTimer);
    const poll = async (): Promise<void> => {
      try {
        const result = await onlineRequest<{ room: OnlineRoom } & Partial<OnlineStartPayload>>(`/api/rooms/${code}/state`, undefined, this.playerToken);
        if (this.closed) return;
        const previousRoom = this.room;
        const previousPlayer = previousRoom?.players.find((item) => item.id === this.playerId);
        this.room = result.room;
        this.isHost = result.room.hostId === this.playerId;
        const currentPlayer = result.room.players.find((item) => item.id === this.playerId);
        if (!this.isHost && previousRoom?.status === 'waiting' && result.room.status === 'waiting'
          && (previousPlayer?.ready || currentPlayer?.ready)
          && this.roomRuleKey(previousRoom) !== this.roomRuleKey(result.room)) {
          void this.unreadyGuestAfterRuleChange(result.room, this.roomRuleKey(result.room));
        }
        if (result.room.status !== 'waiting') this.startPayload = result.roundSeed === undefined ? this.payloadFromRoom(result.room) : result as OnlineStartPayload;
        this.render();
        if (result.room.status === 'finished') window.clearInterval(this.roomTimer);
      } catch (error) {
        if (this.closed) return;
        if (error instanceof OnlineApiError && error.status === 409) return;
        this.error = this.message(error);
        this.updateMessage();
        if (this.error === t('offline')) { window.clearInterval(this.roomTimer); this.roomTimer = 0; }
        if (error instanceof OnlineApiError && error.status === 404) {
          sessionStorage.removeItem(CODE_KEY); sessionStorage.removeItem(TOKEN_KEY);
          this.room = null; this.playerId = ''; this.playerToken = '';
          window.clearInterval(this.roomTimer); this.render(); this.startRoomListPolling();
        }
      }
    };
    void poll();
    this.roomTimer = window.setInterval(() => { if (!this.closed && this.room?.status !== 'finished') void poll(); }, 2000);
  }

  private async toggleReady(): Promise<void> {
    if (!this.room) return;
    const player = this.room.players.find((item) => item.id === this.playerId);
    if (!player) return;
    await this.perform(async () => {
      const result = await onlineRequest<{ room: OnlineRoom }>(`/api/rooms/${this.room!.code}/ready`, { playerToken: this.playerToken, ready: !player.ready });
      if (this.closed) return;
      this.room = result.room; this.render();
    });
  }

  private roomRuleKey(room: OnlineRoom): string {
    return `${schemeFingerprint(sanitizeScheme(room.scheme))}|${room.levelId}|${room.playlist ?? false}`;
  }

  private async unreadyGuestAfterRuleChange(room: OnlineRoom, key: string): Promise<void> {
    if (this.guestResetKey === key) return;
    this.guestResetKey = key;
    this.error = '';
    const notice = t('hostChangedRules');
    this.notice = notice;
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      if (this.notice === notice) { this.notice = ''; this.render(); }
    }, 4000);
    this.render();
    try {
      const result = await onlineRequest<{ room: OnlineRoom }>(`/api/rooms/${room.code}/ready`, { playerToken: this.playerToken, ready: false });
      if (this.closed) return;
      if (this.room && this.roomRuleKey(this.room) === key) { this.room = result.room; this.render(); }
    } catch { /* The one-time reset must not retrigger on every poll. */ }
  }

  private async saveSettings(): Promise<void> {
    if (!this.room || !this.isHost) return;
    const levelId = this.root.querySelector<HTMLSelectElement>('[name="hostLevel"]')?.value ?? this.room.levelId;
    const playlist = this.root.querySelector<HTMLInputElement>('[name="hostPlaylist"]')?.checked ?? this.room.playlist ?? false;
    const schemeId = state.scheme.id;
    const maxPlayers = this.selectedMaxPlayers();
    await this.perform(async () => {
      const result = await onlineRequest<{ room: OnlineRoom }>(`/api/rooms/${this.room!.code}/settings`, {
        playerToken: this.playerToken, levelId, playlist, schemeId, scheme: state.scheme, maxPlayers,
      });
      if (this.closed) return;
      this.room = result.room; this.draftLevelId = null; this.draftPlaylist = null; this.draftMaxPlayers = null; this.render();
    });
  }

  private async startMatch(): Promise<void> {
    if (!this.room || !this.isHost) return;
    const levelId = this.root.querySelector<HTMLSelectElement>('[name="hostLevel"]')?.value ?? this.room.levelId;
    const playlist = this.root.querySelector<HTMLInputElement>('[name="hostPlaylist"]')?.checked ?? this.room.playlist ?? false;
    const scheme = structuredClone(state.scheme);
    const maxPlayers = this.selectedMaxPlayers();
    if (scheme.biome === 'random') scheme.biome = resolveBiomeForLevel(getLevelDef(levelId), scheme.biome, this.room.planetSeed).id;
    await this.perform(async () => {
      await onlineRequest(`/api/rooms/${this.room!.code}/settings`, { playerToken: this.playerToken, levelId, playlist, schemeId: state.scheme.id, scheme, maxPlayers });
      const result = await onlineRequest<OnlineStartPayload & { room: OnlineRoom }>(`/api/rooms/${this.room!.code}/start`, { playerToken: this.playerToken });
      if (this.closed) return;
      this.room = result.room; this.startPayload = result; this.render();
    });
  }

  private payloadFromRoom(room: OnlineRoom): OnlineStartPayload {
    const roster = [...room.players].sort((a, b) => (a.team ?? room.players.indexOf(a)) - (b.team ?? room.players.indexOf(b)));
    return {
      roundSeed: room.roundSeed ?? room.planetSeed, planetSeed: room.planetSeed, levelId: room.levelId, playlist: room.playlist ?? false,
      schemeId: room.schemeId, scheme: room.scheme, roster, order: roster.map((player) => player.id),
    };
  }

  private enterMatch(): void {
    if (!this.room || !this.startPayload || this.transitionPending) return;
    const scheme = sanitizeScheme(this.startPayload.scheme);
    if (scheme.biome === 'random') scheme.biome = resolveBiomeForLevel(getLevelDef(this.startPayload.levelId), scheme.biome, this.startPayload.planetSeed).id;
    const maxPlayers = Math.max(2, Math.min(4, this.room.maxPlayers));
    const roster = this.startPayload.roster.slice(0, maxPlayers);
    const match = {
      ...structuredClone(defaultMatch), mode: scheme.onlineMode,
      killTarget: scheme.killTarget, scheme, planetSeed: this.startPayload.planetSeed,
      levelId: this.startPayload.levelId, playlist: this.startPayload.playlist ?? false, planetPreset: levelPreset(this.startPayload.levelId),
      teams: roster.map((player, index) => {
        const profile = teamFromPayload(player.profile);
        const defaultTeam = teamDefaults[index] ?? teamDefaults[0]!;
        return {
          ...structuredClone(defaultTeam),
          name: profile?.name ?? player.name, species: profile?.species ?? defaultTeam.species,
          color: profile ? trimHex(profile.color) : defaultTeam.color,
        };
      }),
    };
    const colorsClose = (left: number, right: number): boolean =>
      Math.abs(((left >> 16) & 0xff) - ((right >> 16) & 0xff)) +
      Math.abs(((left >> 8) & 0xff) - ((right >> 8) & 0xff)) +
      Math.abs((left & 0xff) - (right & 0xff)) < 90;
    for (let index = 1; index < match.teams.length; index++) {
      const team = match.teams[index]!;
      const earlierTeams = match.teams.slice(0, index);
      if (earlierTeams.some((earlier) => colorsClose(team.color, earlier.color))) {
        const preferred = teamDefaults[index]?.color;
        const replacement = preferred !== undefined && !earlierTeams.some((earlier) => colorsClose(preferred, earlier.color))
          ? preferred
          : teamDefaults.find((candidate) => !earlierTeams.some((earlier) => colorsClose(candidate.color, earlier.color)))?.color;
        if (replacement !== undefined) team.color = replacement;
      }
      const existingNames = new Set(earlierTeams.map((earlier) => earlier.name.toLowerCase()));
      if (existingNames.has(team.name.toLowerCase())) {
        const baseName = roster[index]?.name.trim() || teamDefaults[index]!.name;
        let uniqueName = baseName;
        let suffix = 2;
        while (existingNames.has(uniqueName.toLowerCase())) uniqueName = `${baseName} ${suffix++}`;
        team.name = uniqueName;
      }
    }
    applySchemeToMatch(match, scheme);
    this.fadeOut(() => this.scene.start('MatchLoading', {
      online: true, roomCode: this.room!.code, playerToken: this.playerToken, startPayload: this.startPayload!,
      playerId: this.playerId,
      match, scheme,
    }));
  }

  private async copyLink(): Promise<void> {
    if (!this.room) return;
    const url = new URL(window.location.href); url.search = ''; url.searchParams.set('room', this.room.code);
    try { await navigator.clipboard.writeText(url.toString()); this.notice = t('copied'); }
    catch { this.notice = t('copyUnavailable'); }
    this.render();
  }

  private async leaveAndReturn(): Promise<void> {
    if (this.transitionPending) return;
    if (this.room && this.playerToken) void onlineRequest(`/api/rooms/${this.room.code}/leave`, { playerToken: this.playerToken }).catch(() => undefined);
    sessionStorage.removeItem(CODE_KEY); sessionStorage.removeItem(TOKEN_KEY);
    const url = new URL(window.location.href); url.searchParams.delete('room'); window.history.replaceState({}, '', url.toString());
    this.fadeOut(() => this.scene.start('MainMenu'));
  }

  private fadeOut(action: () => void): void {
    if (this.transitionPending) return;
    this.transitionPending = true;
    this.tweens.add({ targets: this.dom, alpha: 0, duration: 160, ease: 'Sine.In', onComplete: action });
  }

  private updateMessage(): void {
    const message = this.root?.querySelector<HTMLElement>('[data-message]');
    const text = this.error || this.notice;
    if (message) message.textContent = text;
    const box = this.root?.querySelector<HTMLElement>('[data-error-box]');
    if (box) {
      box.style.display = text ? 'block' : 'none';
      box.className = this.error ? 'online-error' : 'online-notice';
    }
    const retry = this.root?.querySelector<HTMLButtonElement>('[data-offline-retry]');
    if (retry) retry.hidden = this.error !== t('offline');
  }

  private updatePublicRooms(): void {
    const list = this.root?.querySelector<HTMLElement>('#public-list');
    if (!list) return;
    list.innerHTML = this.publicRooms.length ? this.publicRooms.map((room) => `
      <button class="room-card" data-action="join:${escapeHtml(room.code)}">
        <strong>${escapeHtml(room.name)}</strong><span>${escapeHtml(room.hostName)}</span><span class="room-player-count">${room.playerCount}/${room.maxPlayers}</span>
        <span>${escapeHtml(levelName(room.levelId))} · ${escapeHtml(schemeTitle(room.schemeId))}</span>
      </button>`).join('') : `<p>${escapeHtml(t('noRooms'))}</p>`;
  }

  private render(): void {
    if (!this.root) return;
    const activeElement = document.activeElement;
    const activeControl = activeElement instanceof HTMLInputElement || activeElement instanceof HTMLSelectElement ? activeElement : null;
    const sameNameIndex = activeControl
      ? Array.from(this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[name]')).filter((control) => control.name === activeControl.name).indexOf(activeControl)
      : -1;
    const selection = activeControl instanceof HTMLInputElement ? [activeControl.selectionStart, activeControl.selectionEnd] as const : null;
    const rootScroll = this.root.scrollTop;
    const panel = this.root.querySelector<HTMLElement>('.online-panel');
    const panelScroll = panel?.scrollTop ?? 0;
    const profileExpanded = this.root.querySelector<HTMLDetailsElement>('details.profile-settings')?.open ?? false;
    const schemeExpanded = this.root.querySelector<HTMLDetailsElement>('details.scheme-settings')?.open ?? false;
    const style = `<style>
      #online-lobby .scheme-style-cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:12px 0}#online-lobby .scheme-style-card{display:flex;flex-direction:column;align-items:flex-start;gap:7px;min-height:148px;text-align:left;border:2px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#eef3e6;padding:10px;cursor:pointer}#online-lobby .scheme-style-card.selected{border-color:#ffcf6b;background:#294a31}#online-lobby .scheme-style-card strong{font-family:${FONT_TITLE};color:#ffcf6b;font-size:19px}#online-lobby .scheme-style-card>span{font-size:15px}#online-lobby .scheme-style-card:hover{border-color:#8fd16a;background:#527c45}
      #online-lobby .online-mode-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0}#online-lobby .online-mode-card{display:flex;flex-direction:column;gap:6px;min-height:90px;text-align:left;border:2px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#eef3e6;padding:12px;cursor:pointer}#online-lobby .online-mode-card.selected{border-color:#ffcf6b;background:#294a31}#online-lobby .online-mode-card strong{font-family:${FONT_TITLE};font-size:21px;color:#ffcf6b}#online-lobby .online-mode-card span{font-size:16px}#online-lobby .online-mode-card:hover{border-color:#8fd16a;background:#527c45}#online-lobby .online-kill-target{display:flex;align-items:center;justify-content:center;gap:12px;margin:8px}#online-lobby .online-kill-target button{min-width:100px;border:2px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#ffcf6b;font-size:20px;padding:8px;cursor:pointer}
      #online-lobby .scheme-current{display:flex;align-items:center;justify-content:center;gap:12px;margin:8px 0;color:#ffcf6b}#online-lobby .scheme-current strong{font-family:${FONT_TITLE};font-size:24px}#online-lobby .scheme-current code{font:18px ${FONT_UI};color:#a9b6a0;background:#162435;border:1px solid #5a3d2b;padding:4px 8px}
      #online-lobby .scheme-summary{display:flex;flex-wrap:wrap;gap:6px;margin:5px 0}#online-lobby .scheme-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 7px;border:1px solid #52667c;border-radius:4px;background:#162435;font-size:15px}#online-lobby .scheme-chip img{image-rendering:pixelated}
      #online-lobby .biome-choice-panel{margin:12px 0;text-align:left}#online-lobby .biome-choice-panel h3{margin:8px 0;color:#72e0cb;font-family:${FONT_TITLE}}#online-lobby .biome-picker{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:6px}#online-lobby .biome-choice{box-sizing:border-box;display:flex;align-items:center;gap:7px;min-width:0;min-height:44px;padding:5px;border:2px solid #52667c;border-radius:4px;background:#162435;color:#eef3e6;font-size:14px;text-align:left;cursor:pointer}#online-lobby .biome-choice.selected{border-color:#ffcf6b;background:#294a31}#online-lobby .biome-choice:disabled{opacity:.55;cursor:default}#online-lobby .biome-choice>span:last-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#online-lobby .biome-thumb{flex:0 0 25px;height:29px;border:1px solid #9cae8c;image-rendering:pixelated}
      #online-lobby .scheme-weapons{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px;margin:8px 0}#online-lobby .scheme-weapon-icon{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border:1px solid #5a3d2b;border-radius:4px;background:#162435;font-size:19px}#online-lobby .scheme-weapon-icon img{width:32px;height:32px;image-rendering:pixelated}#online-lobby .scheme-weapon-icon b{color:#ffcf6b}#online-lobby .guest-scheme h3{font-family:${FONT_TITLE};color:#72e0cb}
      @keyframes lobby-enter{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}
      @keyframes lobby-fade{from{opacity:0}to{opacity:1}}
      #online-lobby,#online-lobby *{font-family:${FONT_UI}}
      #online-lobby{width:1920px;height:1080px;box-sizing:border-box;overflow:hidden;background:rgba(11,18,32,.94);color:#eef3e6;font:26px ${FONT_UI};display:flex;align-items:center;justify-content:center}
      #online-lobby .online-panel{box-sizing:border-box;width:min(1580px,96%);max-height:1000px;overflow:auto;margin:auto;background:#0b1220;border:3px solid #5a3d2b;border-radius:8px;padding:36px 48px;text-align:center}
      #online-lobby .online-panel-enter{animation:${state.settings.reducedMotion ? 'lobby-fade 220ms ease-out both' : 'lobby-enter 220ms ease-out both'}}
      #online-lobby .online-panel h1,#online-lobby .online-panel h2{font-family:${FONT_TITLE};color:#72e0cb}#online-lobby .online-panel h1{font-size:52px;margin:0 0 18px}#online-lobby .online-panel h2{font-size:34px;margin:12px 0}
      #online-lobby .online-grid{display:grid;grid-template-columns:1fr 1fr;gap:24px;text-align:left}#online-lobby .online-box{border:2px solid #5a3d2b;border-radius:6px;padding:24px;background:#162435}
      #online-lobby .online-box label{display:block;font-size:21px;margin:8px 0 4px}#online-lobby .online-box input,#online-lobby .online-box select{box-sizing:border-box;width:100%;height:64px;border-radius:4px;border:2px solid #5a3d2b;background:#0b1220;color:#eef3e6;font-size:24px;padding:10px 14px}#online-lobby .online-box input[type=checkbox]{width:30px;height:30px;vertical-align:middle;accent-color:#8fd16a}
      #online-lobby .profile-editor>label{display:block}#online-lobby .profile-teams{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:12px}#online-lobby .profile-team{display:grid;grid-template-columns:1fr 1fr;gap:8px;border:2px solid #5a3d2b;border-radius:4px;padding:12px}#online-lobby .profile-team legend{color:#72e0cb}#online-lobby .profile-team label{font-size:17px}#online-lobby .profile-team input,#online-lobby .profile-team select{height:52px!important;font-size:18px!important;padding:7px!important}#online-lobby .profile-insects{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:8px}#online-lobby .profile-insects strong{grid-column:1/-1}#online-lobby .profile-insects .online-btn{font-size:18px;min-height:56px}#online-lobby .profile-settings{margin-top:18px}#online-lobby .profile-settings summary{font-size:23px;cursor:pointer;padding:12px}
      #online-lobby .profile-accessories{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}#online-lobby .profile-accessories strong{grid-column:1/-1}#online-lobby .profile-preview{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;align-items:end;padding:8px 10px 0;border-bottom:5px solid #536a3c;background:linear-gradient(transparent 62%,#435b37 63%,#35492e 100%)}#online-lobby .profile-preview-bug{display:flex;flex-direction:column;align-items:center;min-width:0;animation:lobby-bob 1.8s ease-in-out infinite}#online-lobby .profile-preview-bug:nth-child(2n){animation-delay:-.9s}#online-lobby .profile-preview-bug img{width:62px;height:76px;object-fit:contain;image-rendering:pixelated}#online-lobby .profile-preview-bug small{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px}@keyframes lobby-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
      ${state.settings.reducedMotion ? '#online-lobby .profile-preview-bug{animation:none}' : ''}
      #online-lobby .player-team{display:flex;align-items:center;gap:12px;min-width:0}#online-lobby .player-team img{width:56px;height:56px;object-fit:contain;image-rendering:pixelated}#online-lobby .player-team strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#online-lobby .player-insects{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}#online-lobby .player-insects div{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:17px}#online-lobby .player-row .team-emblem{font-size:28px;margin:0}#online-lobby .player-insects span{margin:0}
      #online-lobby .scheme-settings{margin:18px 0;text-align:left}#online-lobby .scheme-settings summary{font-size:23px;cursor:pointer;padding:14px;color:#72e0cb}#online-lobby .scheme-editor section{margin:12px 0;padding:12px;border:1px solid #34485c;border-radius:4px}#online-lobby .scheme-editor h3{margin:8px 0;color:#72e0cb}#online-lobby .scheme-presets{display:flex;gap:10px;flex-wrap:wrap}#online-lobby .scheme-presets button,#online-lobby .scheme-row button{min-height:56px;border:2px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#eef3e6;font-size:18px;padding:8px 12px;cursor:pointer}#online-lobby .scheme-presets button{flex:1}#online-lobby .scheme-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px;border-bottom:1px solid #34485c}#online-lobby .scheme-row button{min-width:170px}#online-lobby .scheme-weapon{margin:8px 0;padding:8px 12px;border:1px solid #34485c;border-radius:4px}#online-lobby .scheme-weapon strong{color:#ffcf6b}
      #online-lobby .online-buttons{display:flex;flex-wrap:wrap;justify-content:center;gap:16px;margin:22px 0}#online-lobby .online-btn,#online-lobby .room-card{border:3px solid #5a3d2b;border-radius:4px;background:#3f6b3a;color:#eef3e6;font-size:25px;padding:16px 24px;min-height:68px;cursor:pointer}#online-lobby .online-btn:hover,#online-lobby .room-card:hover,#online-lobby .scheme-presets button:hover,#online-lobby .scheme-row button:hover{border-color:#8fd16a;background:#527c45}#online-lobby button:focus-visible,#online-lobby input:focus-visible,#online-lobby select:focus-visible{outline:3px solid #ffcf6b;outline-offset:2px}#online-lobby .online-btn:disabled{opacity:.55}
      #online-lobby .room-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;max-height:310px;overflow:auto}#online-lobby .room-card{text-align:left;display:flex;flex-direction:column;gap:6px;min-height:92px;font-size:20px}#online-lobby .room-card strong{font-size:24px}
      #online-lobby .online-error{color:#ffb7a8;background:#41282b;border-radius:10px;padding:14px;margin:12px 0}#online-lobby .online-notice{color:#a7f2ce;margin:10px}#online-lobby .room-code{font-size:86px;letter-spacing:16px;color:#72e0cb;font-weight:bold;margin:8px}#online-lobby .player-row{padding:10px;border-bottom:1px solid #52667c}#online-lobby .player-row span{margin-left:10px;color:#9be6d6}#online-lobby .small-note{font-size:20px;color:#bcc8d8}#online-lobby .online-panel footer{display:flex;justify-content:space-between;margin-top:16px}
      @media(max-width:900px){#online-lobby .online-grid,#online-lobby .scheme-style-cards,#online-lobby .scheme-weapons,#online-lobby .room-list,#online-lobby .profile-teams,#online-lobby .profile-team,#online-lobby .profile-insects{grid-template-columns:1fr}#online-lobby .biome-picker{grid-template-columns:repeat(3,minmax(0,1fr))}#online-lobby .online-panel{padding:20px 24px}#online-lobby .room-code{font-size:54px;letter-spacing:8px}#online-lobby .online-panel h1{font-size:38px}#online-lobby .online-box input,#online-lobby .online-box select,#online-lobby .profile-team input,#online-lobby .profile-team select{height:100px!important;font-size:80px!important}#online-lobby .online-btn,#online-lobby .room-card,#online-lobby .scheme-presets button,#online-lobby .scheme-row button{min-height:120px;font-size:44px}}
      @media(max-width:900px){#online-lobby .online-mode-cards{grid-template-columns:1fr}#online-lobby .online-mode-card{min-height:120px;padding:18px}#online-lobby .online-mode-card strong{font-size:40px}#online-lobby .online-mode-card span{font-size:30px;line-height:1.35;white-space:normal;overflow-wrap:anywhere}#online-lobby .scheme-current{flex-wrap:wrap;justify-content:center}#online-lobby .scheme-current strong{font-size:34px}#online-lobby .scheme-current code{max-width:100%;font-size:24px;letter-spacing:4px;overflow-wrap:anywhere}#online-lobby .scheme-chip{font-size:24px}#online-lobby .scheme-weapon-icon{font-size:28px}#online-lobby .scheme-row{flex-wrap:wrap}#online-lobby .scheme-row button{min-width:0;flex:1}#online-lobby .room-code{letter-spacing:6px;overflow-wrap:anywhere;word-break:break-all}#online-lobby .room-player-count{font-size:36px}#online-lobby .room-card .room-player-count{font-size:36px}#online-lobby .room-card strong{font-size:32px}#online-lobby .room-card span{font-size:26px;overflow-wrap:anywhere}#online-lobby .player-row{overflow-wrap:anywhere}#online-lobby .player-team strong{white-space:normal;overflow-wrap:anywhere}}
      @media(max-height:700px){#online-lobby .online-panel{max-height:94%;padding-top:16px;padding-bottom:16px}#online-lobby .online-box{padding:14px}#online-lobby .online-buttons{margin:12px 0}}
    </style>`;
    const message = this.error || this.notice;
    let content: string;
    if (this.room?.status === 'in_match') content = this.matchReadyHtml();
    else if (this.room?.status === 'finished') content = `<section class="online-box"><h2>${escapeHtml(t('matchEnded'))}</h2><div class="online-buttons"><button class="online-btn" data-action="back">${escapeHtml(t('menu'))}</button></div></section>`;
    else if (this.room) content = this.roomHtml();
    else content = this.browseHtml();
    const enterClass = this.initialRender ? ' online-panel-enter' : '';
    this.root.innerHTML = `${style}<main class="online-panel${enterClass}"><h1>${escapeHtml(t('onlineTitle'))}</h1><p class="small-note">${escapeHtml(t('onlineKeyboardOnly'))}</p><div class="${this.error ? 'online-error' : 'online-notice'}" data-error-box${message ? '' : ' style="display:none"'}><span data-message>${escapeHtml(message)}</span><button class="online-btn" data-action="retry" data-offline-retry hidden>${escapeHtml(t('retry'))}</button></div>${content}<footer><button class="online-btn" data-action="back">${escapeHtml(t('back'))}</button></footer></main>`;
    this.updateMessage();
    this.initialRender = false;
    this.root.scrollTop = rootScroll;
    const nextPanel = this.root.querySelector<HTMLElement>('.online-panel');
    if (nextPanel) nextPanel.scrollTop = panelScroll;
    const profileDetails = this.root.querySelector<HTMLDetailsElement>('details.profile-settings');
    if (profileDetails) profileDetails.open = profileExpanded;
    const schemeDetails = this.root.querySelector<HTMLDetailsElement>('details.scheme-settings');
    if (schemeDetails) schemeDetails.open = schemeExpanded;
    if (activeControl && sameNameIndex >= 0) {
      const controls = Array.from(this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[name]')).filter((control) => control.name === activeControl.name);
      const restored = controls[sameNameIndex];
      restored?.focus({ preventScroll: true });
      if (restored instanceof HTMLInputElement && selection && selection[0] !== null && selection[1] !== null) {
        try { restored.setSelectionRange(selection[0], selection[1]); } catch { /* Non-text inputs do not expose a selection range. */ }
      }
    }
    this.updatePublicRooms();
  }

  private browseHtml(): string {
    return `<section class="online-grid">
      <div class="online-box"><h2>${escapeHtml(t('createRoom'))}</h2>
        <label>${escapeHtml(t('playerName'))}</label><input name="playerName" maxlength="16" value="${escapeHtml(this.name)}" autocomplete="nickname">
        <label>${escapeHtml(t('roomName'))}</label><input name="roomName" maxlength="24" value="${escapeHtml(this.roomName)}">
        <label>${escapeHtml(t('visibility'))}</label><select name="visibility"><option value="public" ${this.visibility === 'public' ? 'selected' : ''}>${escapeHtml(t('publicRoom'))}</option><option value="private" ${this.visibility === 'private' ? 'selected' : ''}>${escapeHtml(t('privateRoom'))}</option></select>
        <button class="online-btn" data-action="create" ${this.busy ? 'disabled' : ''}>${escapeHtml(t('createRoom'))}</button>
      </div>
      <div class="online-box"><h2>${escapeHtml(t('joinRoom'))}</h2>
        <label>${escapeHtml(t('playerName'))}</label><input name="playerName" maxlength="16" value="${escapeHtml(this.name)}" autocomplete="nickname">
        <label>${escapeHtml(t('roomCode'))}</label><input name="roomCode" maxlength="6" value="${escapeHtml(this.joinCode)}" autocapitalize="characters">
        <button class="online-btn" data-action="join" ${this.busy ? 'disabled' : ''}>${escapeHtml(t('joinRoom'))}</button>
        <button class="online-btn" data-action="quick" ${this.busy ? 'disabled' : ''}>${escapeHtml(t('quickJoin'))}</button>
      </div>
      <div class="online-box" style="grid-column:1 / -1"><h2>${escapeHtml(t('publicRooms'))}</h2><div id="public-list" class="room-list"></div></div>
      <details class="online-box profile-settings" style="grid-column:1 / -1"><summary>${escapeHtml(t('profile'))}</summary>${profileEditorHtml(profileState, this.previewImage)}</details>
    </section>`;
  }

  private roomHtml(): string {
    const room = this.room!;
    const player = room.players.find((item) => item.id === this.playerId);
    const maxPlayerChoices = this.maxPlayerChoices();
    const selectedMaxPlayers = this.selectedMaxPlayers();
    const iconSources = schemeIconSources(this);
    const rows = room.players.map((item) => {
      const team = teamFromPayload(item.profile);
      return `<div class="player-row">${escapeHtml(item.name)}${item.isHost ? ` <span>${escapeHtml(t('host'))}</span>` : ''}<span>${escapeHtml(item.ready ? t('readyState') : t('notReady'))}</span>${team ? this.teamHtml(team) : ''}</div>`;
    }).join('');
    const settings = this.isHost ? `<div class="room-settings"><h2>${escapeHtml(t('hostSettings'))}</h2>
      <div class="online-mode-cards">
        <button type="button" class="online-mode-card${state.scheme.onlineMode === 'classic' ? ' selected' : ''}" data-online-mode="classic" aria-pressed="${state.scheme.onlineMode === 'classic'}"><strong>${escapeHtml(t('modeClassic'))}</strong><span>${escapeHtml(t('modeClassicDesc'))}</span></button>
        <button type="button" class="online-mode-card${state.scheme.onlineMode === 'deathmatch' ? ' selected' : ''}" data-online-mode="deathmatch" aria-pressed="${state.scheme.onlineMode === 'deathmatch'}"><strong>${escapeHtml(t('modeDeathmatch'))}</strong><span>${escapeHtml(t('modeDeathmatchDesc'))}</span></button>
        <button type="button" class="online-mode-card${state.scheme.onlineMode === 'ffa' ? ' selected' : ''}" data-online-mode="ffa" aria-pressed="${state.scheme.onlineMode === 'ffa'}"><strong>${escapeHtml(t('modeFfa'))}</strong><span>${escapeHtml(t('modeFfaDesc'))}</span></button>
      </div>
      ${state.scheme.onlineMode === 'deathmatch' ? `<div class="online-kill-target"><span>${escapeHtml(t('killTarget'))}</span><button type="button" data-online-kill-target>${state.scheme.killTarget}</button></div>` : ''}
      <div class="scheme-current"><strong>${escapeHtml(schemeTitle(state.scheme.id))}${state.scheme.onlineMode === 'deathmatch' ? ` · ${escapeHtml(t('modeDeathmatch'))}` : state.scheme.onlineMode === 'ffa' ? ` · ${escapeHtml(t('modeFfa'))}` : ''}</strong><code>${escapeHtml(schemeFingerprint(state.scheme))}</code></div>
      ${schemeSummaryHtml(state.scheme, iconSources)}
      ${schemeBiomePickerHtml(state.scheme, biomeForLevel(getLevelDef(this.draftLevelId ?? room.levelId)).id)}
      ${schemePresetCardsHtml(state.scheme, iconSources)}
      <details class="scheme-settings"><summary>${escapeHtml(t('schemeEditor'))}</summary>${schemeEditorHtml(state.scheme)}</details>
      <label>${escapeHtml(t('level'))}</label><select name="hostLevel">${levelDefs.map((level) => `<option value="${level.id}" ${(this.draftLevelId ?? room.levelId) === level.id ? 'selected' : ''}>${escapeHtml(t(level.nameKey as TextKey))}</option>`).join('')}</select>
      <label><input type="checkbox" name="hostPlaylist" ${(this.draftPlaylist ?? room.playlist) ? 'checked' : ''}> ${escapeHtml(t('playlist'))}</label>
      <label>${escapeHtml(t('maxPlayers'))}</label><select name="hostMaxPlayers">${maxPlayerChoices.map((value) => `<option value="${value}" ${selectedMaxPlayers === value ? 'selected' : ''} ${value < room.players.length ? 'disabled' : ''}>${value}</option>`).join('')}</select>
      <p class="room-player-count">${escapeHtml(t('playerCount'))}: ${room.players.length}/${selectedMaxPlayers}</p><button class="online-btn" data-action="save-settings" ${this.busy ? 'disabled' : ''}>${escapeHtml(t('saveSettings'))}</button></div>`
      : (() => {
        const scheme = sanitizeScheme(room.scheme);
        const weaponList = weaponIconIds.map((id) => {
          const weapon = scheme.weapons[id];
          const ammo = !weapon.enabled ? '—' : scheme.startingAmmo === 'infinite' || (scheme.startingAmmo === 'one-each' && id === 'skip')
            ? '∞' : scheme.startingAmmo === 'one-each' ? '1' : weapon.ammo === 'infinite' ? '∞' : String(weapon.ammo);
          return `<span class="scheme-weapon-icon" title="${escapeHtml(t(weaponNames[id]))}"><img src="${escapeHtml(textureDataUrl(this, `wicon-${id}`))}" alt="${escapeHtml(t(weaponNames[id]))}"><b>${ammo}</b></span>`;
        }).join('');
        return `<div class="guest-scheme"><div class="scheme-current"><strong>${escapeHtml(schemeTitle(scheme.id))}${scheme.onlineMode === 'deathmatch' ? ` · ${escapeHtml(t('modeDeathmatch'))}` : scheme.onlineMode === 'ffa' ? ` · ${escapeHtml(t('modeFfa'))}` : ''}</strong><code>${escapeHtml(schemeFingerprint(scheme))}</code></div>
          ${schemeSummaryHtml(scheme, iconSources)}<h3>${escapeHtml(t('schemeGroupArsenal'))}</h3><div class="scheme-weapons">${weaponList}</div>
          <details class="scheme-settings"><summary>${escapeHtml(t('viewRules'))}</summary>${schemeEditorHtml(scheme, true)}</details>
          <p>${escapeHtml(t('level'))}: ${escapeHtml(levelName(room.levelId))}</p><p>${escapeHtml(t('playlist'))}: ${escapeHtml(t(room.playlist ? 'on' : 'off'))} · ${escapeHtml(t('maxPlayers'))}: ${room.maxPlayers}</p>
        </div>`;
      })();
    const canStart = room.players.length === selectedMaxPlayers && room.players.every((item) => item.ready);
    return `<section class="online-box"><h2>${escapeHtml(t('waitingRoom'))}</h2><div class="room-code">${escapeHtml(room.code)}</div>
      <p class="room-player-count">${escapeHtml(t('visibility'))}: ${escapeHtml(room.visibility === 'public' ? t('publicRoom') : t('privateRoom'))} · ${escapeHtml(t('playerCount'))}: ${room.players.length}/${room.maxPlayers}</p>
      <div>${settings}</div><p>${escapeHtml(t('waitingForPlayers'))}</p><div>${rows}</div>
      <div class="online-buttons"><button class="online-btn" data-action="copy">${escapeHtml(t('copyLink'))}</button>
      <button class="online-btn" data-action="ready" ${this.busy || !player ? 'disabled' : ''}>${escapeHtml(player?.ready ? t('notReady') : t('readyState'))}</button>
      ${this.isHost ? `<button class="online-btn" data-action="start" ${this.busy || !canStart ? 'disabled' : ''}>${escapeHtml(t('start'))}</button>` : ''}</div>
    </section>`;
  }

  private matchReadyHtml(): string {
    const room = this.room!;
    const payload = this.startPayload ?? this.payloadFromRoom(room);
    const scheme = sanitizeScheme(payload.scheme);
    if (scheme.biome === 'random') scheme.biome = resolveBiomeForLevel(getLevelDef(payload.levelId), scheme.biome, payload.planetSeed).id;
    const iconSources = schemeIconSources(this);
    const teams = payload.roster.map((player, index) => {
      const team = teamFromPayload(player.profile);
      return `<div class="player-row">${escapeHtml(t('team'))} ${index + 1}: ${escapeHtml(player.name)}${team ? this.teamHtml(team) : ''}</div>`;
    }).join('');
    return `<section class="online-box"><h2>${escapeHtml(t('matchReady'))}</h2><div class="room-code">${escapeHtml(room.code)}</div>
      <p>${escapeHtml(t('seed'))}: ${payload.roundSeed} · ${escapeHtml(t('level'))}: ${escapeHtml(levelName(payload.levelId))} · ${escapeHtml(t('scheme'))}: ${escapeHtml(schemeTitle(payload.schemeId))}</p>
      ${schemeSummaryHtml(scheme, iconSources)}
      <div>${teams}</div><div class="online-buttons"><button class="online-btn" data-action="enter">${escapeHtml(t('enterGame'))}</button></div>
    </section>`;
  }

  private teamHtml(team: TeamProfile): string {
    const emblem = { leaf: '🍃', flower: '✿', star: '★', moon: '☾', sun: '☀', acorn: '🌰', cocoon: '🥚', firefly: '✨' }[team.emblem.icon];
    const color = `#${trimHex(team.emblem.color).toString(16).padStart(6, '0')}`;
    const portrait = textureDataUrl(this, getSpeciesDef(team.species).portraitKey);
    const faction = team.faction ? `<img src="${escapeHtml(textureDataUrl(this, factionEmblemTexture(this, team.faction)))}" alt=""><span>${escapeHtml(factionName(team.faction))}</span>` : '';
    const insects = Array.from({ length: 4 }, (_, slot) => {
      const name = team.insectNames[slot] || `${team.name} ${slot + 1}`;
      const accessory = team.insectAccessories?.[slot] ?? team.accessory;
      return `<div title="${escapeHtml(name)}"><span title="${escapeHtml(accessoryLabel(accessory))}">${accessoryIcon(accessory)}</span> ${escapeHtml(name)}</div>`;
    }).join('');
    return `<div class="player-team"><span class="team-emblem" style="color:${color}">${emblem}</span><img src="${escapeHtml(portrait)}" alt=""><strong title="${escapeHtml(team.name)}">${escapeHtml(team.name)}</strong>${faction}</div><div class="player-insects">${insects}</div>`;
  }
}