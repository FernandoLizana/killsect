import { getSpeciesDef, SPECIES_IDS } from '../game/species';
import { t, type TextKey } from '../i18n';
import { hasProgressUnlock } from '../progress/progress';
import { FACTION_IDS, factionName, factions, sanitizeFactionId } from './factions';
import {
  ACCESSORY_IDS, EMBLEM_ICONS, SHOT_TRAIL_TINTS, TEAM_TRIMS, TOMBSTONE_IDS, TRIM_COLORS, VOICE_IDS, randomizeInsectNames,
  type AccessoryId, type PlayerProfile, type ShotTrailTint, type TeamProfile, sanitizeProfile,
} from './playerProfile';

export const accessoryLabelKeys: Record<AccessoryId, TextKey> = {
  'acorn-helmet': 'accessoryAcornHelmet', 'leaf-beret': 'accessoryLeafBeret', dewdrop: 'accessoryDewdrop',
  'pom-pom-antennae': 'accessoryPomPom', bandana: 'accessoryBandana', 'petal-crown': 'accessoryPetalCrown',
  'pilot-goggles': 'accessoryPilotGoggles', 'petal-hood': 'accessoryPetalHood', 'mushroom-hat': 'accessoryMushroomHat',
  monocle: 'accessoryMonocle', headphones: 'accessoryHeadphones', 'champion-band': 'accessoryChampionBand',
  'moss-cape': 'accessoryMossCape', 'berry-cap': 'accessoryBerryCap', 'crystal-crown': 'accessoryCrystalCrown', 'star-mantle': 'accessoryStarMantle',
};
const victoryLineKeys: readonly TextKey[] = ['victoryLineGrove', 'victoryLineCrown', 'victoryLineTeam', 'victoryLineBloom', 'victoryLineBugs', 'victoryLinePodium'];
const tombstoneKeys: Record<typeof TOMBSTONE_IDS[number], TextKey> = {
  cocoon: 'tombstoneCocoon', pebble: 'tombstonePebble', 'dry-leaf': 'tombstoneDryLeaf', acorn: 'tombstoneAcorn', 'wilted-flower': 'tombstoneFlower', gold: 'tombstoneGold',
};
const voiceKeys: Record<typeof VOICE_IDS[number], TextKey> = { chirp: 'voiceChirp', buzz: 'voiceBuzz', croak: 'voiceCroak', bell: 'voiceBell' };
const emblemKeys: Record<typeof EMBLEM_ICONS[number], TextKey> = { leaf: 'emblemLeaf', flower: 'emblemFlower', star: 'emblemStar', moon: 'emblemMoon', sun: 'emblemSun', acorn: 'emblemAcorn', cocoon: 'emblemCocoon', firefly: 'emblemFirefly' };

function availableAccessories(): AccessoryId[] {
  const unlocks: Partial<Record<AccessoryId, string>> = {
    'moss-cape': 'accessory-moss-cape', 'berry-cap': 'accessory-berry-cap', 'crystal-crown': 'accessory-crystal-crown', 'star-mantle': 'accessory-star-mantle',
  };
  return ACCESSORY_IDS.filter((accessory) => !unlocks[accessory] || hasProgressUnlock(unlocks[accessory]!));
}
function availableTombstones(): typeof TOMBSTONE_IDS[number][] { return TOMBSTONE_IDS.filter((id) => id !== 'gold' || hasProgressUnlock('tombstone-gold')); }
function availableEmblems(): typeof EMBLEM_ICONS[number][] {
  return EMBLEM_ICONS.filter((id) => id === 'cocoon' ? hasProgressUnlock('emblem-cocoon') : id === 'firefly' ? hasProgressUnlock('emblem-firefly') : true);
}

export function accessoryLabel(accessory: AccessoryId): string { return t(accessoryLabelKeys[accessory]); }

