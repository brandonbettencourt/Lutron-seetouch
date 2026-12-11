import { useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Grid2x2,
  ImagePlus,
  LampCeiling,
  Palette,
  PanelRightClose,
  Power,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  KEYPAD_CONFIGURATIONS,
  MAESTRO_DEVICES,
  ROOM_LABEL_PRESETS,
  SUNNATA_DEVICES,
  getDeviceSpec,
  getWallplateDimensionsLabel,
  isSeeTouchSpec,
  type DeviceCode,
  type DeviceFamily,
  type KeypadStyle,
} from '../data/configurations';
import {
  FINISH_CATEGORIES,
  WALL_COLOR_SWATCHES,
  WALL_PRESETS,
  getCompatibleFinishes,
  getDisplayFinishCode,
  getFinishById,
  supportsArchitecturalStyle,
  type FinishCategory,
} from '../data/colors';
import type {
  GangCount,
  MockupState,
  TextAlignment,
  TextCasing,
  WallpaperRepeatMode,
} from '../types';
import { KeypadSchematic } from './KeypadSchematic';

type InspectorTab = 'layout' | 'finish' | 'controls' | 'studio';

interface ControlPanelProps {
  state: MockupState;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onChangeGangCount: (count: GangCount) => void;
  onSelectGang: (gangIndex: number) => void;
  onChangeStyle: (style: KeypadStyle) => void;
  onChangeGangDevice: (gangIndex: number, code: DeviceCode) => void;
  onChangeFinish: (finishId: string) => void;
  onChangeLabel: (gangIndex: number, btnIndex: number, value: string) => void;
  onApplyRoomPreset: (gangIndex: number, labels: string[]) => void;
  onToggleLed: (gangIndex: number, btnIndex: number) => void;
  onToggleDevicePower: (gangIndex: number, nextOn?: boolean) => void;
  onChangeDeviceLevel: (gangIndex: number, level: number) => void;
  onChangeAlignment: (align: TextAlignment) => void;
  onChangeCasing: (casing: TextCasing) => void;
  onChangeRoomLight: (val: number) => void;
  onChangeBacklight: (val: number) => void;
  onSelectWallPreset: (presetId: string, color: string) => void;
  onChangeWallColor: (color: string) => void;
  onUploadWallpaper: (file: File) => void;
  onClearWallpaper: () => void;
  onChangeWallpaperScale: (repeatWidthInches: number) => void;
  onChangeWallpaperRepeatMode: (mode: WallpaperRepeatMode) => void;
}

const FAMILY_LABELS: Record<DeviceFamily, string> = {
  sunnata: 'Sunnata',
  maestro: 'Maestro',
  seetouch: 'seeTouch',
};

const FAN_SPEEDS = [
  { label: 'Low', level: 25 },
  { label: 'Med', level: 50 },
  { label: 'Med-Hi', level: 75 },
  { label: 'High', level: 100 },
] as const;

