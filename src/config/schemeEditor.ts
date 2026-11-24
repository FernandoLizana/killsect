import { t, type TextKey } from '../i18n';
import { applySchemePreset, type SchemeDef, type SchemePresetId, type SchemeWeaponId } from './scheme';

type Row = { group: TextKey; label: TextKey; path: string; values: readonly (string | number | boolean)[]; labels?: Partial<Record<string, TextKey>> };
const mode = (values: readonly string[], labels: Record<string, TextKey>) => ({ values, labels });
const general: Row[] = [
  { group: 'schemeGroupMatch', label: 'schemeHp', path: 'startingHp', values: [50, 100, 150, 200] },
  { group: 'schemeGroupMatch', label: 'schemeInsects', path: 'insectsPerTeam', values: [1, 2, 3, 4] },
  { group: 'schemeGroupMatch', label: 'schemeWins', path: 'winsRequired', values: [1, 2, 3] },
  { group: 'schemeGroupMatch', label: 'schemeTurnTime', path: 'turnTimeSec', values: [20, 30, 45, 60, 90] },
  { group: 'schemeGroupMatch', label: 'schemeRetreat', path: 'retreatTimeSec', values: [0, 2, 3, 5] },
  { group: 'schemeGroupMatch', label: 'schemeRoundTime', path: 'roundTimeSec', values: [90, 150, 300, 0] },
  { group: 'schemeGroupMatch', label: 'schemeSuddenDeath', path: 'suddenDeath', ...mode(['atmosphere', 'oneHp', 'plague', 'off'], { atmosphere: 'schemeAtmosphere', oneHp: 'schemeOneHp', plague: 'schemePlague', off: 'off' }) },
  { group: 'schemeGroupMatch', label: 'schemeWind', path: 'wind', ...mode(['off', 'soft', 'strong'], { off: 'off', soft: 'schemeSoft', strong: 'schemeStrong' }) },
  { group: 'schemeGroupMatch', label: 'schemeFallDamage', path: 'fallDamage', values: [true, false], labels: { true: 'on', false: 'off' } },
  { group: 'schemeGroupMatch', label: 'schemeInsectOrder', path: 'insectOrder', ...mode(['rotation', 'pick'], { rotation: 'schemeRotation', pick: 'schemePick' }) },
  { group: 'schemeGroupMatch', label: 'schemePlacement', path: 'placement', ...mode(['fair-random', 'manual'], { 'fair-random': 'schemeFairRandom', manual: 'schemeManual' }) },
  { group: 'schemeGroupWorld', label: 'schemeCrates', path: 'crates', ...mode(['none', 'few', 'normal', 'many'], { none: 'schemeNone', few: 'schemeFew', normal: 'schemeNormal', many: 'schemeMany' }) },
  { group: 'schemeGroupWorld', label: 'schemeWeaponWeight', path: 'crateWeights.weapon', values: [0, 25, 40, 60, 75, 100] },
  { group: 'schemeGroupWorld', label: 'schemeUtilityWeight', path: 'crateWeights.utility', values: [0, 15, 25, 40, 60, 100] },
  { group: 'schemeGroupWorld', label: 'schemeHealthWeight', path: 'crateWeights.health', values: [0, 10, 15, 25, 40, 100] },
  { group: 'schemeGroupWorld', label: 'schemeCrateHealth', path: 'crateHealth', values: [15, 25, 50] },
  { group: 'schemeGroupWorld', label: 'schemePits', path: 'antlionPits', values: Array.from({ length: 9 }, (_, i) => i) },
  { group: 'schemeGroupWorld', label: 'schemeDummyPits', path: 'dummyPits', values: [true, false], labels: { true: 'on', false: 'off' } },
  { group: 'schemeGroupWorld', label: 'schemePitDelay', path: 'pitDelay', values: [0, 1, 2, 'random'], labels: { 0: 'schemeInstant', 1: 'schemeOneSecond', 2: 'schemeTwoSeconds', random: 'schemeRandom' } },
  { group: 'schemeGroupWorld', label: 'schemeMushrooms', path: 'mushrooms', values: Array.from({ length: 7 }, (_, i) => i) },
  { group: 'schemeGroupWorld', label: 'schemeAmmoBetweenRounds', path: 'ammoBetweenRounds', ...mode(['reset', 'accumulate'], { reset: 'schemeReset', accumulate: 'schemeAccumulate' }) },
  { group: 'schemeGroupWorld', label: 'schemeSuperWeapons', path: 'superWeapons', ...mode(['off', 'crates-only', 'team-special'], { off: 'off', 'crates-only': 'schemeCratesOnly', 'team-special': 'schemeTeamSpecial' }) },
  { group: 'schemeGroupWorld', label: 'schemeKillRepeat', path: 'killRepeat', values: [true, false], labels: { true: 'on', false: 'off' } },
  { group: 'schemeGroupWorld', label: 'schemeHandoff', path: 'hotSeatHandoffSec', values: [0, 3, 5] },
];

