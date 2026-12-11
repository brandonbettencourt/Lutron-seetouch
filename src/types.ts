import {
  ALL_DEVICES,
  getDeviceSpec,
  isSeeTouchSpec,
  type DeviceCode,
  type KeypadStyle,
} from './data/configurations';
import type { LutronFinish } from './data/colors';

export type TextAlignment = 'left' | 'center' | 'right';
export type TextCasing = 'as-typed' | 'title' | 'upper';
export type CameraPresetId = 'hero' | 'front' | 'side' | 'macro';
export type WallpaperRepeatMode = 'tile' | 'mirror';
export type GangCount = 1 | 2 | 3 | 4;

export interface WallpaperState {
  imageUrl: string | null;
  fileName: string;
  repeatWidthInches: number;
  repeatMode: WallpaperRepeatMode;
  naturalAspect: number;
}

/** Per-gang device configuration & interactive state */
export interface GangSlotState {
  deviceCode: DeviceCode;
  /** Engraving labels for seeTouch keypads (up to 6 buttons) */
  labels: string[];
  /** Active green status LED states for seeTouch keypads */
  activeLeds: boolean[];
  /** On/Off power state for Sunnata / Maestro dimmers, switches, and fan controls */
  isOn: boolean;
  /** Dimmer level (0..100) or Fan speed step (1..4 mapped to 25/50/75/100) */
  level: number;
}

export interface MockupState {
  style: KeypadStyle;
  gangCount: GangCount;
  /** Currently focused gang slot in the Inspector (0..gangCount-1) */
  selectedGangIndex: number;
  /** Always holds 4 slots so switching gang count down and back preserves configurations */
  gangs: GangSlotState[];
  finishId: string;
  textAlignment: TextAlignment;
  textCasing: TextCasing;
  roomLight: number;
  backlight: number;
  wallPresetId: string;
  wallColor: string;
  wallpaper: WallpaperState;
}

export function createDefaultGangSlot(
  deviceCode: DeviceCode,
  gangIndex: number = 0
): GangSlotState {
  const spec = getDeviceSpec(deviceCode);
  if (isSeeTouchSpec(spec)) {
    const mainSlots = spec.slots.filter((s) => !s.isRaiseLower);
    return {
      deviceCode,
      labels: mainSlots.map((s) => s.defaultLabel),
      activeLeds: mainSlots.map((s) => Boolean(s.defaultActive)),
      isOn: true,
      level: 75,
    };
  }
  return {
    deviceCode,
    labels: ['Welcome', 'Entertain', 'Relax', 'Pathway', 'All Off'],
    activeLeds: [true, false, false, false, false],
    isOn: true,
    level:
      spec.controlKind === 'fan'
        ? 75
        : gangIndex % 2 === 0
          ? 75
          : 55,
  };
}