export function ControlPanel({
  state,
  collapsed,
  onToggleCollapse,
  onChangeGangCount,
  onSelectGang,
  onChangeStyle,
  onChangeGangDevice,
  onChangeFinish,
  onChangeLabel,
  onApplyRoomPreset,
  onToggleLed,
  onToggleDevicePower,
  onChangeDeviceLevel,
  onChangeAlignment,
  onChangeCasing,
  onChangeRoomLight,
  onChangeBacklight,
  onSelectWallPreset,
  onChangeWallColor,
  onUploadWallpaper,
  onClearWallpaper,
  onChangeWallpaperScale,
  onChangeWallpaperRepeatMode,
}: ControlPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('layout');
  const [isDraggingWallpaper, setIsDraggingWallpaper] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeGangs = state.gangs.slice(0, state.gangCount);
  const focusedGangIdx = Math.min(state.selectedGangIndex, state.gangCount - 1);
  const focusedGang = activeGangs[focusedGangIdx];
  const focusedSpec = getDeviceSpec(focusedGang.deviceCode);
  const currentFinish = getFinishById(state.finishId);

  const activeFamilies = useMemo(
    () =>
      Array.from(
        new Set(
          state.gangs
            .slice(0, state.gangCount)
            .map((g) => getDeviceSpec(g.deviceCode).family)
        )
      ),
    [state.gangs, state.gangCount]
  );

  const canUseArchitectural = supportsArchitecturalStyle(activeFamilies);

  const compatibleFinishes = useMemo(
    () => getCompatibleFinishes(activeFamilies),
    [activeFamilies]
  );

  const availableCategories = useMemo(
    () =>
      FINISH_CATEGORIES.filter((cat) =>
        compatibleFinishes.some((f) => f.category === cat.id)
      ),
    [compatibleFinishes]
  );

  const [selectedCategory, setSelectedCategory] = useState<FinishCategory>(
    currentFinish.category
  );

  // Ensure selectedCategory always points to an available category for the active devices
  const effectiveCategory: FinishCategory = availableCategories.some(
    (c) => c.id === selectedCategory
  )
    ? selectedCategory
    : availableCategories.some((c) => c.id === currentFinish.category)
      ? currentFinish.category
      : (availableCategories[0]?.id ?? 'satin');

  const finishesInCategory = useMemo(
    () => compatibleFinishes.filter((f) => f.category === effectiveCategory),
    [compatibleFinishes, effectiveCategory]
  );

  const categoryMeta =
    availableCategories.find((c) => c.id === effectiveCategory) ??
    FINISH_CATEGORIES[1];

  const mainSlots = isSeeTouchSpec(focusedSpec)
    ? focusedSpec.slots.filter((s) => !s.isRaiseLower)
    : [];

  const handleStyleSelect = (nextStyle: KeypadStyle) => {
    if (nextStyle === 'architectural' && !canUseArchitectural) return;
    onChangeStyle(nextStyle);
    if (nextStyle === 'architectural') {
      if (effectiveCategory === 'gloss' || effectiveCategory === 'satin') {
        setSelectedCategory('arch-matte');
      }
    } else if (effectiveCategory === 'arch-matte') {
      setSelectedCategory('satin');
    }
  };

  const handleFileSelected = (file: File | undefined | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    onUploadWallpaper(file);
  };

  const wallpaperScalePercent = Math.round(
    ((state.wallpaper.repeatWidthInches - 2) / (36 - 2)) * 100
  );

  const familyCompatibilityText = useMemo(() => {
    if (activeFamilies.length === 1) {
      return `${compatibleFinishes.length} ${FAMILY_LABELS[activeFamilies[0]]} finishes`;
    }
    const joined = activeFamilies.map((f) => FAMILY_LABELS[f]).join(' + ');
    return `${compatibleFinishes.length} shared (${joined})`;
  }, [activeFamilies, compatibleFinishes.length]);

  const renderGangSlotPicker = (idPrefix: string) => {
    if (state.gangCount <= 1) return null;
    return (
      <section className="control-section">
        <div className="section-header">
          <span className="section-label">Select Gang to Configure</span>
          <span className="section-sub">
            Gang {focusedGangIdx + 1} of {state.gangCount}
          </span>
        </div>
        <div
          className="gang-slot-bar"
          style={{
            gridTemplateColumns: `repeat(${state.gangCount}, minmax(0, 1fr))`,
          }}
          role="group"
          aria-label="Gang slot selector"
        >
          {activeGangs.map((gang, idx) => {
            const spec = getDeviceSpec(gang.deviceCode);
            const isSelected = idx === focusedGangIdx;
            const slotShort =
              spec.family === 'seetouch'
                ? spec.code
                : `${FAMILY_LABELS[spec.family].slice(0, 3)}. ${spec.shortName}`;
            return (
              <button
                type="button"
                key={idx}
                id={`${idPrefix}-gang-slot-${idx + 1}`}
                className="gang-slot-btn"
                aria-pressed={isSelected}
                onClick={() => onSelectGang(idx)}
                title={`Gang ${idx + 1}: ${spec.name}`}
              >
                <span className="gang-slot-num">G{idx + 1}</span>
                <span className="gang-slot-name">{slotShort}</span>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <aside
      className={`inspector-panel${collapsed ? ' is-collapsed' : ''}`}
      aria-label="Lutron wallplate configurator controls"
    >
      <div className="inspector-top">
        <span className="inspector-heading">Configure Wallplate</span>
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleCollapse}
          aria-label="Collapse inspector panel"
          title="Collapse panel"
        >
          <PanelRightClose size={16} />
        </button>
      </div>

      <div
        className="inspector-tabs"
        role="tablist"
        aria-label="Configuration sections"
      >
        <button
          type="button"
          role="tab"
          id="tab-layout"
          className="tab-btn"
          aria-selected={activeTab === 'layout'}
          onClick={() => setActiveTab('layout')}
        >
          <Grid2x2 size={15} />
          <span>Layout</span>
        </button>
        <button
          type="button"
          role="tab"
          id="tab-finish"
          className="tab-btn"
          aria-selected={activeTab === 'finish'}
          onClick={() => setActiveTab('finish')}
        >
          <Palette size={15} />
          <span>Finish</span>
        </button>
        <button
          type="button"
          role="tab"
          id="tab-controls"
          className="tab-btn"
          aria-selected={activeTab === 'controls'}
          onClick={() => setActiveTab('controls')}
        >
          <SlidersHorizontal size={15} />
          <span>Controls</span>
        </button>
        <button
          type="button"
          role="tab"
          id="tab-studio"
          className="tab-btn"
          aria-selected={activeTab === 'studio'}
          onClick={() => setActiveTab('studio')}
        >
          <LampCeiling size={15} />
          <span>Studio</span>
        </button>
      </div>

      <div className="inspector-body">
        {/* ===============================================================
            TAB 1: GANG COUNT → GANG SLOT → DEVICE PICKER → WALLPLATE STYLE
           =============================================================== */}
        {activeTab === 'layout' && (
          <>
            {/* 1. Number of Gangs (1–4) */}
            <section className="control-section">
              <div className="section-header">
                <span className="section-label">Wallplate Gangs</span>
                <span className="section-sub">
                  {getWallplateDimensionsLabel(state.style, state.gangCount).replace(
                    /^(Designer|Architectural)\s+/,
                    ''
                  )}
                </span>
              </div>
              <div
                className="segmented-control"
                role="group"
                aria-label="Number of gangs"
              >
                {([1, 2, 3, 4] as GangCount[]).map((count) => (
                  <button
                    type="button"
                    key={count}
                    id={`gang-count-${count}`}
                    className="seg-btn"
                    aria-pressed={state.gangCount === count}
                    onClick={() => onChangeGangCount(count)}
                  >
                    <span>{count}-Gang</span>
                  </button>
                ))}
              </div>
            </section>

            {/* 2. Per-Gang Slot Selector (shown for 2–4 gangs) */}
            {renderGangSlotPicker('layout')}

            {/* 3. Unified Device List: Sunnata & Maestro first, then seeTouch */}
            <section className="control-section">
              <div className="section-header">
                <span className="section-label">
                  {state.gangCount > 1
                    ? `Gang ${focusedGangIdx + 1} Device`
                    : 'Device & Configuration'}
                </span>
                <span className="section-sub">{focusedSpec.code}</span>
              </div>

              {/* RadioRA 3 Sunnata */}
              <div className="device-group-header">
                <span className="device-group-title">RadioRA 3 · Sunnata®</span>
                <span className="device-group-badge">Touch Light Bar</span>
              </div>
              <div className="config-grid">
                {SUNNATA_DEVICES.map((dev) => {
                  const isActive = dev.code === focusedGang.deviceCode;
                  return (
                    <button
                      type="button"
                      key={dev.code}
                      id={`device-${dev.code}`}
                      className="config-card"
                      aria-pressed={isActive}
                      onClick={() => onChangeGangDevice(focusedGangIdx, dev.code)}
                      title={dev.name}
                    >
                      <KeypadSchematic
                        device={dev}
                        style="designer"
                        active={isActive}
                      />
                      <span className="config-code">{dev.shortName}</span>
                      <span className="config-label">{dev.code}</span>
                    </button>
                  );
                })}
              </div>

              {/* RadioRA 2 / RA3 Maestro */}
              <div className="device-group-header">
                <span className="device-group-title">
                  RadioRA 2 / 3 · Maestro®
                </span>
                <span className="device-group-badge">Tap + Green LEDs</span>
              </div>
              <div className="config-grid">
                {MAESTRO_DEVICES.map((dev) => {
                  const isActive = dev.code === focusedGang.deviceCode;
                  return (
                    <button
                      type="button"
                      key={dev.code}
                      id={`device-${dev.code}`}
                      className="config-card"
                      aria-pressed={isActive}
                      onClick={() => onChangeGangDevice(focusedGangIdx, dev.code)}
                      title={dev.name}
                    >
                      <KeypadSchematic
                        device={dev}
                        style="designer"
                        active={isActive}
                      />
                      <span className="config-code">{dev.shortName}</span>
                      <span className="config-label">{dev.code}</span>
                    </button>
                  );
                })}
              </div>

              {/* Lutron seeTouch Keypads */}
              <div className="device-group-header">
                <span className="device-group-title">seeTouch® Keypads</span>
                <span className="device-group-badge">3–6 Buttons</span>
              </div>
              <div className="config-grid">
                {KEYPAD_CONFIGURATIONS.map((cfg) => {
                  const isActive = cfg.code === focusedGang.deviceCode;
                  return (
                    <button
                      type="button"
                      key={cfg.code}
                      id={`config-${cfg.code}`}
                      className="config-card"
                      aria-pressed={isActive}
                      onClick={() => onChangeGangDevice(focusedGangIdx, cfg.code)}
                      title={cfg.name}
                    >
                      <KeypadSchematic
                        device={cfg}
                        style={state.style}
                        active={isActive}
                      />
                      <span className="config-code">{cfg.code}</span>
                      <span className="config-label">{cfg.shortName}</span>
                    </button>
                  );
                })}
              </div>

              <div className="config-note">
                <strong>{focusedSpec.name}:</strong> {focusedSpec.description}
              </div>
            </section>

            {/* 4. Wallplate Style */}
            <section className="control-section">
              <div className="section-header">
                <span className="section-label">Wallplate Style</span>
              </div>
              <div
                className="segmented-control"
                role="group"
                aria-label="Wallplate style"
              >
                <button
                  type="button"
                  id="style-designer"
                  className="seg-btn"
                  aria-pressed={state.style === 'designer'}
                  onClick={() => handleStyleSelect('designer')}
                >
                  <span>Designer (Claro)</span>
                  <span className="seg-btn-sub">All devices</span>
                </button>
                <button
                  type="button"
                  id="style-architectural"
                  className="seg-btn"
                  aria-pressed={state.style === 'architectural'}
                  disabled={!canUseArchitectural}
                  title={
                    canUseArchitectural
                      ? 'Nova T* Architectural flat-bevel wallplate'
                      : 'Architectural Nova T* wallplates are only compatible with seeTouch keypads'
                  }
                  onClick={() => handleStyleSelect('architectural')}
                >
                  <span>Architectural (Nova T*)</span>
                  <span className="seg-btn-sub">
                    {canUseArchitectural ? 'Square bevel' : 'seeTouch only'}
                  </span>
                </button>
              </div>
            </section>
          </>
        )}

        {/* ===============================================================
            TAB 2: AUTHENTIC COMPATIBLE LUTRON FINISHES
           =============================================================== */}
        {activeTab === 'finish' && (
          <>
            <section className="control-section">
              <div className="section-header">
                <span className="section-label">Compatible Collection</span>
                <span className="section-sub">{familyCompatibilityText}</span>
              </div>
              <div
                className="category-pills"
                role="group"
                aria-label="Finish families"
              >
                {availableCategories.map((cat) => (
                  <button
                    type="button"
                    key={cat.id}
                    id={`cat-${cat.id}`}
                    className="cat-pill"
                    aria-pressed={effectiveCategory === cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                  >
                    {cat.shortLabel}
                  </button>
                ))}
              </div>
            </section>

            <section className="control-section">
              <div className="section-header">
                <span className="section-label">{categoryMeta.label}</span>
                <span className="section-sub">
                  {finishesInCategory.length} available
                </span>
              </div>

              <div className="swatch-grid">
                {finishesInCategory.map((finish) => {
                  const isSelected = finish.id === state.finishId;
                  const displayCode = getDisplayFinishCode(
                    finish,
                    activeFamilies
                  );
                  return (
                    <button
                      type="button"
                      key={finish.id}
                      id={`finish-${finish.id}`}
                      className="swatch-card"
                      aria-pressed={isSelected}
                      onClick={() => onChangeFinish(finish.id)}
                    >
                      <span
                        className={`swatch-chip${finish.surface === 'gloss' ? ' swatch-chip--gloss' : ''}`}
                        style={{
                          background: finish.swatchGradient ?? finish.hex,
                        }}
                      />
                      <span className="swatch-info">
                        <span className="swatch-name">{finish.name}</span>
                        <span className="swatch-code">{displayCode}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {effectiveCategory === 'satin' && (
                <div className="config-note">
                  {activeFamilies.length === 1 &&
                  activeFamilies[0] === 'sunnata' ? (
                    <>
                      <strong>Sunnata New Satin Palette:</strong> All{' '}
                      <strong>20 Lutron New Satin finishes</strong> are unlocked
                      for Sunnata-only wallplates.
                    </>
                  ) : activeFamilies.includes('sunnata') ? (
                    <>
                      <strong>Shared Multi-Gang Palette:</strong> Filtered to
                      the <strong>6 Satin finishes</strong> offered across{' '}
                      {activeFamilies.length === 2
                        ? `both ${FAMILY_LABELS[activeFamilies[0]]} and ${FAMILY_LABELS[activeFamilies[1]]}`
                        : `${activeFamilies
                            .slice(0, -1)
                            .map((f) => FAMILY_LABELS[f])
                            .join(', ')}, and ${FAMILY_LABELS[activeFamilies[activeFamilies.length - 1]]}`}{' '}
                      (Lutron Mist <code>MI</code> matches Palladium{' '}
                      <code>PD</code>; Signal Red <code>SR</code> matches Hot{' '}
                      <code>HT</code>).
                    </>
                  ) : (
                    <>
                      <strong>Verified Satin Availability:</strong> Per Lutron
                      spec (P/N 367-2918), Maestro and seeTouch controls are
                      offered in these <strong>6 Satin finishes</strong>. Switch
                      to a Sunnata-only plate to unlock all 20 New Satin shades.
                    </>
                  )}
                </div>
              )}

              {currentFinish.pairedButton && (
                <div className="config-note">
                  <strong>Lutron Metal Pairing:</strong> Per Lutron spec,{' '}
                  <strong>
                    {currentFinish.name} ({currentFinish.code})
                  </strong>{' '}
                  wallplates include a matte black rear adapter trim and pair
                  with{' '}
                  <strong>
                    {currentFinish.pairedButton.name} (
                    {currentFinish.pairedButton.code})
                  </strong>{' '}
                  controls.
                </div>
              )}
            </section>
          </>
        )}

        {/* ===============================================================
            TAB 3: PER-GANG CONTROLS (ENGRAVING FOR SEETOUCH / POWER & LEVEL FOR SWITCHES)
           =============================================================== */}
        {activeTab === 'controls' && (
          <>
            {renderGangSlotPicker('controls')}

            {isSeeTouchSpec(focusedSpec) ? (
              <>
                <section className="control-section">
                  <div className="section-header">
                    <span className="section-label">Room Presets</span>
                    <span className="section-sub">
                      {state.gangCount > 1
                        ? `Gang ${focusedGangIdx + 1} · ${focusedSpec.code}`
                        : focusedSpec.code}
                    </span>
                  </div>
                  <div className="preset-chips">
                    {ROOM_LABEL_PRESETS.map((preset) => (
                      <button
                        type="button"
                        key={preset.id}
                        className="preset-chip"
                        onClick={() =>
                          onApplyRoomPreset(focusedGangIdx, preset.labels)
                        }
                      >
                        {preset.name}
                      </button>
                    ))}
                  </div>
                </section>

                <section className="control-section">
                  <div className="section-header">
                    <span className="section-label">Button Engraving</span>
                    <span className="section-sub">Click LED to toggle</span>
                  </div>

                  <div className="label-list">
                    {mainSlots.map((slot, idx) => {
                      const isLit = Boolean(focusedGang.activeLeds[idx]);
                      return (
                        <div className="label-row" key={slot.id}>
                          <button
                            type="button"
                            className="led-toggle-btn"
                            aria-pressed={isLit}
                            aria-label={`Toggle status LED for button ${idx + 1}`}
                            title={
                              isLit
                                ? 'LED On — click to turn off'
                                : 'LED Off — click to light'
                            }
                            onClick={() => onToggleLed(focusedGangIdx, idx)}
                          >
                            <span className="led-pill" />
                          </button>

                          <div className="text-input-wrap">
                            <input
                              type="text"
                              id={`btn-label-${idx + 1}`}
                              className="label-input"
                              maxLength={18}
                              value={focusedGang.labels[idx] ?? ''}
                              placeholder={slot.defaultLabel}
                              aria-label={`Button ${idx + 1} engraving label`}
                              onChange={(e) =>
                                onChangeLabel(
                                  focusedGangIdx,
                                  idx,
                                  e.target.value
                                )
                              }
                            />
                            <span className="label-slot-tag">B{idx + 1}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="control-section">
                  <div className="section-header">
                    <span className="section-label">Alignment &amp; Casing</span>
                  </div>

                  <div
                    className="segmented-control"
                    role="group"
                    aria-label="Text alignment"
                  >
                    <button
                      type="button"
                      className="seg-btn"
                      aria-pressed={state.textAlignment === 'left'}
                      onClick={() => onChangeAlignment('left')}
                    >
                      <AlignLeft size={14} />
                      <span>Left</span>
                    </button>
                    <button
                      type="button"
                      className="seg-btn"
                      aria-pressed={state.textAlignment === 'center'}
                      onClick={() => onChangeAlignment('center')}
                    >
                      <AlignCenter size={14} />
                      <span>Center</span>
                    </button>
                    <button
                      type="button"
                      className="seg-btn"
                      aria-pressed={state.textAlignment === 'right'}
                      onClick={() => onChangeAlignment('right')}
                    >
                      <AlignRight size={14} />
                      <span>Right</span>
                    </button>
                  </div>

                  <div
                    className="segmented-control"
                    role="group"
                    aria-label="Letter casing"
                  >
                    <button
                      type="button"
                      className="seg-btn"
                      aria-pressed={state.textCasing === 'as-typed'}
                      onClick={() => onChangeCasing('as-typed')}
                    >
                      <span>As Typed</span>
                    </button>
                    <button
                      type="button"
                      className="seg-btn"
                      aria-pressed={state.textCasing === 'title'}
                      onClick={() => onChangeCasing('title')}
                    >
                      <span>Title Case</span>
                    </button>
                    <button
                      type="button"
                      className="seg-btn"
                      aria-pressed={state.textCasing === 'upper'}
                      onClick={() => onChangeCasing('upper')}
                    >
                      <span>ALL CAPS</span>
                    </button>
                  </div>
                </section>
              </>
            ) : (
              /* Sunnata / Maestro interactive power & dimmer/fan level controls */
              <section className="control-section">
                <div className="section-header">
                  <span className="section-label">
                    {focusedSpec.name}
                  </span>
                  <span className="section-sub">{focusedSpec.code}</span>
                </div>

                <div
                  className="segmented-control"
                  role="group"
                  aria-label="Device power state"
                >
                  <button
                    type="button"
                    id="device-power-on"
                    className="seg-btn"
                    aria-pressed={focusedGang.isOn}
                    onClick={() => onToggleDevicePower(focusedGangIdx, true)}
                  >
                    <Power size={13} />
                    <span>On</span>
                  </button>
                  <button
                    type="button"
                    id="device-power-off"
                    className="seg-btn"
                    aria-pressed={!focusedGang.isOn}
                    onClick={() => onToggleDevicePower(focusedGangIdx, false)}
                  >
                    <span>Off (Locator)</span>
                  </button>
                </div>

                {focusedSpec.controlKind === 'dimmer' && (
                  <div className="slider-field">
                    <div className="slider-row">
                      <label htmlFor="device-dim-slider">Dimmer Level</label>
                      <span className="slider-val">
                        {focusedGang.isOn ? `${Math.round(focusedGang.level)}%` : 'Off'}
                      </span>
                    </div>
                    <input
                      id="device-dim-slider"
                      type="range"
                      min={5}
                      max={100}
                      step={5}
                      value={focusedGang.level}
                      className="studio-range"
                      style={
                        {
                          '--progress': `${focusedGang.level}%`,
                        } as React.CSSProperties
                      }
                      onChange={(e) =>
                        onChangeDeviceLevel(
                          focusedGangIdx,
                          Number(e.target.value)
                        )
                      }
                    />
                    <div className="preset-chips">
                      {[25, 50, 75, 100].map((lvl) => (
                        <button
                          type="button"
                          key={lvl}
                          className="preset-chip"
                          onClick={() =>
                            onChangeDeviceLevel(focusedGangIdx, lvl)
                          }
                        >
                          {lvl}%
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {focusedSpec.controlKind === 'fan' && (
                  <div className="control-section">
                    <div className="section-header">
                      <span className="section-label">Fan Speed</span>
                      <span className="section-sub">4-Speed Quiet Control</span>
                    </div>
                    <div
                      className="segmented-control"
                      role="group"
                      aria-label="Fan speed"
                    >
                      {FAN_SPEEDS.map((sp) => {
                        const isMatch =
                          focusedGang.isOn &&
                          Math.round(focusedGang.level / 25) * 25 === sp.level;
                        return (
                          <button
                            type="button"
                            key={sp.label}
                            className="seg-btn"
                            aria-pressed={isMatch}
                            onClick={() =>
                              onChangeDeviceLevel(focusedGangIdx, sp.level)
                            }
                          >
                            <span>{sp.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="config-note">
                  {focusedSpec.family === 'sunnata' ? (
                    <>
                      <strong>Interactive 3D Control:</strong> Click the Sunnata
                      paddle to toggle power, or click any point along the white
                      LED touch light bar to jump directly to that{' '}
                      {focusedSpec.controlKind === 'fan'
                        ? 'fan speed'
                        : 'dimmer level'}
                      .
                    </>
                  ) : (
                    <>
                      <strong>Interactive 3D Control:</strong> Click the Maestro
                      tap paddle to toggle power
                      {focusedSpec.controlKind !== 'switch'
                        ? ', or click the top/bottom of the slender right rocker to adjust the green LED level bar.'
                        : '.'}
                    </>
                  )}
                </div>
              </section>
            )}
          </>
        )}

        {/* ===============================================================
            TAB 4: STUDIO LIGHTING, WALL BACKDROP & CUSTOM WALLPAPER
           =============================================================== */}
        {activeTab === 'studio' && (
          <>
            <section className="control-section">
              <div className="section-header">
                <span className="section-label">Room Environment</span>
              </div>

              <div
                className="segmented-control"
                role="group"
                aria-label="Room light presets"
              >
                <button
                  type="button"
                  className="seg-btn"
                  aria-pressed={state.roomLight >= 75}
                  onClick={() => onChangeRoomLight(92)}
                >
                  <span>Daylight</span>
                </button>
                <button
                  type="button"
                  className="seg-btn"
                  aria-pressed={state.roomLight > 20 && state.roomLight < 75}
                  onClick={() => onChangeRoomLight(38)}
                >
                  <span>Evening</span>
                </button>
                <button
                  type="button"
                  className="seg-btn"
                  aria-pressed={state.roomLight <= 20}
                  onClick={() => onChangeRoomLight(6)}
                >
                  <span>Dark Room</span>
                </button>
              </div>

              <div className="slider-field">
                <div className="slider-row">
                  <label htmlFor="room-light-slider">Ambient Room Light</label>
                  <span className="slider-val">
                    {Math.round(state.roomLight)}%
                  </span>
                </div>
                <input
                  id="room-light-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={state.roomLight}
                  className="studio-range"
                  style={
                    { '--progress': `${state.roomLight}%` } as React.CSSProperties
                  }
                  onChange={(e) => onChangeRoomLight(Number(e.target.value))}
                />
              </div>

              <div className="slider-field">
                <div className="slider-row">
                  <label htmlFor="backlight-slider">
                    Keypad Backlight Intensity
                  </label>
                  <span className="slider-val">
                    {Math.round(state.backlight)}%
                  </span>
                </div>
                <input
                  id="backlight-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={state.backlight}
                  className="studio-range"
                  style={
                    { '--progress': `${state.backlight}%` } as React.CSSProperties
                  }
                  onChange={(e) => onChangeBacklight(Number(e.target.value))}
                />
              </div>
            </section>

            {/* Custom Wallpaper Uploader */}
            <section className="control-section">
              <div className="section-header">
                <span className="section-label">Custom Wallpaper</span>
                <span className="section-sub">Repeating print</span>
              </div>

              <input
                ref={fileInputRef}
                id="wallpaper-upload-input"
                type="file"
                accept="image/*"
                className="visually-hidden"
                onChange={(e) => {
                  handleFileSelected(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />

              {!state.wallpaper.imageUrl ? (
                <label
                  htmlFor="wallpaper-upload-input"
                  className={`wallpaper-dropzone${isDraggingWallpaper ? ' is-dragging' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingWallpaper(true);
                  }}
                  onDragLeave={() => setIsDraggingWallpaper(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingWallpaper(false);
                    handleFileSelected(e.dataTransfer.files?.[0]);
                  }}
                >
                  <ImagePlus size={18} />
                  <span className="wallpaper-drop-title">
                    Upload wallpaper image
                  </span>
                  <span className="wallpaper-drop-sub">
                    Drop PNG, JPG, or WebP swatch — tiles automatically
                  </span>
                </label>
              ) : (
                <div className="wallpaper-active-card">
                  <div className="wallpaper-preview-row">
                    <img
                      src={state.wallpaper.imageUrl}
                      alt="Uploaded wallpaper preview"
                      className="wallpaper-thumb"
                    />
                    <div className="wallpaper-meta">
                      <span className="wallpaper-filename">
                        {state.wallpaper.fileName || 'Custom Wallpaper'}
                      </span>
                      <div className="wallpaper-actions">
                        <button
                          type="button"
                          className="wallpaper-link-btn"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          id="clear-wallpaper-btn"
                          className="wallpaper-link-btn wallpaper-link-btn--danger"
                          onClick={onClearWallpaper}
                          aria-label="Remove custom wallpaper"
                        >
                          <X size={12} />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="slider-field">
                    <div className="slider-row">
                      <label htmlFor="wallpaper-scale-slider">
                        Print Repeat Width
                      </label>
                      <span className="slider-val">
                        {state.wallpaper.repeatWidthInches.toFixed(1)}&quot;
                      </span>
                    </div>
                    <input
                      id="wallpaper-scale-slider"
                      type="range"
                      min={2}
                      max={36}
                      step={0.5}
                      value={state.wallpaper.repeatWidthInches}
                      className="studio-range"
                      style={
                        {
                          '--progress': `${wallpaperScalePercent}%`,
                        } as React.CSSProperties
                      }
                      onChange={(e) =>
                        onChangeWallpaperScale(Number(e.target.value))
                      }
                    />
                    <span className="slider-hint">
                      True-to-scale vs.{' '}
                      {state.style === 'designer' ? '4.69"' : '4.56"'} wallplate
                      height
                    </span>
                  </div>

                  <div
                    className="segmented-control"
                    role="group"
                    aria-label="Wallpaper repeat mode"
                  >
                    <button
                      type="button"
                      id="wp-mode-tile"
                      className="seg-btn"
                      aria-pressed={state.wallpaper.repeatMode === 'tile'}
                      onClick={() => onChangeWallpaperRepeatMode('tile')}
                    >
                      <span>Standard Tile</span>
                    </button>
                    <button
                      type="button"
                      id="wp-mode-mirror"
                      className="seg-btn"
                      aria-pressed={state.wallpaper.repeatMode === 'mirror'}
                      onClick={() => onChangeWallpaperRepeatMode('mirror')}
                    >
                      <span>Mirror Seamless</span>
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Built-in Architectural Wall Presets */}
            <section className="control-section">
              <div className="section-header">
                <span className="section-label">Wall Covering</span>
              </div>

              <div className="wall-grid">
                {WALL_PRESETS.map((wp) => {
                  const isActive =
                    !state.wallpaper.imageUrl && state.wallPresetId === wp.id;
                  const chipColor = isActive ? state.wallColor : wp.color;
                  return (
                    <button
                      type="button"
                      key={wp.id}
                      id={`wall-${wp.id}`}
                      className="swatch-card"
                      aria-pressed={isActive}
                      onClick={() => onSelectWallPreset(wp.id, wp.color)}
                    >
                      <span
                        className={`swatch-chip${wp.textureType === 'grasscloth' ? ' swatch-chip--grasscloth' : ''}`}
                        style={{ backgroundColor: chipColor }}
                      />
                      <span className="swatch-info">
                        <span className="swatch-name">{wp.name}</span>
                        <span className="swatch-code">{wp.textureType}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="wall-color-box">
                <div className="color-picker-row">
                  <label htmlFor="custom-wall-color">
                    {state.wallPresetId === 'grasscloth' &&
                    !state.wallpaper.imageUrl
                      ? 'Grasscloth Color'
                      : 'Wall Covering Color'}
                  </label>
                  <div className="color-picker-controls">
                    <span className="color-hex-code">{state.wallColor}</span>
                    <input
                      id="custom-wall-color"
                      type="color"
                      className="native-color-input"
                      value={state.wallColor}
                      onChange={(e) => onChangeWallColor(e.target.value)}
                    />
                  </div>
                </div>

                <div
                  className="mini-swatch-row"
                  role="group"
                  aria-label="Quick wall covering colors"
                >
                  {WALL_COLOR_SWATCHES.map((sw) => {
                    const isMatch =
                      !state.wallpaper.imageUrl &&
                      state.wallColor.toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        type="button"
                        key={sw.hex}
                        className="mini-swatch-btn"
                        aria-pressed={isMatch}
                        aria-label={`Set wall color to ${sw.name}`}
                        title={`${sw.name} (${sw.hex.toUpperCase()})`}
                        style={{ backgroundColor: sw.hex }}
                        onClick={() => onChangeWallColor(sw.hex)}
                      />
                    );
                  })}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </aside>
  );
}
