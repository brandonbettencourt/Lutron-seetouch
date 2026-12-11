import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Moon,
  Share2,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  getDeviceSpec,
  getWallplateDimensionsLabel,
  isSeeTouchSpec,
  type DeviceCode,
  type DeviceFamily,
  type KeypadStyle,
} from './data/configurations';
import {
  getCompatibleFinishes,
  getDisplayFinishCode,
  getFinishById,
  supportsArchitecturalStyle,
} from './data/colors';
import { SeeTouchScene } from './three/SeeTouchScene';
import { ControlPanel } from './components/ControlPanel';
import {
  createDefaultGangSlot,
  decodeStateFromHash,
  encodeStateToHash,
  getDeviceSku,
  getWallplateSku,
  type CameraPresetId,
  type GangCount,
  type MockupState,
  type TextAlignment,
  type TextCasing,
  type WallpaperRepeatMode,
} from './types';

function reconcileStyleAndFinish(state: MockupState): {
  next: MockupState;
  adjustedReason: string | null;
} {
  const activeGangs = state.gangs.slice(0, state.gangCount);
  const activeFamilies = Array.from(
    new Set(activeGangs.map((g) => getDeviceSpec(g.deviceCode).family))
  );

  let nextStyle = state.style;
  let nextFinishId = state.finishId;
  let adjustedReason: string | null = null;

  if (!supportsArchitecturalStyle(activeFamilies) && nextStyle === 'architectural') {
    nextStyle = 'designer';
  }

  const compatible = getCompatibleFinishes(activeFamilies);
  const currFinish = getFinishById(nextFinishId);
  const isStillCompatible = compatible.some((f) => f.id === currFinish.id);

  if (!isStillCompatible) {
    // Prefer matching style + code, then matching code, then Satin Snow (SW)
    const sameCodeSameStyle = compatible.find(
      (f) => f.style === nextStyle && f.code === currFinish.code
    );
    const sameCode = compatible.find((f) => f.code === currFinish.code);
    const fallback =
      sameCodeSameStyle ??
      sameCode ??
      compatible.find((f) => f.id === 'satin-SW') ??
      compatible[0];

    if (fallback) {
      nextFinishId = fallback.id;
      nextStyle = fallback.style;
      adjustedReason = `Adjusted finish to ${fallback.name} (${getDisplayFinishCode(
        fallback,
        activeFamilies
      )}) to match selected devices`;
    }
  } else if (currFinish.style !== nextStyle) {
    // Keep wallplate style aligned with finish style
    nextStyle = currFinish.style;
  }

  return {
    next: {
      ...state,
      style: nextStyle,
      finishId: nextFinishId,
      selectedGangIndex: Math.min(state.selectedGangIndex, state.gangCount - 1),
    },
    adjustedReason,
  };
}

function createInitialState(): MockupState {
  const fallback: MockupState = {
    style: 'designer',
    gangCount: 1,
    selectedGangIndex: 0,
    gangs: [
      createDefaultGangSlot('W5BRL', 0),
      createDefaultGangSlot('RRST-PRO-N', 1),
      createDefaultGangSlot('RRD-PRO', 2),
      createDefaultGangSlot('RRST-8ANS', 3),
    ],
    finishId: 'satin-SW',
    textAlignment: 'left',
    textCasing: 'as-typed',
    roomLight: 90,
    backlight: 72,
    wallPresetId: 'grasscloth',
    wallColor: '#cfc4b0',
    wallpaper: {
      imageUrl: null,
      fileName: '',
      repeatWidthInches: 12,
      repeatMode: 'tile',
      naturalAspect: 1,
    },
  };
  const decoded = decodeStateFromHash(window.location.hash, fallback);
  return reconcileStyleAndFinish(decoded).next;
}

const FAMILY_TITLE: Record<DeviceFamily, string> = {
  sunnata: 'Lutron Sunnata®',
  maestro: 'Lutron Maestro®',
  seetouch: 'Lutron seeTouch®',
};