export function formatEngravingText(
  raw: string,
  casing: TextCasing
): string {
  const trimmed = raw.slice(0, 18);
  if (casing === 'upper') return trimmed.toUpperCase();
  if (casing === 'title') {
    return trimmed.replace(
      /\w\S*/g,
      (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    );
  }
  return trimmed;
}

export function getDeviceSku(
  style: KeypadStyle,
  deviceCode: DeviceCode,
  finish: LutronFinish
): string {
  const spec = getDeviceSpec(deviceCode);
  if (spec.family === 'sunnata') {
    const code = finish.sunnataCode ?? finish.code;
    return `${deviceCode}-${code}`;
  }
  if (spec.family === 'maestro') {
    return `${deviceCode}-${finish.code}`;
  }
  if (style === 'architectural') {
    return `HQWA-${deviceCode}N-${finish.code}`;
  }
  return `HQRD-${deviceCode}-${finish.code}`;
}

export function getWallplateSku(
  style: KeypadStyle,
  gangCount: GangCount,
  finish: LutronFinish
): string {
  if (style === 'architectural') {
    return `NT-${gangCount}-${finish.code}`;
  }
  if (finish.category === 'satin') {
    return `SC-${gangCount}-${finish.sunnataCode ?? finish.code}`;
  }
  return `CW-${gangCount}-${finish.code}`;
}

export function encodeStateToHash(state: MockupState): string {
  const params = new URLSearchParams();
  params.set('s', state.style);
  params.set('g', String(state.gangCount));
  params.set('f', state.finishId);
  const activeGangs = state.gangs.slice(0, state.gangCount);
  params.set('d', activeGangs.map((g) => g.deviceCode).join(','));

  // Encode labels & LEDs for any seeTouch gangs
  activeGangs.forEach((gang, idx) => {
    const spec = getDeviceSpec(gang.deviceCode);
    if (isSeeTouchSpec(spec)) {
      params.set(`l${idx}`, gang.labels.join('|'));
      params.set(
        `led${idx}`,
        gang.activeLeds.map((b) => (b ? '1' : '0')).join('')
      );
    } else {
      params.set(`lv${idx}`, `${gang.isOn ? 1 : 0}:${Math.round(gang.level)}`);
    }
  });

  params.set('a', state.textAlignment);
  params.set('tc', state.textCasing);
  params.set('rl', String(Math.round(state.roomLight)));
  params.set('bl', String(Math.round(state.backlight)));
  params.set('wp', state.wallPresetId);
  params.set('wc', state.wallColor.replace('#', ''));
  return `#${params.toString()}`;
}

const VALID_CODES = new Set<string>(ALL_DEVICES.map((d) => d.code));

export function decodeStateFromHash(
  hash: string,
  fallback: MockupState
): MockupState {
  if (!hash || hash.length < 2) return fallback;
  try {
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const style = params.get('s');
    const finishId = params.get('f');
    const gangRaw = params.get('g');
    const parsedGangs = Number(gangRaw);
    const gangCount: GangCount =
      parsedGangs >= 1 && parsedGangs <= 4
        ? (parsedGangs as GangCount)
        : fallback.gangCount;

    const gangs: GangSlotState[] = fallback.gangs.map((g) => ({
      ...g,
      labels: [...g.labels],
      activeLeds: [...g.activeLeds],
    }));

    // Support both new multi-gang `d=` and legacy single-gang `c=` URLs
    const devicesRaw = params.get('d');
    const legacyCode = params.get('c');

    if (devicesRaw) {
      const codes = devicesRaw.split(',');
      for (let i = 0; i < Math.min(4, codes.length); i++) {
        const code = codes[i];
        if (VALID_CODES.has(code)) {
          const baseSlot = createDefaultGangSlot(code as DeviceCode, i);
          const lRaw = params.get(`l${i}`);
          const ledRaw = params.get(`led${i}`);
          const lvRaw = params.get(`lv${i}`);
          if (lRaw) baseSlot.labels = lRaw.split('|');
          if (ledRaw) baseSlot.activeLeds = ledRaw.split('').map((c) => c === '1');
          if (lvRaw) {
            const [onPart, lvlPart] = lvRaw.split(':');
            baseSlot.isOn = onPart === '1';
            const n = Number(lvlPart);
            if (!Number.isNaN(n)) baseSlot.level = Math.max(0, Math.min(100, n));
          }
          gangs[i] = baseSlot;
        }
      }
    } else if (legacyCode && VALID_CODES.has(legacyCode)) {
      const baseSlot = createDefaultGangSlot(legacyCode as DeviceCode, 0);
      const lRaw = params.get('l');
      const ledRaw = params.get('led');
      if (lRaw) baseSlot.labels = lRaw.split('|');
      if (ledRaw) baseSlot.activeLeds = ledRaw.split('').map((c) => c === '1');
      gangs[0] = baseSlot;
    }

    const align = params.get('a');
    const casing = params.get('tc');
    const rl = params.get('rl');
    const bl = params.get('bl');
    const wp = params.get('wp');
    const wc = params.get('wc');

    return {
      ...fallback,
      style:
        style === 'designer' || style === 'architectural'
          ? style
          : fallback.style,
      gangCount,
      selectedGangIndex: 0,
      gangs,
      finishId: finishId || fallback.finishId,
      textAlignment:
        align === 'left' || align === 'center' || align === 'right'
          ? align
          : fallback.textAlignment,
      textCasing:
        casing === 'as-typed' || casing === 'title' || casing === 'upper'
          ? casing
          : fallback.textCasing,
      roomLight:
        rl !== null && !Number.isNaN(Number(rl))
          ? Number(rl)
          : fallback.roomLight,
      backlight:
        bl !== null && !Number.isNaN(Number(bl))
          ? Number(bl)
          : fallback.backlight,
      wallPresetId: wp || fallback.wallPresetId,
      wallColor:
        wc && /^[0-9a-fA-F]{6}$/.test(wc) ? `#${wc}` : fallback.wallColor,
    };
  } catch {
    return fallback;
  }
}
