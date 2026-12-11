export type KeypadStyle = 'designer' | 'architectural';

export type DeviceFamily = 'sunnata' | 'maestro' | 'seetouch';

export type SeeTouchConfigCode =
  | 'W3BS'
  | 'W3BSRL'
  | 'W3S'
  | 'W4BS'
  | 'W4S'
  | 'W5B'
  | 'W5BRL'
  | 'W6B'
  | 'W6BRL';

export type SunnataDeviceCode = 'RRST-PRO-N' | 'RRST-8ANS' | 'RRST-ANF';
export type MaestroDeviceCode = 'RRD-PRO' | 'RRD-8ANS' | 'RRD-2ANF';

export type DeviceCode =
  | SunnataDeviceCode
  | MaestroDeviceCode
  | SeeTouchConfigCode;

/** Backwards-compatible alias for seeTouch configuration codes */
export type ConfigCode = SeeTouchConfigCode;

export interface ButtonSlotSpec {
  id: string;
  /** Center Y position in mm within the keypad opening (0 = vertical center, +Y = up) */
  centerY: number;
  /** Button height in mm */
  height: number;
  /** Default engraving label */
  defaultLabel: string;
  /** Whether this button is initially lit with its green status LED */
  defaultActive?: boolean;
  /** True for the Raise/Lower dimming split rocker at bottom */
  isRaiseLower?: boolean;
}

export interface DeviceSpec {
  code: DeviceCode;
  family: DeviceFamily;
  name: string;
  shortName: string;
  /** Control role for non-keypad devices */
  controlKind: 'dimmer' | 'switch' | 'fan' | 'keypad';
  description: string;
  /** Only populated for seeTouch keypads */
  buttonCount?: number;
  hasRaiseLower?: boolean;
  isSceneGroup?: boolean;
  slots?: ButtonSlotSpec[];
}

export interface KeypadConfiguration extends DeviceSpec {
  code: SeeTouchConfigCode;
  family: 'seetouch';
  controlKind: 'keypad';
  buttonCount: number;
  hasRaiseLower: boolean;
  isSceneGroup: boolean;
  slots: ButtonSlotSpec[];
}

function buildUniformSlots(
  count: number,
  hasRaiseLower: boolean,
  labels: string[],
  options: {
    bayHeight?: number;
    gap?: number;
    rlGap?: number;
    rlHeight?: number;
    buttonHeight?: number;
  } = {}
): ButtonSlotSpec[] {
  const bayHeight = options.bayHeight ?? 62.2;
  const gap = options.gap ?? 0.68;
  const rlHeight = options.rlHeight ?? 8.2;
  const rlGap = options.rlGap ?? 0.95;

  let btnHeight = options.buttonHeight;
  if (!btnHeight) {
    if (hasRaiseLower) {
      const remaining = bayHeight - rlHeight - rlGap - (count - 1) * gap;
      btnHeight = remaining / count;
    } else {
      const remaining = bayHeight - (count - 1) * gap;
      btnHeight = remaining / count;
    }
  }

  const totalStack =
    count * btnHeight +
    (count - 1) * gap +
    (hasRaiseLower ? rlGap + rlHeight : 0);

  let cursorY = totalStack / 2;
  const slots: ButtonSlotSpec[] = [];

  for (let i = 0; i < count; i++) {
    const centerY = cursorY - btnHeight / 2;
    slots.push({
      id: `btn-${i + 1}`,
      centerY,
      height: btnHeight,
      defaultLabel: labels[i] ?? `Scene ${i + 1}`,
      defaultActive: i === 0,
    });
    cursorY -= btnHeight + (i < count - 1 ? gap : 0);
  }

  if (hasRaiseLower) {
    cursorY -= rlGap;
    slots.push({
      id: 'raise-lower',
      centerY: cursorY - rlHeight / 2,
      height: rlHeight,
      defaultLabel: 'Raise / Lower',
      isRaiseLower: true,
    });
  }

  return slots;
}

function buildSceneOffSlots(
  sceneCount: 3 | 4,
  labels: string[]
): ButtonSlotSpec[] {
  const bayHeight = 62.2;
  const tightGap = 0.68;
  const rlGap = 0.95;
  const dividerGap = sceneCount === 3 ? 7.6 : 4.4;
  const rlHeight = sceneCount === 3 ? 8.5 : 8.0;
  const btnHeight =
    (bayHeight -
      rlHeight -
      rlGap -
      dividerGap -
      (sceneCount - 1) * tightGap) /
    (sceneCount + 1);

  let cursorY = bayHeight / 2;
  const slots: ButtonSlotSpec[] = [];

  for (let i = 0; i < sceneCount; i++) {
    slots.push({
      id: `btn-${i + 1}`,
      centerY: cursorY - btnHeight / 2,
      height: btnHeight,
      defaultLabel: labels[i] ?? `Scene ${i + 1}`,
      defaultActive: i === 0,
    });
    cursorY -= btnHeight + (i < sceneCount - 1 ? tightGap : 0);
  }

  cursorY -= dividerGap;
  slots.push({
    id: `btn-${sceneCount + 1}`,
    centerY: cursorY - btnHeight / 2,
    height: btnHeight,
    defaultLabel: labels[sceneCount] ?? 'Off',
    defaultActive: false,
  });
  cursorY -= btnHeight + rlGap;

  slots.push({
    id: 'raise-lower',
    centerY: cursorY - rlHeight / 2,
    height: rlHeight,
    defaultLabel: 'Raise / Lower',
    isRaiseLower: true,
  });

  return slots;
}

