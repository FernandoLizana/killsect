import { t, type TextKey } from '../i18n';
import { stateHash } from '../game/TurnAction';
import { applySchemePreset, sanitizeScheme, type SchemeArsenalPresetId, type SchemeDef, type SchemePresetId, type SchemeWeaponId } from './scheme';
import { biomes } from '../fx/biomes';
import { BIOME_CHOICES, BIOME_IDS, type BiomeChoice, type BiomeId } from '../fx/biomeIds';
import type { SchemeIconId } from '../ui/schemeIcons';

type Row = { group: TextKey; label: TextKey; path: string; values: readonly (string | number | boolean)[]; labels?: Partial<Record<string, TextKey>> };
const mode = (values: readonly string[], labels: Record<string, TextKey>) => ({ values, labels });
const general: Row[] = [
  { group: 'schemeGroupMatch', label: 'schemeHp', path: 'startingHp', values: [25, 50, 100, 150, 200] },
  { group: 'schemeGroupMatch', label: 'schemeInsects', path: 'insectsPerTeam', values: [1, 2, 3, 4] },
  { group: 'schemeGroupMatch', label: 'schemeWins', path: 'winsRequired', values: [1, 2, 3] },
  { group: 'schemeGroupMatch', label: 'schemeTurnTime', path: 'turnTimeSec', values: [20, 30, 45, 60, 90, 120] },
  { group: 'schemeGroupMatch', label: 'schemeRetreat', path: 'retreatTimeSec', values: [0, 2, 3, 5] },
  { group: 'schemeGroupMatch', label: 'schemeRoundTime', path: 'roundTimeSec', values: [90, 150, 300, 0] },
  { group: 'schemeGroupMatch', label: 'schemeSuddenDeath', path: 'suddenDeath', ...mode(['atmosphere', 'oneHp', 'plague', 'off'], { atmosphere: 'schemeAtmosphere', oneHp: 'schemeOneHp', plague: 'schemePlague', off: 'off' }) },
  { group: 'schemeGroupMatch', label: 'schemeWind', path: 'wind', ...mode(['off', 'soft', 'strong', 'gale'], { off: 'off', soft: 'schemeSoft', strong: 'schemeStrong', gale: 'schemeGale' }) },
  { group: 'schemeGroupMatch', label: 'schemeDamagePct', path: 'damagePct', values: [50, 75, 100, 150, 200] },
  { group: 'schemeGroupMatch', label: 'schemeFallDamage', path: 'fallDamage', values: [true, false], labels: { true: 'on', false: 'off' } },
  { group: 'schemeGroupMatch', label: 'schemeInsectOrder', path: 'insectOrder', ...mode(['rotation', 'pick'], { rotation: 'schemeRotation', pick: 'schemePick' }) },
  { group: 'schemeGroupMatch', label: 'schemePlacement', path: 'placement', ...mode(['fair-random', 'manual'], { 'fair-random': 'schemeFairRandom', manual: 'schemeManual' }) },
  { group: 'schemeGroupWorld', label: 'schemeCrates', path: 'crates', ...mode(['none', 'few', 'normal', 'many', 'storm'], { none: 'schemeNone', few: 'schemeFew', normal: 'schemeNormal', many: 'schemeMany', storm: 'schemeStorm' }) },
  { group: 'schemeGroupWorld', label: 'schemeLevelMotion', path: 'levelMotion', ...mode(['on', 'off'], { on: 'on', off: 'off' }) },
  { group: 'schemeGroupWorld', label: 'schemeWeaponWeight', path: 'crateWeights.weapon', values: [0, 25, 40, 60, 75, 100] },
  { group: 'schemeGroupWorld', label: 'schemeUtilityWeight', path: 'crateWeights.utility', values: [0, 15, 25, 40, 60, 100] },
  { group: 'schemeGroupWorld', label: 'schemeHealthWeight', path: 'crateWeights.health', values: [0, 10, 15, 25, 40, 100] },
  { group: 'schemeGroupWorld', label: 'schemeCrateHealth', path: 'crateHealth', values: [15, 25, 50] },
  { group: 'schemeGroupWorld', label: 'schemePits', path: 'antlionPits', values: Array.from({ length: 9 }, (_, i) => i) },
  { group: 'schemeGroupWorld', label: 'schemeDummyPits', path: 'dummyPits', values: [true, false], labels: { true: 'on', false: 'off' } },
  { group: 'schemeGroupWorld', label: 'schemePitDelay', path: 'pitDelay', values: [0, 1, 2, 'random'], labels: { 0: 'schemeInstant', 1: 'schemeOneSecond', 2: 'schemeTwoSeconds', random: 'schemeRandom' } },
  { group: 'schemeGroupWorld', label: 'schemeMushrooms', path: 'mushrooms', values: Array.from({ length: 7 }, (_, i) => i) },
  { group: 'schemeGroupWorld', label: 'schemeAmmoBetweenRounds', path: 'ammoBetweenRounds', ...mode(['reset', 'accumulate'], { reset: 'schemeReset', accumulate: 'schemeAccumulate' }) },
  { group: 'schemeGroupWorld', label: 'schemeStartingAmmo', path: 'startingAmmo', ...mode(['scheme', 'infinite', 'one-each'], { scheme: 'schemeAmmoRule', infinite: 'schemeInfiniteAmmo', 'one-each': 'schemeOneEach' }) },
  { group: 'schemeGroupWorld', label: 'schemeFuseChoice', path: 'fuseChoice', ...mode(['free', 'fixed'], { free: 'schemeFuseFree', fixed: 'schemeFuseFixed' }) },
  { group: 'schemeGroupWorld', label: 'schemeSuperWeapons', path: 'superWeapons', ...mode(['off', 'crates-only', 'team-special'], { off: 'off', 'crates-only': 'schemeCratesOnly', 'team-special': 'schemeTeamSpecial' }) },
  { group: 'schemeGroupWorld', label: 'schemeKillRepeat', path: 'killRepeat', values: [true, false], labels: { true: 'on', false: 'off' } },
  { group: 'schemeGroupWorld', label: 'schemeHandoff', path: 'hotSeatHandoffSec', values: [0, 3, 5] },
];

