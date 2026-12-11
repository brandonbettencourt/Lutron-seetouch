import {
  isSeeTouchSpec,
  type DeviceSpec,
  type KeypadStyle,
} from '../data/configurations';

interface KeypadSchematicProps {
  device: DeviceSpec;
  style: KeypadStyle;
  active: boolean;
}

/**
 * Minimal architectural SVG schematic depicting RadioRA 3 Sunnata controls,
 * RadioRA 2 Maestro controls, and Lutron seeTouch keypad button layouts.
 */
export function KeypadSchematic({
  device,
  style,
  active,
}: KeypadSchematicProps) {
  const effectiveStyle = device.family === 'seetouch' ? style : 'designer';
  const plateW = effectiveStyle === 'designer' ? 44 : 42;
  const plateH = 68;
  const plateX = (52 - plateW) / 2;
  const plateRx = effectiveStyle === 'designer' ? 3 : 0.8;

  const bayH = 62.6;
  const svgOpenTop = 11;
  const svgOpenH = 46;
  const scale = svgOpenH / bayH;
  const toSvgY = (mmY: number) => svgOpenTop + (bayH / 2 - mmY) * scale;

  const strokeColor = active
    ? 'rgba(56,217,104,0.68)'
    : 'rgba(255,255,255,0.22)';
  const plateFill = active
    ? 'rgba(255,255,255,0.085)'
    : 'rgba(255,255,255,0.035)';

  return (
    <svg
      width="42"
      height="56"
      viewBox="0 0 52 68"
      fill="none"
      aria-hidden="true"
    >
      {/* Wallplate outer frame */}
      <rect
        x={plateX}
        y="1"
        width={plateW}
        height={plateH - 2}
        rx={plateRx}
        fill={plateFill}
        stroke={strokeColor}
        strokeWidth="1.2"
      />
      {/* Inner decorator opening */}
      <rect
        x="14"
        y="10"
        width="24"
        height="48"
        rx="1.2"
        fill="rgba(0,0,0,0.45)"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="0.8"
      />

      {/* SUNNATA (RA3): Sculpted paddle + right vertical white LED light bar */}
      {device.family === 'sunnata' && (
        <g>
          {/* Main decorator rocker paddle */}
          <rect
            x="15.8"
            y="12"
            width="16.2"
            height="42.5"
            rx="1.1"
            fill={active ? '#e6ebe7' : '#9ca2ad'}
          />
          {/* Subtle vertical contour shadow on paddle */}
          <rect
            x="16.4"
            y="12.5"
            width="15"
            height="19"
            rx="0.8"
            fill="rgba(255,255,255,0.12)"
          />
          {/* Right vertical frosted-white touch light bar */}
          {device.controlKind === 'switch' ? (
            <rect
              x="33.4"
              y="12.5"
              width="2.8"
              height="41.5"
              rx="1.1"
              fill={active ? '#f5f9ff' : '#cfd8e6'}
            />
          ) : device.controlKind === 'fan' ? (
            [0, 1, 2, 3].map((step) => {
              const segH = 8.8;
              const y = 12.6 + step * (segH + 2.0);
              const lit = step >= 1;
              return (
                <rect
                  key={step}
                  x="33.4"
                  y={y}
                  width="2.8"
                  height={segH}
                  rx="0.9"
                  fill={
                    lit
                      ? active
                        ? '#f6faff'
                        : '#d5deeb'
                      : 'rgba(255,255,255,0.2)'
                  }
                />
              );
            })
          ) : (
            <g>
              {/* Dimmer unlit upper lightbar track */}
              <rect
                x="33.4"
                y="12.5"
                width="2.8"
                height="41.5"
                rx="1.1"
                fill="rgba(255,255,255,0.18)"
              />
              {/* Lit lower white dimmer fill */}
              <rect
                x="33.4"
                y="24"
                width="2.8"
                height="30"
                rx="1.1"
                fill={active ? '#f6faff' : '#d5deeb'}
              />
              {/* Bright active level dot */}
              <rect
                x="33.2"
                y="22.8"
                width="3.2"
                height="3.2"
                rx="1.2"
                fill="#ffffff"
              />
            </g>
          )}
          {/* Bottom FASS tab */}
          <rect
            x="22"
            y="55.6"
            width="8"
            height="1.3"
            rx="0.5"
            fill="rgba(255,255,255,0.28)"
          />
        </g>
      )}

      {/* MAESTRO (RA2/RA3): Left green LED column + flat tap paddle + right rocker */}
      {device.family === 'maestro' && (
        <g>
          {/* Left status LED column (7 LEDs for Dimmer/Fan, 1 LED for Switch) */}
          {device.controlKind === 'switch' ? (
            <rect
              x="15.7"
              y="32"
              width="1.6"
              height="3.2"
              rx="0.7"
              fill={active ? '#38d968' : '#2fb858'}
            />
          ) : (
            [0, 1, 2, 3, 4, 5, 6].map((idx) => {
              const y = 21 + idx * 3.8;
              const isPeak = idx === 2;
              const isBelow = idx > 2;
              return (
                <rect
                  key={idx}
                  x="15.7"
                  y={y}
                  width="1.5"
                  height="2.1"
                  rx="0.6"
                  fill={
                    isPeak
                      ? '#38d968'
                      : isBelow
                        ? 'rgba(56,217,104,0.45)'
                        : 'rgba(255,255,255,0.2)'
                  }
                />
              );
            })
          )}

          {/* Main flat tap switch paddle */}
          <rect
            x="18.6"
            y="13"
            width={device.controlKind === 'switch' ? '17.4' : '12.6'}
            height="40.5"
            rx="1.1"
            fill={active ? '#e6ebe7' : '#9ca2ad'}
          />

          {/* Slender right vertical dimming / fan-speed rocker */}
          {device.controlKind !== 'switch' && (
            <rect
              x="32.8"
              y="19.5"
              width="3.3"
              height="27.5"
              rx="1.0"
              fill={active ? '#c8d1cc' : '#7f8692'}
            />
          )}

          {/* Bottom FASS tab */}
          <rect
            x="22"
            y="55.6"
            width="8"
            height="1.3"
            rx="0.5"
            fill="rgba(255,255,255,0.28)"
          />
        </g>
      )}

      {/* SEETOUCH KEYPAD: Button rows + left green LEDs + Raise/Lower split */}
      {isSeeTouchSpec(device) &&
        device.slots.map((slot) => {
          const yTop = toSvgY(slot.centerY + slot.height / 2);
          const h = Math.max(2.5, slot.height * scale - 0.5);

          if (slot.isRaiseLower) {
            return (
              <g key={slot.id}>
                <rect
                  x="15.8"
                  y={yTop}
                  width="9.7"
                  height={h}
                  rx="0.8"
                  fill={active ? '#c8d1cc' : '#8a909b'}
                />
                <rect
                  x="26.5"
                  y={yTop}
                  width="9.7"
                  height={h}
                  rx="0.8"
                  fill={active ? '#c8d1cc' : '#8a909b'}
                />
              </g>
            );
          }

          return (
            <g key={slot.id}>
              <rect
                x="15.8"
                y={yTop}
                width="20.4"
                height={h}
                rx="0.9"
                fill={active ? '#e6ebe7' : '#9ca2ad'}
              />
              <rect
                x="17.3"
                y={yTop + h * 0.28}
                width="1.4"
                height={Math.max(1.4, h * 0.44)}
                rx="0.6"
                fill={active && slot.defaultActive ? '#38d968' : '#2a2f36'}
              />
            </g>
          );
        })}
    </svg>
  );
}
