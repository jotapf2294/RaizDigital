const DAY_MS = 86400000;
const SYNODIC_MONTH = 29.530588853;
const REFERENCE_NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const J2000 = Date.UTC(2000, 0, 1, 12);

export type LunarGroup = 'nova' | 'crescente' | 'cheia' | 'minguante';
export type LunarTradition = 'biodinamica' | 'popular';
export type LunarTrend = 'ascendente' | 'descendente' | 'neutro';

export interface LunarPhase {
  index: number;
  key: string;
  name: string;
  icon: string;
  group: LunarGroup;
}

export interface LunarInfo {
  date: string;
  ageDays: number;
  cycleDay: number;
  fraction: number;
  illumination: number;
  phase: LunarPhase;
  nextNewMoon: string;
  nextFullMoon: string;
}

export interface LunarRules {
  tradition: LunarTradition;
  marginDaysAroundSyzygy: number;
}

export interface EclipseAlert {
  kind: 'solar' | 'lunar';
  date: string;
  message: string;
  severity: 'info' | 'warning';
  nodeDistanceDegrees: number;
}

export interface LunarAstronomy extends LunarInfo {
  rules: LunarRules;
  trend: LunarTrend;
  declinationDegrees: number;
  nodeDistanceDegrees: number;
  nearestNode: 'ascendente' | 'descendente';
  neutralWindow: boolean;
  neutralReason: string | null;
  eclipseAlert: EclipseAlert | null;
}

export interface LunarWorkWindow {
  favor: string[];
  avoid: string[];
  summary: string;
}

export const DEFAULT_LUNAR_RULES: LunarRules = {
  tradition: 'popular',
  marginDaysAroundSyzygy: 1
};

export const LUNAR_RULE_PRESETS: Record<LunarTradition, { label: string; description: string; rules: LunarRules }> = {
  biodinamica: {
    label: 'Biodinâmica clássica',
    description: 'Ênfase em ritmos de seiva, preparação do solo e fases de raiz/folha.',
    rules: { tradition: 'biodinamica', marginDaysAroundSyzygy: 0.5 }
  },
  popular: {
    label: 'Tradição popular local',
    description: 'Regras simples de sementeira, poda e colheita por fase e tendência da lua.',
    rules: { tradition: 'popular', marginDaysAroundSyzygy: 1 }
  }
};

const PHASES: Omit<LunarPhase, 'index'>[] = [
  { key: 'nova', name: 'Lua nova', icon: '🌑', group: 'nova' },
  { key: 'crescente', name: 'Lua crescente', icon: '🌒', group: 'crescente' },
  { key: 'quarto_crescente', name: 'Quarto crescente', icon: '🌓', group: 'crescente' },
  { key: 'gibosa_crescente', name: 'Lua gibosa crescente', icon: '🌔', group: 'crescente' },
  { key: 'cheia', name: 'Lua cheia', icon: '🌕', group: 'cheia' },
  { key: 'gibosa_minguante', name: 'Lua gibosa minguante', icon: '🌖', group: 'minguante' },
  { key: 'quarto_minguante', name: 'Quarto minguante', icon: '🌗', group: 'minguante' },
  { key: 'minguante', name: 'Lua minguante', icon: '🌘', group: 'minguante' }
];

const PHASE_WORK: Record<LunarTradition, Record<LunarGroup, { favor: string[]; avoid: string[]; summary: string }>> = {
  biodinamica: {
    nova: { favor: ['Planear', 'Preparar solo', 'Semear raízes', 'Compostar'], avoid: ['Poda forte', 'Transplantes'], summary: 'Lua nova biodinâmica: preparar e iniciar raízes, com poda mínima.' },
    crescente: { favor: ['Semear folhosas', 'Transplantar', 'Adubar em crescimento'], avoid: ['Poda de renovação'], summary: 'Lua crescente biodinâmica: seiva em ascensão; semear e transplantar.' },
    cheia: { favor: ['Colher', 'Regar', 'Observar'], avoid: ['Semear', 'Podar', 'Transplantar'], summary: 'Lua cheia biodinâmica: colher e regar; evitar cortes e sementeira.' },
    minguante: { favor: ['Podar', 'Colher raízes', 'Compostar', 'Trabalhar solo'], avoid: ['Semear folhosas'], summary: 'Lua minguante biodinâmica: seiva em descendência; raízes, poda e composto.' }
  },
  popular: {
    nova: { favor: ['Semear folhosas', 'Plantar', 'Planear'], avoid: ['Podar'], summary: 'Lua nova: energia de arranque; semeia folhosas e planeia.' },
    crescente: { favor: ['Semear', 'Plantar', 'Transplantar'], avoid: ['Poda de formação'], summary: 'Lua crescente: bom momento para semear e transplantar.' },
    cheia: { favor: ['Colher', 'Regar'], avoid: ['Podar', 'Transplantar'], summary: 'Lua cheia: colheita e rega; evita poda e transplantes.' },
    minguante: { favor: ['Podar', 'Colher raízes', 'Limpar'], avoid: ['Semear'], summary: 'Lua minguante: poda, limpeza e colheita de raízes.' }
  }
};