const weapons: { id: SchemeWeaponId; label: TextKey }[] = [
  { id: 'bazooka', label: 'bazooka' }, { id: 'gall_grenade', label: 'gall' }, { id: 'egg_sac', label: 'eggSac' },
  { id: 'skip', label: 'skip' }, { id: 'formic_spit', label: 'spit' }, { id: 'hopper_kick', label: 'kick' },
  { id: 'blast_cocoon', label: 'cocoon' }, { id: 'antlion_pit', label: 'pit' }, { id: 'insecticide', label: 'insecticide' },
  { id: 'flamethrower', label: 'flamethrower' }, { id: 'wings', label: 'wings' }, { id: 'silk_line', label: 'silkLine' },
];
function display(value: string | number | boolean, labels?: Partial<Record<string, TextKey>>): string {
  const key = labels?.[String(value)];
  if (key) return t(key);
  if (value === 'infinite') return t('schemeInfinite');
  if (value === 0 && labels?.['0']) return t(labels['0']!);
  return String(value);
}

function rowHtml(group: TextKey, label: string, path: string, value: string | number | boolean, labels?: Partial<Record<string, TextKey>>, readOnly = false): string {
  return `<div class="scheme-row" data-group="${group}"><span>${label}</span><button type="button" data-scheme-field="${path}" ${readOnly ? 'disabled' : ''}>${display(value, labels)}</button></div>`;
}

export function schemeEditorHtml(scheme: SchemeDef, readOnly = false): string {
  const sections = new Map<TextKey, string[]>();
  for (const row of general) {
    const parts = row.path.split('.');
    let value: unknown = scheme;
    for (const part of parts) value = (value as Record<string, unknown>)[part];
    const displayedValue = row.path === 'damagePct' ? `${value}%` : display(value as string | number | boolean, row.labels);
    const html = `<div class="scheme-row" data-group="${row.group}"><span>${t(row.label)}</span><button type="button" data-scheme-field="${row.path}" ${readOnly ? 'disabled' : ''}>${displayedValue}</button></div>`;
    sections.set(row.group, [...(sections.get(row.group) ?? []), html]);
  }
  const arsenal = weapons.map(({ id, label }) => {
    const entry = scheme.weapons[id];
    return `<div class="scheme-weapon"><strong>${t(label)}</strong>${rowHtml('schemeGroupArsenal', t('schemeEnabled'), `weapons.${id}.enabled`, entry.enabled, { true: 'on', false: 'off' }, readOnly)}${rowHtml('schemeGroupArsenal', t('schemeAmmo'), `weapons.${id}.ammo`, entry.ammo, undefined, readOnly)}${rowHtml('schemeGroupArsenal', t('delay'), `weapons.${id}.delay`, entry.delay, undefined, readOnly)}${rowHtml('schemeGroupArsenal', t('schemeCrateWeight'), `weapons.${id}.crateWeight`, entry.crateWeight, undefined, readOnly)}</div>`;
  }).join('');
  const presetNames: Record<SchemePresetId, TextKey> = {
    classic: 'classic', 'acorn-only': 'presetAcornOnly', melee: 'presetMelee', ultraviolento: 'presetUltraviolento',
    ajedrecista: 'presetAjedrecista', 'armas-limitadas': 'presetArmasLimitadas', relampago: 'presetRelampago', custom: 'schemeCustom',
  };
  return `<div class="scheme-editor">
    ${[...sections].map(([group, rows]) => `<section><h3>${t(group)}</h3>${rows.join('')}${group === 'schemeGroupWorld' ? `<p>${t('schemeCratePickupRule')}</p>` : ''}</section>`).join('')}
    <section><h3>${t('schemeGroupArsenal')} · ${t('schemePreset')}</h3><div class="scheme-row"><span>${t('schemePreset')}</span><button type="button" data-scheme-field="arsenalPreset" ${readOnly ? 'disabled' : ''}>${t(presetNames[scheme.arsenalPreset])}</button></div>${arsenal}</section>
  </div>`;
}

