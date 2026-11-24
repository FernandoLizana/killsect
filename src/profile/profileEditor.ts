import { SPECIES_IDS } from '../game/species';
import { t, type TextKey } from '../i18n';
import {
  ACCESSORY_IDS, EMBLEM_ICONS, INSECT_NAMES, TEAM_TRIMS, TOMBSTONE_IDS, VOICE_IDS,
  type PlayerProfile, type TeamProfile, sanitizeProfile,
} from './playerProfile';

const accessoryKeys: Record<typeof ACCESSORY_IDS[number], TextKey> = {
  'acorn-helmet': 'accessoryAcornHelmet', 'leaf-beret': 'accessoryLeafBeret', dewdrop: 'accessoryDewdrop',
  'pom-pom-antennae': 'accessoryPomPom', bandana: 'accessoryBandana', 'petal-crown': 'accessoryPetalCrown',
  'pilot-goggles': 'accessoryPilotGoggles', 'petal-hood': 'accessoryPetalHood', 'mushroom-hat': 'accessoryMushroomHat',
  monocle: 'accessoryMonocle', headphones: 'accessoryHeadphones', 'champion-band': 'accessoryChampionBand',
};
const tombstoneKeys: Record<typeof TOMBSTONE_IDS[number], TextKey> = {
  cocoon: 'tombstoneCocoon', pebble: 'tombstonePebble', 'dry-leaf': 'tombstoneDryLeaf', acorn: 'tombstoneAcorn', 'wilted-flower': 'tombstoneFlower',
};
const voiceKeys: Record<typeof VOICE_IDS[number], TextKey> = { chirp: 'voiceChirp', buzz: 'voiceBuzz', croak: 'voiceCroak', bell: 'voiceBell' };
const emblemKeys: Record<typeof EMBLEM_ICONS[number], TextKey> = { leaf: 'emblemLeaf', flower: 'emblemFlower', star: 'emblemStar', moon: 'emblemMoon', sun: 'emblemSun', acorn: 'emblemAcorn' };

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}
function options<T extends string>(values: readonly T[], selected: T, label: (value: T) => string): string {
  return values.map((value) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${escapeHtml(label(value))}</option>`).join('');
}
function teamEditor(team: TeamProfile, index: number): string {
  const speciesLabel = (species: typeof SPECIES_IDS[number]): string => t(species === 'fly' ? 'speciesFly' : species);
  return `<fieldset class="profile-team"><legend>${escapeHtml(t('team'))} ${index + 1}</legend>
    <label>${escapeHtml(t('teamName'))}<input name="profile.team.${index}.name" value="${escapeHtml(team.name)}" maxlength="16" minlength="3"></label>
    <label>${escapeHtml(t('profileSpecies'))}<select name="profile.team.${index}.species">${options(SPECIES_IDS, team.species, speciesLabel)}</select></label>
    <label>${escapeHtml(t('profileColor'))}<select name="profile.team.${index}.color">${options(TEAM_TRIMS, team.color, (value) => t(`trim${value[0].toUpperCase()}${value.slice(1)}` as TextKey))}</select></label>
    <label>${escapeHtml(t('profileAccessory'))}<select name="profile.team.${index}.accessory">${options(ACCESSORY_IDS, team.accessory, (value) => t(accessoryKeys[value]))}</select></label>
    <label>${escapeHtml(t('profileTombstone'))}<select name="profile.team.${index}.tombstone">${options(TOMBSTONE_IDS, team.tombstone, (value) => t(tombstoneKeys[value]))}</select></label>
    <label>${escapeHtml(t('profileEmblem'))}<select name="profile.team.${index}.emblem.icon">${options(EMBLEM_ICONS, team.emblem.icon, (value) => t(emblemKeys[value]))}</select></label>
    <label>${escapeHtml(t('profileEmblemColor'))}<select name="profile.team.${index}.emblem.color">${options(TEAM_TRIMS, team.emblem.color, (value) => t(`trim${value[0].toUpperCase()}${value.slice(1)}` as TextKey))}</select></label>
    <label>${escapeHtml(t('profileVoice'))}<select name="profile.team.${index}.voice">${options(VOICE_IDS, team.voice, (value) => t(voiceKeys[value]))}</select></label>
    <div class="profile-insects"><strong>${escapeHtml(t('profileInsectNames'))}</strong>${team.insectNames.map((name, slot) => `<input name="profile.team.${index}.insect.${slot}" value="${escapeHtml(name)}" maxlength="16" aria-label="${escapeHtml(t('profileInsect'))} ${slot + 1}">`).join('')}
    <button class="online-btn" type="button" data-profile-random="${index}">${escapeHtml(t('randomNames'))}</button></div>
  </fieldset>`;
}
export function profileEditorHtml(profile: PlayerProfile): string {
  return `<div class="profile-editor"><label>${escapeHtml(t('playerName'))}<input name="profile.playerName" value="${escapeHtml(profile.playerName)}" maxlength="16" minlength="3" autocomplete="nickname"></label>
    <label>${escapeHtml(t('profileActiveTeam'))}<select name="profile.activeTeam"><option value="0" ${profile.activeTeam === 0 ? 'selected' : ''}>${escapeHtml(t('team'))} 1</option><option value="1" ${profile.activeTeam === 1 ? 'selected' : ''}>${escapeHtml(t('team'))} 2</option></select></label>
    <div class="profile-teams">${profile.teams.map(teamEditor).join('')}</div></div>`;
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
    else if (field === 'name') team.name = value;
    else if (field === 'species') team.species = value as TeamProfile['species'];
    else if (field === 'color') team.color = value as TeamProfile['color'];
    else if (field === 'accessory') team.accessory = value as TeamProfile['accessory'];
    else if (field === 'tombstone') team.tombstone = value as TeamProfile['tombstone'];
    else if (field === 'voice') team.voice = value as TeamProfile['voice'];
  }
  Object.assign(profile, sanitizeProfile(profile));
}

export function randomizeProfileTeam(profile: PlayerProfile, index: number, language: 'es' | 'en'): void {
  const team = profile.teams[index];
  if (!team) return;
  const allFilled = team.insectNames.every(Boolean);
  for (let slot = 0; slot < 4; slot++) {
    if (allFilled || !team.insectNames[slot]) {
      const [spanish, english] = INSECT_NAMES[Math.floor(Math.random() * INSECT_NAMES.length)];
      team.insectNames[slot] = language === 'es' ? spanish : english;
    }
  }
  Object.assign(profile, sanitizeProfile(profile));
}