export function accessoryIcon(accessory: AccessoryId): string {
  return ({ 'acorn-helmet': '🌰', 'leaf-beret': '🍃', dewdrop: '💧', 'pom-pom-antennae': '✿', bandana: '🎗',
    'petal-crown': '🌸', 'pilot-goggles': '🥽', 'petal-hood': '🌺', 'mushroom-hat': '🍄', monocle: '◉', headphones: '🎧', 'champion-band': '🏅',
    'moss-cape': '🧣', 'berry-cap': '🍓', 'crystal-crown': '💎', 'star-mantle': '🌟' } as const)[accessory];
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}
function options<T extends string>(values: readonly T[], selected: T, label: (value: T) => string): string {
  return values.map((value) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${escapeHtml(label(value))}</option>`).join('');
}
export function profilePreviewHtml(team: TeamProfile, index: number, imageSource: (team: TeamProfile, slot: number) => string): string {
  const insects = Array.from({ length: 4 }, (_, slot) => {
    const name = team.insectNames[slot] || `${team.name} ${slot + 1}`;
    return `<div class="profile-preview-bug"><img src="${escapeHtml(imageSource(team, slot))}" alt="${escapeHtml(name)}"><small title="${escapeHtml(name)}">${escapeHtml(name)}</small></div>`;
  }).join('');
  return `<div class="profile-preview" data-profile-preview="${index}">${insects}</div>`;
}

function colorsClose(left: number, right: number): boolean {
  return Math.abs(((left >> 16) & 0xff) - ((right >> 16) & 0xff)) +
    Math.abs(((left >> 8) & 0xff) - ((right >> 8) & 0xff)) + Math.abs((left & 0xff) - (right & 0xff)) < 90;
}

function teamEditor(team: TeamProfile, otherTeam: TeamProfile, index: number, imageSource: (team: TeamProfile, slot: number) => string, avoidColorClashes: boolean): string {
  const speciesLabel = (species: typeof SPECIES_IDS[number]): string => t(species === 'fly' ? 'speciesFly' : species);
  const accessories = availableAccessories();
  const accessoryOptions = (slot: number): string => options(accessories, team.insectAccessories?.[slot] ?? team.accessory, (value) => t(accessoryLabelKeys[value]));
  const colors = TEAM_TRIMS.filter((color) => !avoidColorClashes || color === team.color || !colorsClose(TRIM_COLORS[color], TRIM_COLORS[otherTeam.color]));
  const victoryPreset = victoryLineKeys.some((key) => t(key) === team.victoryLine) ? team.victoryLine : '';
  return `<fieldset class="profile-team"><legend>${escapeHtml(t('team'))} ${index + 1}</legend>
    <label>${escapeHtml(t('teamName'))}<input name="profile.team.${index}.name" value="${escapeHtml(team.name)}" maxlength="16" minlength="3"></label>
    <label>${escapeHtml(t('profileSpecies'))}<select name="profile.team.${index}.species">${options(SPECIES_IDS, team.species, speciesLabel)}</select><small data-profile-species-trait="${index}">${escapeHtml(t(getSpeciesDef(team.species).passive.traitTextKey))}</small></label>
    <label>${escapeHtml(t('factionLabel'))}<select name="profile.team.${index}.faction"><option value="">${escapeHtml(t('factionNone'))}</option>${FACTION_IDS.map((id) => `<option value="${id}" ${team.faction === id ? 'selected' : ''}>${escapeHtml(factionName(id))} · ${escapeHtml(speciesLabel(factions[id].species))}</option>`).join('')}</select></label>
    <label>${escapeHtml(t('profileColor'))}<select name="profile.team.${index}.color">${options(colors, team.color, (value) => t(`trim${value[0].toUpperCase()}${value.slice(1)}` as TextKey))}</select></label>
    <label>${escapeHtml(t('profileAccessory'))}<select name="profile.team.${index}.accessory">${options(accessories, team.accessory, (value) => t(accessoryLabelKeys[value]))}</select></label>
    <label>${escapeHtml(t('profileTombstone'))}<select name="profile.team.${index}.tombstone">${options(availableTombstones(), team.tombstone, (value) => t(tombstoneKeys[value]))}</select></label>
    <label>${escapeHtml(t('profileEmblem'))}<select name="profile.team.${index}.emblem.icon">${options(availableEmblems(), team.emblem.icon, (value) => t(emblemKeys[value]))}</select></label>
    <label>${escapeHtml(t('profileEmblemColor'))}<select name="profile.team.${index}.emblem.color">${options(TEAM_TRIMS, team.emblem.color, (value) => t(`trim${value[0].toUpperCase()}${value.slice(1)}` as TextKey))}</select></label>
    <label>${escapeHtml(t('profileTrailTint'))}<select name="profile.team.${index}.trailTint"><option value="">${escapeHtml(t('trailTintDefault'))}</option>${SHOT_TRAIL_TINTS.filter((tint) => hasProgressUnlock(`trail-${tint}`)).map((tint) => `<option value="${tint}" ${team.trailTint === tint ? 'selected' : ''}>${escapeHtml(t(`trailTint${tint[0]!.toUpperCase()}${tint.slice(1)}` as TextKey))}</option>`).join('')}</select></label>
    <label>${escapeHtml(t('profileVoice'))}<select name="profile.team.${index}.voice">${options(VOICE_IDS, team.voice, (value) => t(voiceKeys[value]))}</select></label>
    <label>${escapeHtml(t('profileVictoryLine'))}<select data-profile-victory="${index}"><option value="" ${victoryPreset ? '' : 'selected'}>${escapeHtml(t('profileVictoryCustom'))}</option>${victoryLineKeys.map((key) => `<option value="${escapeHtml(t(key))}" ${victoryPreset === t(key) ? 'selected' : ''}>${escapeHtml(t(key))}</option>`).join('')}</select>
    <input name="profile.team.${index}.victoryLine" value="${escapeHtml(team.victoryLine ?? '')}" maxlength="40" aria-label="${escapeHtml(t('profileVictoryLine'))}"></label>
    <div class="profile-insects"><strong>${escapeHtml(t('profileInsectNames'))}</strong>${team.insectNames.map((name, slot) => `<input name="profile.team.${index}.insect.${slot}" value="${escapeHtml(name)}" maxlength="16" aria-label="${escapeHtml(t('profileInsect'))} ${slot + 1}">`).join('')}
    <button class="online-btn" type="button" data-profile-random="${index}">${escapeHtml(t('randomNames'))}</button></div>
    <div class="profile-accessories"><strong>${escapeHtml(t('profileInsectAccessories'))}</strong>${Array.from({ length: 4 }, (_, slot) => `<label>${escapeHtml(t('profileInsect'))} ${slot + 1}<select name="profile.team.${index}.insectAccessory.${slot}">${accessoryOptions(slot)}</select></label>`).join('')}</div>
    ${profilePreviewHtml(team, index, imageSource)}
  </fieldset>`;
}
export function profileEditorHtml(profile: PlayerProfile, imageSource: (team: TeamProfile, slot: number) => string, avoidColorClashes = false): string {
  return `<div class="profile-editor"><label>${escapeHtml(t('playerName'))}<input name="profile.playerName" value="${escapeHtml(profile.playerName)}" maxlength="16" minlength="3" autocomplete="nickname"></label>
    <label>${escapeHtml(t('profileActiveTeam'))}<select name="profile.activeTeam"><option value="0" ${profile.activeTeam === 0 ? 'selected' : ''}>${escapeHtml(t('team'))} 1</option><option value="1" ${profile.activeTeam === 1 ? 'selected' : ''}>${escapeHtml(t('team'))} 2</option></select></label>
    <div class="profile-teams">${profile.teams.map((team, index) => teamEditor(team, profile.teams[1 - index]!, index, imageSource, avoidColorClashes)).join('')}</div></div>`;
}

export function refreshProfilePreview(root: ParentNode, profile: PlayerProfile, index: number, imageSource: (team: TeamProfile, slot: number) => string): void {
  const team = profile.teams[index];
  const preview = root.querySelector<HTMLElement>(`[data-profile-preview="${index}"]`);
  if (team && preview) preview.outerHTML = profilePreviewHtml(team, index, imageSource);
}

export function updateProfileField(profile: PlayerProfile, path: string, value: string): void {
  const parts = path.split('.');
  if (parts[0] !== 'profile') return;
  if (parts[1] === 'playerName') profile.playerName = value;
  else if (parts[1] === 'activeTeam') profile.activeTeam = Number(value);
  else if (parts[1] === 'team' && /^[01]$/.test(parts[2] ?? '')) {
    const team = profile.teams[Number(parts[2])];
    if (!team) return;
    const field = parts[3];
    if (field === 'emblem' && parts[4] === 'icon') team.emblem.icon = value as TeamProfile['emblem']['icon'];
    else if (field === 'emblem' && parts[4] === 'color') team.emblem.color = value as TeamProfile['emblem']['color'];
    else if (field === 'insect' && /^[0-3]$/.test(parts[4] ?? '')) team.insectNames[Number(parts[4])] = value;
    else if (field === 'insectAccessory' && /^[0-3]$/.test(parts[4] ?? '')) {
      const accessories = [...(team.insectAccessories ?? [])];
      if (ACCESSORY_IDS.includes(value as AccessoryId)) accessories[Number(parts[4])] = value as AccessoryId;
      team.insectAccessories = accessories;
    }
    else if (field === 'name') team.name = value;
    else if (field === 'species') team.species = value as TeamProfile['species'];
    else if (field === 'faction') team.faction = sanitizeFactionId(value);
    else if (field === 'color') team.color = value as TeamProfile['color'];
    else if (field === 'accessory') team.accessory = value as TeamProfile['accessory'];
    else if (field === 'victoryLine') team.victoryLine = value;
    else if (field === 'tombstone') team.tombstone = value as TeamProfile['tombstone'];
    else if (field === 'trailTint') team.trailTint = value as ShotTrailTint | undefined;
    else if (field === 'voice') team.voice = value as TeamProfile['voice'];
  }
  Object.assign(profile, sanitizeProfile(profile));
}

export function randomizeProfileTeam(profile: PlayerProfile, index: number, language: 'es' | 'en'): void {
  const team = profile.teams[index];
  if (!team) return;
  randomizeInsectNames(team, language);
  Object.assign(profile, sanitizeProfile(profile));
}