const stylePresets: Exclude<SchemePresetId, 'custom'>[] = ['classic', 'acorn-only', 'melee', 'ultraviolento', 'ajedrecista', 'armas-limitadas', 'relampago'];
const styleNames: Record<SchemePresetId, TextKey> = {
  classic: 'classic', 'acorn-only': 'presetAcornOnly', melee: 'presetMelee', ultraviolento: 'presetUltraviolento',
  ajedrecista: 'presetAjedrecista', 'armas-limitadas': 'presetArmasLimitadas', relampago: 'presetRelampago', custom: 'schemeCustom',
};
const styleDescriptions: Record<Exclude<SchemePresetId, 'custom'>, TextKey> = {
  classic: 'presetClassicDesc', 'acorn-only': 'presetAcornOnlyDesc', melee: 'presetMeleeDesc',
  ultraviolento: 'presetUltraviolentoDesc', ajedrecista: 'presetAjedrecistaDesc',
  'armas-limitadas': 'presetArmasLimitadasDesc', relampago: 'presetRelampagoDesc',
};

export function schemePresetName(id: SchemePresetId): string {
  return t(styleNames[id]);
}

export function schemeSummary(scheme: SchemeDef): { icon: SchemeIconId; label: string }[] {
  const windLabel: Record<SchemeDef['wind'], TextKey> = { off: 'off', soft: 'schemeSoft', strong: 'schemeStrong', gale: 'schemeGale' };
  const crateLabel: Record<SchemeDef['crates'], TextKey> = { none: 'schemeNone', few: 'schemeFew', normal: 'schemeNormal', many: 'schemeMany', storm: 'schemeStorm' };
  const ammoLabel: Record<SchemeDef['startingAmmo'], TextKey> = { scheme: 'schemeAmmoRule', infinite: 'schemeInfiniteAmmo', 'one-each': 'schemeOneEach' };
  const damageLabel: Record<SchemeDef['damagePct'], string> = { 50: '0.5', 75: '0.75', 100: '1', 150: '1.5', 200: '2' };
  const weaponCount = Object.values(scheme.weapons).filter((weapon) => weapon.enabled).length;
  const world = scheme.biome === 'auto' ? t('worldAuto') : scheme.biome === 'random' ? t('random') : t(biomes[scheme.biome].nameKey as TextKey);
  const summary: { icon: SchemeIconId; label: string }[] = [
    { icon: 'clock', label: `${scheme.turnTimeSec} s` }, { icon: 'heart', label: String(scheme.startingHp) },
    { icon: 'burst', label: `×${damageLabel[scheme.damagePct]}` }, { icon: 'wind', label: t(windLabel[scheme.wind]) },
    { icon: 'crate', label: t(crateLabel[scheme.crates]) }, { icon: 'target', label: t(ammoLabel[scheme.startingAmmo]) },
    { icon: 'swords', label: `${weaponCount} ${t('schemeWeaponsShort')}` },
    { icon: 'wind', label: `${t('schemeLevelMotion')}: ${t(scheme.levelMotion)}` },
    { icon: 'planet', label: `${t('world')}: ${world}` },
  ];
  if (scheme.onlineMode === 'deathmatch') summary.push({ icon: 'target', label: `${t('modeDeathmatch')} · ${t('killTarget')}: ${scheme.killTarget}` });
  return summary;
}

export function schemeFingerprint(scheme: SchemeDef): string {
  return stateHash(JSON.stringify(sanitizeScheme(scheme))).slice(0, 6);
}

function escapeMarkup(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}

export function schemeSummaryHtml(scheme: SchemeDef, iconSources: Record<SchemeIconId, string>): string {
  return `<div class="scheme-summary">${schemeSummary(scheme).map(({ icon, label }) => `<span class="scheme-chip"><img src="${escapeMarkup(iconSources[icon])}" alt="" width="16" height="16">${escapeMarkup(label)}</span>`).join('')}</div>`;
}