/** RadioRA 3 Sunnata standalone switches, dimmers, and fan controls */
export const SUNNATA_DEVICES: DeviceSpec[] = [
  {
    code: 'RRST-PRO-N',
    family: 'sunnata',
    controlKind: 'dimmer',
    name: 'Sunnata PRO Dimmer',
    shortName: 'Dimmer',
    description:
      'RadioRA 3 touch dimmer with decorator paddle and swipeable white LED light bar (neutral required).',
  },
  {
    code: 'RRST-8ANS',
    family: 'sunnata',
    controlKind: 'switch',
    name: 'Sunnata Electronic Switch',
    shortName: 'Switch',
    description:
      'RadioRA 3 on/off paddle switch with soft-glow white locator light bar (neutral required).',
  },
  {
    code: 'RRST-ANF',
    family: 'sunnata',
    controlKind: 'fan',
    name: 'Sunnata Fan Control',
    shortName: 'Fan',
    description:
      'RadioRA 3 4-speed AC ceiling fan control with 4-segment white touch light bar.',
  },
];

/** RadioRA 2 (and RA3 backwards-compatible) Maestro switches, dimmers, and fan controls */
export const MAESTRO_DEVICES: DeviceSpec[] = [
  {
    code: 'RRD-PRO',
    family: 'maestro',
    controlKind: 'dimmer',
    name: 'Maestro PRO Dimmer',
    shortName: 'Dimmer',
    description:
      'RadioRA 2 / RA3 tap dimmer with 7 green level LEDs on left and narrow vertical rocker on right.',
  },
  {
    code: 'RRD-8ANS',
    family: 'maestro',
    controlKind: 'switch',
    name: 'Maestro Electronic Switch',
    shortName: 'Switch',
    description:
      'RadioRA 2 / RA3 silent electronic on/off tap switch with single green status LED.',
  },
  {
    code: 'RRD-2ANF',
    family: 'maestro',
    controlKind: 'fan',
    name: 'Maestro Fan Control',
    shortName: 'Fan',
    description:
      'RadioRA 2 / RA3 4-speed AC ceiling fan control with green LED indicator bar and speed rocker.',
  },
];