const weapons: { id: SchemeWeaponId; label: TextKey }[] = [
  { id: 'bazooka', label: 'bazooka' }, { id: 'gall_grenade', label: 'gall' }, { id: 'egg_sac', label: 'eggSac' },
  { id: 'skip', label: 'skip' }, { id: 'formic_spit', label: 'spit' }, { id: 'hopper_kick', label: 'kick' },
  { id: 'blast_cocoon', label: 'cocoon' }, { id: 'antlion_pit', label: 'pit' }, { id: 'insecticide', label: 'insecticide' },
  { id: 'flamethrower', label: 'flamethrower' }, { id: 'wings', label: 'wings' },
];
function display(value: string | number | boolean, labels?: Partial<Record<string, TextKey>>): string {
  const key = labels?.[String(value)];
  if (key) return t(key);
  if (value === 'infinite') return t('schemeInfinite');
  if (value === 0 && labels?.['0']) return t(labels['0']!);
  return String(value);
}

function rowHtml(group: TextKey, label: string, path: string, value: string | number | boolean, labels?: Partial<Record<string, TextKey>>): string {
  return `<div class="scheme-row" data-group="${group}"><span>${label}</span><button type="button" data-scheme-field="${path}">${display(value, labels)}</button></div>`;
}

export function schemeEditorHtml(scheme: SchemeDef): string {
  const sections = new Map<TextKey, string[]>();
  for (const row of general) {
    const parts = row.path.split('.');
    let value: unknown = scheme;
    for (const part of parts) value = (value as Record<string, unknown>)[part];
    const html = rowHtml(row.group, t(row.label), row.path, value as string | number | boolean, row.labels);
    sections.set(row.group, [...(sections.get(row.group) ?? []), html]);
  }
  const arsenal = weapons.map(({ id, label }) => {
    const entry = scheme.weapons[id];
    return `<div class="scheme-weapon"><strong>${t(label)}</strong>${rowHtml('schemeGroupArsenal', t('schemeEnabled'), `weapons.${id}.enabled`, entry.enabled, { true: 'on', false: 'off' })}${rowHtml('schemeGroupArsenal', t('schemeAmmo'), `weapons.${id}.ammo`, entry.ammo)}${rowHtml('schemeGroupArsenal', t('delay'), `weapons.${id}.delay`, entry.delay)}${rowHtml('schemeGroupArsenal', t('schemeCrateWeight'), `weapons.${id}.crateWeight`, entry.crateWeight)}</div>`;
  }).join('');
  const presetNames: Record<SchemePresetId, TextKey> = { classic: 'classic', 'acorn-only': 'presetAcornOnly', melee: 'presetMelee', custom: 'schemeCustom' };
  return `<div class="scheme-editor">
    <div class="scheme-presets">${(['classic', 'acorn-only', 'melee'] as const).map((id) => `<button type="button" data-scheme-preset="${id}">${t(presetNames[id])}</button>`).join('')}</div>
    ${[...sections].map(([group, rows]) => `<section><h3>${t(group)}</h3>${rows.join('')}${group === 'schemeGroupWorld' ? `<p>${t('schemeCratePickupRule')}</p>` : ''}</section>`).join('')}
    <section><h3>${t('schemeGroupArsenal')} · ${t('schemePreset')}</h3><div class="scheme-row"><span>${t('schemePreset')}</span><button type="button" data-scheme-field="arsenalPreset">${t(presetNames[scheme.arsenalPreset])}</button></div>${arsenal}</section>
  </div>`;
}

export function cycleSchemeField(scheme: SchemeDef, path: string): void {
  const parts = path.split('.');
  if (path === 'arsenalPreset') {
    const presets: readonly SchemePresetId[] = ['classic', 'acorn-only', 'melee', 'custom'];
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
  return id === 'classic' || id === 'acorn-only' || id === 'melee' ? applySchemePreset(id) : null;
}