export function schemeBiomePickerHtml(scheme: SchemeDef, autoBiomeId: BiomeId, readOnly = false): string {
  const choices = BIOME_CHOICES.map((choice: BiomeChoice) => {
    const biome = choice === 'auto' ? biomes[autoBiomeId] : choice === 'random' ? null : biomes[choice];
    const label = choice === 'auto' ? `${t('worldAuto')} · ${t(biomes[autoBiomeId].nameKey as TextKey)}` :
      choice === 'random' ? t('random') : t(biome!.nameKey as TextKey);
    const background = biome
      ? `linear-gradient(180deg, #${(biome.recolor?.sky?.top ?? biome.lighting.ambient).toString(16).padStart(6, '0')} 0 48%, #${(biome.recolor?.ramp[2] ?? biome.farTint).toString(16).padStart(6, '0')} 49%, #${(biome.recolor?.ramp[3] ?? biome.lighting.glow).toString(16).padStart(6, '0')} 100%)`
      : `linear-gradient(90deg, ${BIOME_IDS.slice(0, 8).map((id, index) => `#${(biomes[id].recolor?.sky?.top ?? biomes[id].lighting.ambient).toString(16).padStart(6, '0')} ${index * 12.5}% ${(index + 1) * 12.5}%`).join(', ')})`;
    return `<button type="button" class="biome-choice${scheme.biome === choice ? ' selected' : ''}" data-biome-choice="${choice}" aria-label="${escapeMarkup(label)}" title="${escapeMarkup(label)}" aria-pressed="${scheme.biome === choice}" ${readOnly ? 'disabled' : ''}><span class="biome-thumb" style="background:${background}"></span><span>${escapeMarkup(label)}</span></button>`;
  }).join('');
  return `<section class="biome-choice-panel"><h3>${escapeMarkup(t('world'))}</h3><div class="biome-picker">${choices}</div></section>`;
}

export function schemePresetCardsHtml(scheme: SchemeDef, iconSources: Record<SchemeIconId, string>): string {
  return `<div class="scheme-style-cards">${stylePresets.map((id) => {
    const preset = applySchemePreset(id);
    return `<button type="button" class="scheme-style-card${scheme.id === id ? ' selected' : ''}" data-scheme-preset="${id}" aria-pressed="${scheme.id === id}"><strong>${t(styleNames[id])}</strong><span>${t(styleDescriptions[id])}</span>${schemeSummaryHtml(preset, iconSources)}</button>`;
  }).join('')}</div>`;
}

export function cycleSchemeField(scheme: SchemeDef, path: string): void {
  const parts = path.split('.');
  if (path === 'arsenalPreset') {
    const presets: readonly SchemeArsenalPresetId[] = ['classic', 'acorn-only', 'melee', 'custom'];
    const next = presets[(presets.indexOf(scheme.arsenalPreset) + 1) % presets.length];
    if (next === 'custom') scheme.arsenalPreset = 'custom';
    else {
      const preset = applySchemePreset(next);
      scheme.weapons = preset.weapons;
      scheme.arsenalPreset = next;
    }
    scheme.id = 'custom';
    return;
  }
  let values: readonly (string | number | boolean)[] | undefined;
  if (parts[0] === 'weapons' && parts.length === 3 && parts[1] in scheme.weapons) {
    const field = parts[2];
    if (field === 'enabled') values = [true, false];
    else if (field === 'ammo') values = [0, 1, 2, 3, 5, 'infinite'];
    else if (field === 'delay') values = [0, 1, 2, 3, 5];
    else if (field === 'crateWeight') values = [0, 5, 10, 25, 50, 100];
  } else {
    values = general.find((row) => row.path === path)?.values;
  }
  if (!values) return;
  let object: Record<string, unknown> = scheme as unknown as Record<string, unknown>;
  for (const part of parts.slice(0, -1)) object = object[part] as Record<string, unknown>;
  const key = parts.at(-1)!;
  const current = object[key] as string | number | boolean;
  object[key] = values[(values.indexOf(current) + 1) % values.length];
  if (path.startsWith('weapons.')) scheme.arsenalPreset = 'custom';
  scheme.id = 'custom';
}

export function selectSchemePreset(id: string): SchemeDef | null {
  return id === 'classic' || id === 'acorn-only' || id === 'melee' || id === 'ultraviolento' || id === 'ajedrecista' || id === 'armas-limitadas' || id === 'relampago'
    ? applySchemePreset(id)
    : null;
}