export default function App() {
  const [state, setState] = useState<MockupState>(createInitialState);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [activeCamera, setActiveCamera] = useState<CameraPresetId>('hero');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SeeTouchScene | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2400);
  }, []);

  // Mount Three.js studio scene once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const scene = new SeeTouchScene(mount, state, {
      onSelectGang: (gangIndex) => {
        setState((prev) =>
          prev.selectedGangIndex === gangIndex
            ? prev
            : { ...prev, selectedGangIndex: gangIndex }
        );
      },
      onSeeTouchButtonClick: (gangIndex, btnIndex) => {
        setState((prev) => {
          const nextGangs = [...prev.gangs];
          const target = nextGangs[gangIndex];
          if (!target) return prev;
          const nextLeds = [...target.activeLeds];
          nextLeds[btnIndex] = !nextLeds[btnIndex];
          nextGangs[gangIndex] = { ...target, activeLeds: nextLeds };
          return { ...prev, gangs: nextGangs };
        });
      },
      onSeeTouchRaiseLower: (gangIndex, direction) => {
        setState((prev) => {
          const nextGangs = [...prev.gangs];
          const target = nextGangs[gangIndex];
          if (!target) return prev;
          const delta = direction === 'up' ? 10 : -10;
          const nextLevel = Math.max(0, Math.min(100, target.level + delta));
          nextGangs[gangIndex] = { ...target, level: nextLevel };
          const prefix = prev.gangCount > 1 ? `Gang ${gangIndex + 1} · ` : '';
          showToast(
            `${prefix}${direction === 'up' ? 'Raise ▲' : 'Lower ▼'} — ${nextLevel}%`
          );
          return { ...prev, gangs: nextGangs };
        });
      },
      onToggleDevicePower: (gangIndex) => {
        setState((prev) => {
          const nextGangs = [...prev.gangs];
          const target = nextGangs[gangIndex];
          if (!target) return prev;
          const nextOn = !target.isOn;
          nextGangs[gangIndex] = { ...target, isOn: nextOn };
          const spec = getDeviceSpec(target.deviceCode);
          const prefix = prev.gangCount > 1 ? `Gang ${gangIndex + 1} · ` : '';
          showToast(`${prefix}${spec.name}: ${nextOn ? 'On' : 'Off'}`);
          return { ...prev, gangs: nextGangs };
        });
      },
      onChangeDeviceLevel: (gangIndex, level) => {
        setState((prev) => {
          const nextGangs = [...prev.gangs];
          const target = nextGangs[gangIndex];
          if (!target) return prev;
          const clamped = Math.max(5, Math.min(100, Math.round(level)));
          nextGangs[gangIndex] = { ...target, isOn: true, level: clamped };
          const spec = getDeviceSpec(target.deviceCode);
          const prefix = prev.gangCount > 1 ? `Gang ${gangIndex + 1} · ` : '';
          const label =
            spec.controlKind === 'fan'
              ? ['Low', 'Medium', 'Med-High', 'High'][
                  Math.max(0, Math.min(3, Math.round(clamped / 25) - 1))
                ]
              : `${clamped}%`;
          showToast(`${prefix}${spec.shortName}: ${label}`);
          return { ...prev, gangs: nextGangs };
        });
      },
      onStepDeviceLevel: (gangIndex, direction) => {
        setState((prev) => {
          const nextGangs = [...prev.gangs];
          const target = nextGangs[gangIndex];
          if (!target) return prev;
          const spec = getDeviceSpec(target.deviceCode);
          const step = spec.controlKind === 'fan' ? 25 : 15;
          const nextLevel = Math.max(
            spec.controlKind === 'fan' ? 25 : 10,
            Math.min(100, target.level + (direction === 'up' ? step : -step))
          );
          nextGangs[gangIndex] = { ...target, isOn: true, level: nextLevel };
          const prefix = prev.gangCount > 1 ? `Gang ${gangIndex + 1} · ` : '';
          const label =
            spec.controlKind === 'fan'
              ? ['Low', 'Medium', 'Med-High', 'High'][
                  Math.max(0, Math.min(3, Math.round(nextLevel / 25) - 1))
                ]
              : `${nextLevel}%`;
          showToast(
            `${prefix}${direction === 'up' ? 'Raise ▲' : 'Lower ▼'} — ${label}`
          );
          return { ...prev, gangs: nextGangs };
        });
      },
    });
    sceneRef.current = scene;

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync React state changes into the Three.js scene smoothly
  useEffect(() => {
    sceneRef.current?.updateState(state);
  }, [state]);

  const activeGangs = state.gangs.slice(0, state.gangCount);
  const focusedGangIdx = Math.min(state.selectedGangIndex, state.gangCount - 1);
  const focusedGang = activeGangs[focusedGangIdx];
  const focusedSpec = getDeviceSpec(focusedGang.deviceCode);
  const finish = getFinishById(state.finishId);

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

  const wallplateSku = getWallplateSku(state.style, state.gangCount, finish);
  const focusedDeviceSku = getDeviceSku(
    state.style,
    focusedGang.deviceCode,
    finish
  );
  const finishCodeDisplay = getDisplayFinishCode(finish, activeFamilies);

  const headerTitle =
    activeFamilies.length === 1
      ? FAMILY_TITLE[activeFamilies[0]]
      : 'Lutron RadioRA® Wallplate';

  const handleGangCountChange = (nextCount: GangCount) => {
    let notice: string | null = null;
    setState((prev) => {
      const { next, adjustedReason } = reconcileStyleAndFinish({
        ...prev,
        gangCount: nextCount,
        selectedGangIndex: Math.min(prev.selectedGangIndex, nextCount - 1),
      });
      notice = adjustedReason;
      return next;
    });
    if (notice) showToast(notice);
  };

  const handleStyleChange = (nextStyle: KeypadStyle) => {
    setState((prev) => {
      const currGangs = prev.gangs.slice(0, prev.gangCount);
      const families = Array.from(
        new Set(currGangs.map((g) => getDeviceSpec(g.deviceCode).family))
      );
      if (nextStyle === 'architectural' && !supportsArchitecturalStyle(families)) {
        return prev;
      }

      const compatible = getCompatibleFinishes(families);
      const currFinish = getFinishById(prev.finishId);
      let nextFinishId = prev.finishId;

      if (currFinish.style !== nextStyle) {
        const sameCode = compatible.find(
          (f) => f.style === nextStyle && f.code === currFinish.code
        );
        if (sameCode) {
          nextFinishId = sameCode.id;
        } else {
          const fallback =
            compatible.find((f) => f.style === nextStyle) ?? compatible[0];
          if (fallback) nextFinishId = fallback.id;
        }
      }
      return { ...prev, style: nextStyle, finishId: nextFinishId };
    });
  };

  const handleGangDeviceChange = (gangIndex: number, nextCode: DeviceCode) => {
    let notice: string | null = null;
    setState((prev) => {
      const nextGangs = [...prev.gangs];
      const prevSlot = nextGangs[gangIndex];
      const prevSpec = getDeviceSpec(prevSlot.deviceCode);
      const nextSpec = getDeviceSpec(nextCode);

      if (isSeeTouchSpec(nextSpec)) {
        const nextMain = nextSpec.slots.filter((s) => !s.isRaiseLower);
        if (isSeeTouchSpec(prevSpec)) {
          // Preserve user's custom engraving & keep "All Off" on bottom button when expanding
          const prevLen = prevSlot.labels.length;
          const lastPrev = prevSlot.labels[prevLen - 1]?.trim().toLowerCase();
          const hadBottomOff = lastPrev === 'all off' || lastPrev === 'off';

          const nextLabels = nextMain.map((slot, i) => {
            if (nextMain.length > prevLen && hadBottomOff) {
              if (i < prevLen - 1) return prevSlot.labels[i] || slot.defaultLabel;
              if (i === nextMain.length - 1) return prevSlot.labels[prevLen - 1];
              return slot.defaultLabel;
            }
            return prevSlot.labels[i] || slot.defaultLabel;
          });

          const nextLeds = nextMain.map((slot, i) =>
            i < prevSlot.activeLeds.length
              ? prevSlot.activeLeds[i]
              : Boolean(slot.defaultActive)
          );

          nextGangs[gangIndex] = {
            ...prevSlot,
            deviceCode: nextCode,
            labels: nextLabels,
            activeLeds: nextLeds,
          };
        } else {
          nextGangs[gangIndex] = createDefaultGangSlot(nextCode, gangIndex);
        }
      } else {
        // Switching to Sunnata or Maestro control — preserve on/off & sensible level
        nextGangs[gangIndex] = {
          ...prevSlot,
          deviceCode: nextCode,
          isOn: prevSlot.isOn,
          level:
            nextSpec.controlKind === 'fan'
              ? Math.max(25, Math.min(100, Math.round(prevSlot.level / 25) * 25))
              : prevSlot.level,
        };
      }

      const { next, adjustedReason } = reconcileStyleAndFinish({
        ...prev,
        gangs: nextGangs,
      });
      notice = adjustedReason;
      return next;
    });
    if (notice) showToast(notice);
  };

  const handleFinishChange = (finishId: string) => {
    const target = getFinishById(finishId);
    setState((prev) => ({
      ...prev,
      finishId: target.id,
      style: target.style,
    }));
  };

  const handleLabelChange = (
    gangIndex: number,
    btnIndex: number,
    value: string
  ) => {
    setState((prev) => {
      const nextGangs = [...prev.gangs];
      const slot = nextGangs[gangIndex];
      const nextLabels = [...slot.labels];
      nextLabels[btnIndex] = value;
      nextGangs[gangIndex] = { ...slot, labels: nextLabels };
      return { ...prev, gangs: nextGangs };
    });
  };

  const handleApplyRoomPreset = (gangIndex: number, presetLabels: string[]) => {
    setState((prev) => {
      const nextGangs = [...prev.gangs];
      const slot = nextGangs[gangIndex];
      const spec = getDeviceSpec(slot.deviceCode);
      if (!isSeeTouchSpec(spec)) return prev;
      const mainSlots = spec.slots.filter((s) => !s.isRaiseLower);
      nextGangs[gangIndex] = {
        ...slot,
        labels: mainSlots.map((_, idx) => {
          if (
            idx === mainSlots.length - 1 &&
            mainSlots.length < presetLabels.length
          ) {
            return presetLabels[presetLabels.length - 1];
          }
          return presetLabels[idx] ?? `Scene ${idx + 1}`;
        }),
      };
      return { ...prev, gangs: nextGangs };
    });
  };

  const handleToggleLed = (gangIndex: number, btnIndex: number) => {
    sceneRef.current?.triggerButtonPressAnimation(gangIndex, 'main', btnIndex);
    setState((prev) => {
      const nextGangs = [...prev.gangs];
      const slot = nextGangs[gangIndex];
      const nextLeds = [...slot.activeLeds];
      nextLeds[btnIndex] = !nextLeds[btnIndex];
      nextGangs[gangIndex] = { ...slot, activeLeds: nextLeds };
      return { ...prev, gangs: nextGangs };
    });
  };

  const handleToggleDevicePower = (gangIndex: number, nextOn?: boolean) => {
    sceneRef.current?.triggerDeviceTapAnimation(gangIndex);
    setState((prev) => {
      const nextGangs = [...prev.gangs];
      const slot = nextGangs[gangIndex];
      nextGangs[gangIndex] = {
        ...slot,
        isOn: typeof nextOn === 'boolean' ? nextOn : !slot.isOn,
      };
      return { ...prev, gangs: nextGangs };
    });
  };

  const handleChangeDeviceLevel = (gangIndex: number, level: number) => {
    setState((prev) => {
      const nextGangs = [...prev.gangs];
      const slot = nextGangs[gangIndex];
      nextGangs[gangIndex] = { ...slot, isOn: true, level };
      return { ...prev, gangs: nextGangs };
    });
  };

  const handleCameraPreset = (preset: CameraPresetId) => {
    setActiveCamera(preset);
    sceneRef.current?.setCameraPreset(
      preset,
      state.gangCount,
      focusedGangIdx
    );
  };

  const handleQuickNightToggle = () => {
    setState((prev) => ({
      ...prev,
      roomLight: prev.roomLight > 25 ? 8 : 90,
      backlight:
        prev.roomLight > 25 ? Math.max(prev.backlight, 85) : prev.backlight,
    }));
  };

  const handleCopyShareUrl = async () => {
    const hash = encodeStateToHash(state);
    window.history.replaceState(null, '', hash);
    const fullUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      showToast('Shareable configuration URL copied');
    } catch {
      showToast('URL updated in address bar');
    }
  };

  const wallpaperUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (wallpaperUrlRef.current) {
        URL.revokeObjectURL(wallpaperUrlRef.current);
      }
    };
  }, []);

  const handleUploadWallpaper = (file: File) => {
    if (wallpaperUrlRef.current) {
      URL.revokeObjectURL(wallpaperUrlRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    wallpaperUrlRef.current = objectUrl;

    const img = new Image();
    img.onload = () => {
      const aspect =
        img.naturalWidth > 0 && img.naturalHeight > 0
          ? img.naturalWidth / img.naturalHeight
          : 1;
      setState((prev) => ({
        ...prev,
        wallpaper: {
          ...prev.wallpaper,
          imageUrl: objectUrl,
          fileName: file.name,
          naturalAspect: aspect,
        },
      }));
      showToast(`Applied wallpaper: ${file.name}`);
    };
    img.src = objectUrl;
  };

  const handleClearWallpaper = () => {
    if (wallpaperUrlRef.current) {
      URL.revokeObjectURL(wallpaperUrlRef.current);
      wallpaperUrlRef.current = null;
    }
    setState((prev) => ({
      ...prev,
      wallpaper: {
        ...prev.wallpaper,
        imageUrl: null,
        fileName: '',
      },
    }));
  };

  const handleExportPng = () => {
    if (!sceneRef.current) return;
    const dataUrl = sceneRef.current.exportSnapshotPng();
    const link = document.createElement('a');
    const fileTag =
      state.gangCount === 1
        ? focusedDeviceSku
        : `${wallplateSku}-${state.gangCount}gang`;
    link.href = dataUrl;
    link.download = `lutron-${fileTag}.png`;
    link.click();
    showToast(`Saved lutron-${fileTag}.png`);
  };

  const isDarkRoom = state.roomLight <= 25;

  return (
    <div className="studio-shell">
      <main className="viewport-stage">
        {/* Three.js Photorealistic Canvas */}
        <div
          ref={canvasMountRef}
          className="canvas-mount"
          role="img"
          aria-label={`Interactive 3D ${state.gangCount}-gang Lutron wallplate in ${finish.name} finish`}
        />

        {/* Top-Left Architectural Spec Readout */}
        <header className="spec-overlay">
          <div className="spec-header-row">
            <h1 className="spec-title">{headerTitle}</h1>
            <span
              className="sku-badge"
              title={
                state.gangCount === 1
                  ? 'Lutron Device Model Number'
                  : 'Lutron Multi-Gang Wallplate Model Number'
              }
            >
              {state.gangCount === 1 ? focusedDeviceSku : wallplateSku}
            </span>
            {state.gangCount > 1 && (
              <span
                className="sku-badge sku-badge--sub"
                title={`Gang ${focusedGangIdx + 1} Device Model Number`}
              >
                G{focusedGangIdx + 1}: {focusedDeviceSku}
              </span>
            )}
          </div>
          <div className="spec-meta">
            <span>
              {state.gangCount === 1
                ? focusedSpec.name
                : `${state.gangCount}-Gang · G${focusedGangIdx + 1} ${focusedSpec.name}`}
            </span>
            <span className="spec-meta-sep">·</span>
            <span>
              {finish.name} ({finishCodeDisplay})
            </span>
            <span className="spec-meta-sep">·</span>
            <span>
              {getWallplateDimensionsLabel(state.style, state.gangCount)}
            </span>
          </div>
        </header>

        {/* Live Feedback Toast */}
        {toastMsg && (
          <div className="status-toast" role="status" aria-live="polite">
            <span className="status-toast-dot" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Reopen Inspector Button when Collapsed */}
        {panelCollapsed && (
          <button
            type="button"
            id="open-inspector-btn"
            className="panel-toggle-fab"
            onClick={() => setPanelCollapsed(false)}
          >
            <SlidersHorizontal size={15} />
            <span>Configure</span>
          </button>
        )}

        {/* Bottom-Left Controls Hint */}
        <div className="viewport-hint">
          Drag to orbit · Click paddles, light bars &amp; buttons
        </div>

        {/* Bottom-Center Studio Camera & Action Dock */}
        <nav
          className="studio-dock"
          aria-label="Camera views and export actions"
        >
          <div className="dock-group" role="group" aria-label="Camera presets">
            <button
              type="button"
              id="cam-hero"
              className="dock-btn"
              aria-pressed={activeCamera === 'hero'}
              onClick={() => handleCameraPreset('hero')}
            >
              <Camera size={13} />
              <span>3/4</span>
            </button>
            <button
              type="button"
              id="cam-front"
              className="dock-btn"
              aria-pressed={activeCamera === 'front'}
              onClick={() => handleCameraPreset('front')}
            >
              <span>Front</span>
            </button>
            <button
              type="button"
              id="cam-side"
              className="dock-btn"
              aria-pressed={activeCamera === 'side'}
              onClick={() => handleCameraPreset('side')}
            >
              <span>Profile</span>
            </button>
            <button
              type="button"
              id="cam-macro"
              className="dock-btn"
              aria-pressed={activeCamera === 'macro'}
              onClick={() => handleCameraPreset('macro')}
            >
              <span>Macro</span>
            </button>
          </div>

          <span className="dock-divider" aria-hidden="true" />

          <div className="dock-group">
            <button
              type="button"
              id="quick-night-btn"
              className="dock-btn"
              aria-pressed={isDarkRoom}
              onClick={handleQuickNightToggle}
              title="Toggle Daylight / Dark Room backlight preview"
            >
              {isDarkRoom ? <Moon size={13} /> : <Sun size={13} />}
              <span>{isDarkRoom ? 'Night' : 'Day'}</span>
            </button>
            <button
              type="button"
              id="share-url-btn"
              className="dock-btn"
              onClick={handleCopyShareUrl}
              title="Copy shareable configuration link"
            >
              <Share2 size={13} />
              <span>Share</span>
            </button>
            <button
              type="button"
              id="export-png-btn"
              className="dock-btn dock-btn--primary"
              onClick={handleExportPng}
              title="Download high-resolution PNG snapshot"
            >
              <Download size={13} />
              <span>PNG</span>
            </button>
          </div>
        </nav>
      </main>

      {/* Collapsible Right Studio Inspector */}
      <ControlPanel
        state={state}
        collapsed={panelCollapsed}
        onToggleCollapse={() => setPanelCollapsed((c) => !c)}
        onChangeGangCount={handleGangCountChange}
        onSelectGang={(idx) =>
          setState((p) => ({ ...p, selectedGangIndex: idx }))
        }
        onChangeStyle={handleStyleChange}
        onChangeGangDevice={handleGangDeviceChange}
        onChangeFinish={handleFinishChange}
        onChangeLabel={handleLabelChange}
        onApplyRoomPreset={handleApplyRoomPreset}
        onToggleLed={handleToggleLed}
        onToggleDevicePower={handleToggleDevicePower}
        onChangeDeviceLevel={handleChangeDeviceLevel}
        onChangeAlignment={(textAlignment: TextAlignment) =>
          setState((p) => ({ ...p, textAlignment }))
        }
        onChangeCasing={(textCasing: TextCasing) =>
          setState((p) => ({ ...p, textCasing }))
        }
        onChangeRoomLight={(roomLight) =>
          setState((p) => ({ ...p, roomLight }))
        }
        onChangeBacklight={(backlight) =>
          setState((p) => ({ ...p, backlight }))
        }
        onSelectWallPreset={(wallPresetId, wallColor) => {
          handleClearWallpaper();
          setState((p) => ({
            ...p,
            wallPresetId,
            wallColor,
            wallpaper: { ...p.wallpaper, imageUrl: null, fileName: '' },
          }));
        }}
        onChangeWallColor={(wallColor) => {
          handleClearWallpaper();
          setState((p) => ({
            ...p,
            wallColor,
            wallpaper: { ...p.wallpaper, imageUrl: null, fileName: '' },
          }));
        }}
        onUploadWallpaper={handleUploadWallpaper}
        onClearWallpaper={handleClearWallpaper}
        onChangeWallpaperScale={(repeatWidthInches) =>
          setState((p) => ({
            ...p,
            wallpaper: { ...p.wallpaper, repeatWidthInches },
          }))
        }
        onChangeWallpaperRepeatMode={(repeatMode: WallpaperRepeatMode) =>
          setState((p) => ({
            ...p,
            wallpaper: { ...p.wallpaper, repeatMode },
          }))
        }
      />
    </div>
  );
}