export function normaliseLunarRules(rules: Partial<LunarRules> = {}): LunarRules {
  const tradition = rules.tradition === 'biodinamica' ? 'biodinamica' : 'popular';
  const margin = Number(rules.marginDaysAroundSyzygy ?? LUNAR_RULE_PRESETS[tradition].rules.marginDaysAroundSyzygy);
  return {
    tradition,
    marginDaysAroundSyzygy: Number.isFinite(margin) ? Math.min(3, Math.max(0, margin)) : 0
  };
}

export function moonAgeDays(date: Date = new Date()): number {
  const elapsedDays = (date.getTime() - REFERENCE_NEW_MOON) / DAY_MS;
  const age = ((elapsedDays % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  return age > SYNODIC_MONTH - 1e-7 ? 0 : age;
}

export function moonPhase(date: Date = new Date()): LunarPhase {
  const fraction = moonAgeDays(date) / SYNODIC_MONTH;
  const index = Math.floor(fraction * PHASES.length + 0.5) % PHASES.length;
  return { index, ...PHASES[index] };
}

function nextPhaseDate(date: Date, targetFraction: number): Date {
  const elapsedDays = (date.getTime() - REFERENCE_NEW_MOON) / DAY_MS;
  const cycles = elapsedDays / SYNODIC_MONTH;
  let cycle = Math.floor(cycles);
  let candidate = REFERENCE_NEW_MOON + (cycle + targetFraction) * SYNODIC_MONTH * DAY_MS;
  while (candidate <= date.getTime()) {
    cycle += 1;
    candidate = REFERENCE_NEW_MOON + (cycle + targetFraction) * SYNODIC_MONTH * DAY_MS;
  }
  return new Date(candidate);
}

export function lunarInfo(date: Date = new Date()): LunarInfo {
  const ageDays = moonAgeDays(date);
  const fraction = ageDays / SYNODIC_MONTH;
  return {
    date: date.toISOString(),
    ageDays,
    cycleDay: Math.floor(ageDays) + 1,
    fraction,
    illumination: (1 - Math.cos(2 * Math.PI * fraction)) / 2,
    phase: moonPhase(date),
    nextNewMoon: nextPhaseDate(date, 0).toISOString(),
    nextFullMoon: nextPhaseDate(date, 0.5).toISOString()
  };
}

function julianCenturies(date: Date): number {
  const days = (date.getTime() - J2000) / DAY_MS;
  return days / 36525;
}

function radians(degrees: number): number {
  return degrees * Math.PI / 180;
}

function degrees(value: number): number {
  return ((value * 180 / Math.PI) % 360 + 360) % 360;
}

function lunarCoordinates(date: Date): { longitude: number; latitude: number; argumentOfLatitude: number } {
  const t = julianCenturies(date);
  const meanLongitude = 218.3164477 + 481267.88123421 * t - 0.0015786 * t * t;
  const elongation = 297.8501921 + 445267.1114034 * t - 0.0018819 * t * t;
  const sunAnomaly = 357.5291092 + 35999.0502909 * t - 0.0001536 * t * t;
  const moonAnomaly = 134.9633964 + 477198.8675055 * t + 0.0087414 * t * t;
  const argument = 93.2720950 + 483202.0175233 * t - 0.0036539 * t * t;

  const longitude = meanLongitude
    + 6.289 * Math.sin(radians(moonAnomaly))
    + 1.274 * Math.sin(radians(2 * elongation - moonAnomaly))
    + 0.658 * Math.sin(radians(2 * elongation))
    + 0.214 * Math.sin(radians(2 * moonAnomaly))
    - 0.186 * Math.sin(radians(sunAnomaly))
    - 0.114 * Math.sin(radians(2 * argument));
  const latitude = 5.128 * Math.sin(radians(argument))
    + 0.280 * Math.sin(radians(moonAnomaly + argument))
    + 0.277 * Math.sin(radians(moonAnomaly - argument))
    + 0.173 * Math.sin(radians(2 * elongation - argument))
    + 0.055 * Math.sin(radians(2 * elongation + argument));

  return {
    longitude: degrees(longitude),
    latitude,
    argumentOfLatitude: degrees(argument)
  };
}

export function lunarDeclination(date: Date): number {
  const t = julianCenturies(date);
  const obliquity = 23.439291 - 0.0130042 * t;
  const { longitude, latitude } = lunarCoordinates(date);
  const sinDeclination = Math.sin(radians(latitude)) * Math.cos(radians(obliquity))
    + Math.cos(radians(latitude)) * Math.sin(radians(obliquity)) * Math.sin(radians(longitude));
  return Math.asin(sinDeclination) * 180 / Math.PI;
}

export function lunarTrend(date: Date): LunarTrend {
  const delta = lunarDeclination(new Date(date.getTime() + 3600000)) - lunarDeclination(new Date(date.getTime() - 3600000));
  if (Math.abs(delta) < 0.002) return 'neutro';
  return delta > 0 ? 'ascendente' : 'descendente';
}

function nodeInfo(date: Date): { nearestNode: 'ascendente' | 'descendente'; distance: number } {
  const argument = lunarCoordinates(date).argumentOfLatitude;
  const toAscending = Math.min(argument, 360 - argument);
  const toDescending = Math.abs(argument - 180);
  return toAscending <= toDescending
    ? { nearestNode: 'ascendente', distance: toAscending }
    : { nearestNode: 'descendente', distance: toDescending };
}

function eclipseAlertFor(info: LunarInfo, nodeDistance: number): EclipseAlert | null {
  if (nodeDistance > 18) return null;
  const nearNew = info.fraction < 0.035 || info.fraction > 0.965;
  const nearFull = Math.abs(info.fraction - 0.5) < 0.035;
  if (!nearNew && !nearFull) return null;
  const kind = nearNew ? 'solar' : 'lunar';
  return {
    kind,
    date: info.date,
    severity: 'warning',
    nodeDistanceDegrees: nodeDistance,
    message: `Possível eclipse ${kind === 'solar' ? 'solar' : 'lunar'} aproximado: lua ${nearNew ? 'nova' : 'cheia'} a ${nodeDistance.toFixed(1)}° do nodo.`
  };
}

export function lunarAstronomy(date: Date = new Date(), rules: Partial<LunarRules> = DEFAULT_LUNAR_RULES): LunarAstronomy {
  const effectiveRules = normaliseLunarRules(rules);
  const info = lunarInfo(date);
  const trend = lunarTrend(date);
  const { nearestNode, distance } = nodeInfo(date);
  const distanceNew = Math.min(info.ageDays, SYNODIC_MONTH - info.ageDays);
  const distanceFull = Math.abs(info.ageDays - SYNODIC_MONTH / 2);
  const margin = effectiveRules.marginDaysAroundSyzygy;
  const marginActive = margin > 0 && (distanceNew <= margin || distanceFull <= margin);
  const turning = trend === 'neutro';
  const neutralReason = marginActive
    ? `Margem de ${margin} dia(s) em torno da lua nova/cheia.`
    : turning
      ? 'Lua próxima do extremo de declinação (mudança de tendência).'
      : null;
  return {
    ...info,
    rules: effectiveRules,
    trend,
    declinationDegrees: lunarDeclination(date),
    nodeDistanceDegrees: distance,
    nearestNode,
    neutralWindow: Boolean(neutralReason),
    neutralReason,
    eclipseAlert: eclipseAlertFor(info, distance)
  };
}

export function lunarWorkWindow(info: LunarInfo | LunarAstronomy, rules: Partial<LunarRules> = DEFAULT_LUNAR_RULES): LunarWorkWindow {
  const effectiveRules = normaliseLunarRules(rules);
  const work = PHASE_WORK[effectiveRules.tradition][info.phase.group];
  const favor = new Set(work.favor);
  const avoid = new Set(work.avoid);
  const astronomy = 'trend' in info ? info as LunarAstronomy : null;

  if (astronomy?.trend === 'ascendente') {
    favor.add('Semear e transplantar');
    avoid.add('Poda drástica');
  } else if (astronomy?.trend === 'descendente') {
    favor.add('Podar e trabalhar raízes');
    avoid.add('Transplante de folhosas');
  }
  if (astronomy?.neutralWindow) {
    favor.add('Observar');
    avoid.add('Decisões sensíveis');
  }
  if (astronomy?.eclipseAlert) avoid.add('Trabalho delicado em estufa');

  const trendText = astronomy
    ? astronomy.trend === 'ascendente'
      ? ' Lua ascendente: favorece partes aéreas.'
      : astronomy.trend === 'descendente'
        ? ' Lua descendente: favorece raízes e poda.'
        : ' Lua em mudança de tendência.'
    : '';
  return {
    favor: [...favor],
    avoid: [...avoid],
    summary: `${work.summary}${trendText}${astronomy?.neutralReason ? ` ${astronomy.neutralReason}` : ''}`
  };
}

export function synodicMonth(): number {
  return SYNODIC_MONTH;
}

export function referenceNewMoon(): Date {
  return new Date(REFERENCE_NEW_MOON);
}