/** Official Lutron seeTouch 3–6 button wall keypad layouts */
export const KEYPAD_CONFIGURATIONS: KeypadConfiguration[] = [
  {
    code: 'W3BS',
    family: 'seetouch',
    controlKind: 'keypad',
    name: '3-Button Spaced',
    shortName: '3-Btn',
    buttonCount: 3,
    hasRaiseLower: false,
    isSceneGroup: false,
    description: '3 extra-large generously spaced buttons without dimming rocker.',
    slots: buildUniformSlots(3, false, ['Welcome', 'Evening', 'All Off'], {
      buttonHeight: 14.0,
      gap: 5.4,
    }),
  },
  {
    code: 'W3BSRL',
    family: 'seetouch',
    controlKind: 'keypad',
    name: '3-Button w/ Raise/Lower',
    shortName: '3-Btn R/L',
    buttonCount: 3,
    hasRaiseLower: true,
    isSceneGroup: false,
    description: '3 large spaced buttons paired with bottom Raise/Lower dimming rocker.',
    slots: buildUniformSlots(3, true, ['Bright', 'Relax', 'All Off'], {
      buttonHeight: 12.2,
      gap: 4.1,
      rlGap: 5.2,
      rlHeight: 8.6,
    }),
  },
  {
    code: 'W3S',
    family: 'seetouch',
    controlKind: 'keypad',
    name: '3-Scene + Off w/ Raise/Lower',
    shortName: '3-Scene R/L',
    buttonCount: 4,
    hasRaiseLower: true,
    isSceneGroup: true,
    description: '3 grouped scene buttons, bezel divider, dedicated Off button, and Raise/Lower.',
    slots: buildSceneOffSlots(3, ['Daytime', 'Entertain', 'Dine', 'Off']),
  },
  {
    code: 'W4BS',
    family: 'seetouch',
    controlKind: 'keypad',
    name: '4-Button Spaced',
    shortName: '4-Btn',
    buttonCount: 4,
    hasRaiseLower: false,
    isSceneGroup: false,
    description: '4 large evenly spaced buttons across the full opening.',
    slots: buildUniformSlots(4, false, ['Bright', 'Cook', 'Dine', 'All Off'], {
      buttonHeight: 12.2,
      gap: 3.6,
    }),
  },
  {
    code: 'W4S',
    family: 'seetouch',
    controlKind: 'keypad',
    name: '4-Scene + Off w/ Raise/Lower',
    shortName: '4-Scene R/L',
    buttonCount: 5,
    hasRaiseLower: true,
    isSceneGroup: true,
    description: 'Classic 4 grouped scene buttons, bezel divider, dedicated Off button, and Raise/Lower.',
    slots: buildSceneOffSlots(4, ['Welcome', 'Entertain', 'Relax', 'Night', 'Off']),
  },
  {
    code: 'W5B',
    family: 'seetouch',
    controlKind: 'keypad',
    name: '5-Button',
    shortName: '5-Btn',
    buttonCount: 5,
    hasRaiseLower: false,
    isSceneGroup: false,
    description: '5 full-width stacked buttons without dimming rocker.',
    slots: buildUniformSlots(
      5,
      false,
      ['Bright', 'Cooking', 'Dining', 'Evening', 'All Off'],
      { gap: 0.72 }
    ),
  },
  {
    code: 'W5BRL',
    family: 'seetouch',
    controlKind: 'keypad',
    name: '5-Button w/ Raise/Lower',
    shortName: '5-Btn R/L',
    buttonCount: 5,
    hasRaiseLower: true,
    isSceneGroup: false,
    description: 'Most popular seeTouch layout: 5 stacked buttons + bottom Raise/Lower rocker.',
    slots: buildUniformSlots(
      5,
      true,
      ['Welcome', 'Entertain', 'Relax', 'Pathway', 'All Off'],
      { gap: 0.68, rlGap: 0.95, rlHeight: 8.4 }
    ),
  },
  {
    code: 'W6B',
    family: 'seetouch',
    controlKind: 'keypad',
    name: '6-Button',
    shortName: '6-Btn',
    buttonCount: 6,
    hasRaiseLower: false,
    isSceneGroup: false,
    description: '6 full-width stacked buttons without dimming rocker.',
    slots: buildUniformSlots(
      6,
      false,
      ['Kitchen', 'Island', 'Dining', 'Living', 'Patio', 'All Off'],
      { gap: 0.66 }
    ),
  },
  {
    code: 'W6BRL',
    family: 'seetouch',
    controlKind: 'keypad',
    name: '6-Button w/ Raise/Lower',
    shortName: '6-Btn R/L',
    buttonCount: 6,
    hasRaiseLower: true,
    isSceneGroup: false,
    description: 'Maximum density seeTouch layout: 6 buttons + bottom Raise/Lower rocker.',
    slots: buildUniformSlots(
      6,
      true,
      ['Bright', 'Entertain', 'Dine', 'Movie', 'Night', 'All Off'],
      { gap: 0.62, rlGap: 0.85, rlHeight: 8.1 }
    ),
  },
];

/** Unified list: Sunnata & Maestro local controls first, followed by seeTouch keypads */
export const ALL_DEVICES: DeviceSpec[] = [
  ...SUNNATA_DEVICES,
  ...MAESTRO_DEVICES,
  ...KEYPAD_CONFIGURATIONS,
];

export function getDeviceSpec(code: DeviceCode): DeviceSpec {
  return (
    ALL_DEVICES.find((d) => d.code === code) ?? KEYPAD_CONFIGURATIONS[6]
  );
}

export function isSeeTouchSpec(spec: DeviceSpec): spec is KeypadConfiguration {
  return spec.family === 'seetouch';
}

export function getConfiguration(code: ConfigCode): KeypadConfiguration {
  return (
    KEYPAD_CONFIGURATIONS.find((c) => c.code === code) ??
    KEYPAD_CONFIGURATIONS[6]
  );
}

export function getWallplateDimensionsLabel(
  style: KeypadStyle,
  gangCount: 1 | 2 | 3 | 4
): string {
  if (style === 'architectural') {
    const widths = ['2 3/4"', '4 9/16"', '6 3/8"', '8 3/16"'];
    return `Architectural 4 9/16" × ${widths[gangCount - 1]}`;
  }
  const widths = ['2 15/16"', '4 3/4"', '6 9/16"', '8 3/8"'];
  return `Designer 4 11/16" × ${widths[gangCount - 1]}`;
}

export interface RoomLabelPreset {
  id: string;
  name: string;
  labels: string[];
}

export const ROOM_LABEL_PRESETS: RoomLabelPreset[] = [
  {
    id: 'living',
    name: 'Living Room',
    labels: ['Welcome', 'Entertain', 'Relax', 'Reading', 'Pathway', 'All Off'],
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    labels: ['Bright', 'Cooking', 'Island', 'Dining', 'Nightlight', 'All Off'],
  },
  {
    id: 'primary',
    name: 'Primary Suite',
    labels: ['Morning', 'Evening', 'Bedside', 'Shades', 'Goodnight', 'All Off'],
  },
  {
    id: 'theater',
    name: 'Media Room',
    labels: ['Full On', 'Lounge', 'Movie', 'Intermission', 'Sconces', 'All Off'],
  },
  {
    id: 'entry',
    name: 'Foyer / Entry',
    labels: ['Home', 'Guests', 'Exterior', 'Landscape', 'Away', 'All Off'],
  },
];
