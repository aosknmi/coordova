import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  HelpCircle,
  Info,
  RotateCcw,
  Sliders,
  Smartphone,
  Sun,
  User,
  WifiOff,
} from 'lucide-react';
import {
  AREA_UNIT_DEFS,
  AngleFormat,
  AreaConvertUnit,
  BearingSystem,
  DistanceUnit,
} from '../../domain/surveying/index.ts';
import {
  CoordovaPreferences,
  DistancePrecisionDigits,
  PrecisionDigits,
} from '../../data/preferencesStorage.ts';
import { usePWAInstall } from '../../hooks/usePWAInstall.ts';
import { CoordovaLogo } from '../layout/CoordovaLogo.tsx';

interface ProfileScreenProps {
  preferences: CoordovaPreferences;
  projectCount: number;
  computationCount: number;
  reportCount: number;
  onUpdatePreferences: (next: CoordovaPreferences) => boolean | void;
  onResetPreferences: () => boolean | void;
}

const HELP_TOPICS: Array<{ id: string; title: string; body: string }> = [
  {
    id: 'conventions',
    title: 'Bearing & Coordinate Sign Conventions',
    body:
      'Whole Circle Bearings (WCB) are measured clockwise from North (0°–360°). Departure ΔE = D × sin(WCB) is positive East; Latitude ΔN = D × cos(WCB) is positive North. Quadrantal Bearings (QB) convert cleanly to WCB before any trigonometric computation.',
  },
  {
    id: 'traverse',
    title: 'Traverse Computation & Adjustment Rules',
    body:
      'Sequential Traverse propagates coordinates leg-by-leg from a known starting station. Module 5 separates Stage 1 (optional weighted/equal angular balancing when observed angles and control bearings are supplied) from Stage 2 (Bowditch / Compass Rule weighted by leg length, or Transit Rule weighted by |ΔN| and |ΔE|).',
  },
  {
    id: 'area',
    title: 'Area Computation (Shoelace) Topology Rules',
    body:
      'Module 10 automatically closes the last vertex back to Vertex 1 and computes 2A using mean-shifted planar coordinates (u, v) for numerical stability on UTM Eastings/Northings. Anticlockwise loops yield positive signed area (+); Clockwise loops yield negative signed area (−). Self-intersecting loops trigger explicit topology warnings.',
  },
  {
    id: 'offline',
    title: 'Offline Operation & Local Project Storage',
    body:
      'All calculations run deterministically in Double precision on your device with zero external API calls. Projects, saved calculations, preferences, and generated report snapshots are persisted locally in browser storage.',
  },
];

const AREA_PREF_UNITS: AreaConvertUnit[] = [
  AreaConvertUnit.SQ_METRES,
  AreaConvertUnit.HECTARES,
  AreaConvertUnit.ACRES,
  AreaConvertUnit.SQ_FEET,
  AreaConvertUnit.SQ_KILOMETRES,
];

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  preferences,
  projectCount,
  computationCount,
  reportCount,
  onUpdatePreferences,
  onResetPreferences,
}) => {
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [installNotice, setInstallNotice] = useState<string | null>(null);
  const [openHelpId, setOpenHelpId] = useState<string | null>('conventions');
  const pwa = usePWAInstall();

  const updateField = <K extends keyof CoordovaPreferences>(
    key: K,
    value: CoordovaPreferences[K]
  ) => {
    const next = { ...preferences, [key]: value };
    const ok = onUpdatePreferences(next);
    if (ok === false) {
      setSavedToast(null);
      setSaveError('Unable to persist preference changes to offline browser storage.');
      return;
    }
    setSaveError(null);
    setSavedToast('Preferences saved locally.');
  };

  const handleInstallClick = async () => {
    const accepted = await pwa.promptInstall();
    setInstallNotice(
      accepted
        ? 'COORDOVA installed for standalone offline field launch.'
        : 'Installation dismissed. You can install COORDOVA later from this panel.'
    );
  };

  return (
    <div className="space-y-6">
      {/* Branding & Local Storage Summary */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#102B46] flex items-center justify-center shrink-0">
              <CoordovaLogo className="w-8 h-8" inverted />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#102B46]">COORDOVA</h1>
              <p className="text-sm text-[#18987F] font-medium">
                Precision in Every Coordinate.
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Professional Offline Surveying &amp; Geospatial Computation Toolkit
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:min-w-[270px]">
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2 text-center">
              <div className="text-base font-bold font-mono tabular-nums text-[#102B46]">
                {projectCount}
              </div>
              <div className="text-[11px] text-slate-500">Projects</div>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2 text-center">
              <div className="text-base font-bold font-mono tabular-nums text-[#102B46]">
                {computationCount}
              </div>
              <div className="text-[11px] text-slate-500">Records</div>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2 text-center">
              <div className="text-base font-bold font-mono tabular-nums text-[#102B46]">
                {reportCount}
              </div>
              <div className="text-[11px] text-slate-500">Reports</div>
            </div>
          </div>
        </div>
      </section>

      {saveError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-800 flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{saveError}</span>
          </span>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            className="text-rose-700 hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {savedToast && (
        <div className="rounded-xl bg-[#E9F8F5] border border-[#20B89A]/40 px-4 py-2.5 text-xs font-semibold text-[#102B46] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4 text-[#18987F]" />
            <span>{savedToast}</span>
          </span>
          <button
            type="button"
            onClick={() => setSavedToast(null)}
            className="text-[#18987F] hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Surveyor Identity + Default Units & Precision */}
        <div className="lg:col-span-7 space-y-5">
          {/* Surveyor Profile Info (used in greeting & report metadata defaults) */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <User className="w-4 h-4 text-[#18987F]" />
              <h2 className="text-base font-bold text-[#102B46]">Surveyor Profile</h2>
            </div>
            <p className="text-xs text-slate-500">
              Used to personalize your dashboard greeting and prefill Survey Report preparation metadata.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="pref-surveyor-name"
                  className="block text-xs font-semibold text-[#102B46] mb-1.5"
                >
                  Surveyor / Engineer Name
                </label>
                <input
                  id="pref-surveyor-name"
                  type="text"
                  value={preferences.surveyorName}
                  onChange={(e) => updateField('surveyorName', e.target.value)}
                  placeholder="e.g. A. Mensah, ANIS"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                />
              </div>
              <div>
                <label
                  htmlFor="pref-organization"
                  className="block text-xs font-semibold text-[#102B46] mb-1.5"
                >
                  Practice / Institution
                </label>
                <input
                  id="pref-organization"
                  type="text"
                  value={preferences.organization}
                  onChange={(e) => updateField('organization', e.target.value)}
                  placeholder="e.g. Geomatics & Survey Division"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none focus:ring-2 focus:ring-[#20B89A]/25"
                />
              </div>
            </div>
          </section>

          {/* Default Measurement Units & Display Precision */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Sliders className="w-4 h-4 text-[#18987F]" />
                <h2 className="text-base font-bold text-[#102B46]">
                  Default Units &amp; Display Precision
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  const ok = onResetPreferences();
                  if (ok === false) {
                    setSavedToast(null);
                    setSaveError('Unable to restore defaults in offline browser storage.');
                  } else {
                    setSaveError(null);
                    setSavedToast('Preferences restored to standard defaults.');
                  }
                }}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 hover:text-[#102B46] hover:border-slate-300"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Default Bearing System */}
              <div>
                <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                  Default Bearing System
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                  <button
                    type="button"
                    onClick={() => updateField('defaultBearingSystem', BearingSystem.WCB)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                      preferences.defaultBearingSystem === BearingSystem.WCB
                        ? 'bg-[#102B46] text-white'
                        : 'text-slate-600 hover:text-[#102B46]'
                    }`}
                  >
                    WCB (0°–360°)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField('defaultBearingSystem', BearingSystem.QB)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                      preferences.defaultBearingSystem === BearingSystem.QB
                        ? 'bg-[#102B46] text-white'
                        : 'text-slate-600 hover:text-[#102B46]'
                    }`}
                  >
                    QB (0°–90°)
                  </button>
                </div>
              </div>

              {/* Default Angle Format */}
              <div>
                <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                  Default Angle Input Format
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F4F6F9] rounded-xl">
                  <button
                    type="button"
                    onClick={() => updateField('defaultAngleFormat', AngleFormat.DECIMAL)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                      preferences.defaultAngleFormat === AngleFormat.DECIMAL
                        ? 'bg-[#102B46] text-white'
                        : 'text-slate-600 hover:text-[#102B46]'
                    }`}
                  >
                    Decimal (°)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateField('defaultAngleFormat', AngleFormat.DMS)}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                      preferences.defaultAngleFormat === AngleFormat.DMS
                        ? 'bg-[#102B46] text-white'
                        : 'text-slate-600 hover:text-[#102B46]'
                    }`}
                  >
                    DMS (° &apos; &quot;)
                  </button>
                </div>
              </div>

              {/* Default Distance Unit */}
              <div>
                <label
                  htmlFor="pref-distance-unit"
                  className="block text-xs font-semibold text-[#102B46] mb-1.5"
                >
                  Default Traverse Distance Unit
                </label>
                <select
                  id="pref-distance-unit"
                  value={preferences.defaultDistanceUnit}
                  onChange={(e) =>
                    updateField('defaultDistanceUnit', e.target.value as DistanceUnit)
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm font-medium text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                >
                  <option value={DistanceUnit.METRES}>Metres (m)</option>
                  <option value={DistanceUnit.KILOMETRES}>Kilometres (km)</option>
                </select>
              </div>

              {/* Default Area Unit */}
              <div>
                <label
                  htmlFor="pref-area-unit"
                  className="block text-xs font-semibold text-[#102B46] mb-1.5"
                >
                  Default Area Display Unit
                </label>
                <select
                  id="pref-area-unit"
                  value={preferences.defaultAreaUnit}
                  onChange={(e) =>
                    updateField('defaultAreaUnit', e.target.value as AreaConvertUnit)
                  }
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 py-2 text-sm font-medium text-[#102B46] focus:bg-white focus:border-[#20B89A] focus:outline-none"
                >
                  {AREA_PREF_UNITS.map((u) => {
                    const def = AREA_UNIT_DEFS[u];
                    return (
                      <option key={u} value={u}>
                        {def.name} ({def.symbol})
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Display Precision Selectors */}
            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                  Coordinate Display Precision
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {([2, 3, 4, 6] as PrecisionDigits[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => updateField('coordinatePrecision', p)}
                      className={`min-h-[40px] rounded-xl border text-xs font-mono font-semibold transition-colors ${
                        preferences.coordinatePrecision === p
                          ? 'bg-[#20B89A] border-[#20B89A] text-white'
                          : 'bg-[#F8FAFC] border-slate-200 text-[#102B46] hover:border-slate-300'
                      }`}
                    >
                      {p} dp
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#102B46] mb-1.5">
                  Distance Display Precision
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([2, 3, 4] as DistancePrecisionDigits[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => updateField('distancePrecision', p)}
                      className={`min-h-[40px] rounded-xl border text-xs font-mono font-semibold transition-colors ${
                        preferences.distancePrecision === p
                          ? 'bg-[#20B89A] border-[#20B89A] text-white'
                          : 'bg-[#F8FAFC] border-slate-200 text-[#102B46] hover:border-slate-300'
                      }`}
                    >
                      {p} dp
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-500">
              All internal computations remain full Double precision regardless of display rounding.
            </p>
          </section>
        </div>

        {/* Right: Offline PWA Install, Appearance, Help & Guidance, About */}
        <div className="lg:col-span-5 space-y-5">
          {/* Offline Cold-Start & PWA Installation */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <WifiOff className="w-4 h-4 text-[#18987F]" />
                <h2 className="text-base font-bold text-[#102B46]">
                  Offline App &amp; Installation
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-[#18987F] whitespace-nowrap">
                {pwa.isInstalled
                  ? 'Installed'
                  : pwa.offlineReady
                    ? 'Cached Offline'
                    : 'Offline Ready'}
              </span>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 text-[#102B46] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-xs font-bold text-[#102B46]">
                    Zero-Network Cold-Start Bundle
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Application scripts, mathematical engines, icons, and styling are packaged for
                    offline field execution. Local system UI and monospace font fallbacks keep every
                    worksheet legible without internet access.
                  </p>
                </div>
              </div>

              {pwa.canInstall ? (
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#102B46] text-white text-xs font-semibold px-4 py-2 hover:bg-[#183B5E] transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#20B89A]" />
                  <span>Install COORDOVA App</span>
                </button>
              ) : pwa.isIOS ? (
                <p className="text-[11px] font-medium text-[#102B46] bg-white border border-slate-200 rounded-lg px-3 py-2">
                  On iOS Safari, open Share and choose &ldquo;Add to Home Screen&rdquo; to launch
                  COORDOVA offline as a standalone field app.
                </p>
              ) : pwa.isInstalled ? (
                <p className="text-[11px] font-medium text-[#18987F] bg-[#E9F8F5] border border-[#20B89A]/30 rounded-lg px-3 py-2">
                  Running in standalone installed app mode with offline cache support.
                </p>
              ) : (
                <p className="text-[11px] text-slate-500">
                  When opened in a Chromium or mobile browser, use the browser Install / Add to Home
                  Screen action to pin COORDOVA for one-tap offline launch.
                </p>
              )}

              {installNotice && (
                <p className="text-[11px] font-medium text-[#18987F]">{installNotice}</p>
              )}
            </div>
          </section>

          {/* Theme / Appearance Info */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <Sun className="w-4 h-4 text-[#18987F]" />
              <h2 className="text-base font-bold text-[#102B46]">Appearance</h2>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#102B46]">Daylight Field Theme (Light)</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  High-contrast Navy &amp; White surfaces tuned for outdoor survey legibility.
                </div>
              </div>
              <span className="text-xs font-semibold text-[#18987F] whitespace-nowrap">
                Active
              </span>
            </div>
          </section>

          {/* Help & User Guidance */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <HelpCircle className="w-4 h-4 text-[#18987F]" />
              <h2 className="text-base font-bold text-[#102B46]">Help &amp; User Guidance</h2>
            </div>
            <div className="divide-y divide-slate-100">
              {HELP_TOPICS.map((topic) => {
                const isOpen = openHelpId === topic.id;
                return (
                  <div key={topic.id} className="py-2.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setOpenHelpId(isOpen ? null : topic.id)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-2 text-left py-1 text-xs font-bold text-[#102B46] hover:text-[#18987F]"
                    >
                      <span>{topic.title}</span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0 text-slate-400" />
                      )}
                    </button>
                    {isOpen && (
                      <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                        {topic.body}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* About & Version */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <Info className="w-4 h-4 text-[#18987F]" />
              <h2 className="text-base font-bold text-[#102B46]">About COORDOVA</h2>
            </div>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="py-2 flex items-center justify-between gap-3">
                <dt className="text-slate-500">Application</dt>
                <dd className="font-semibold text-[#102B46]">COORDOVA Surveying Toolkit</dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-3">
                <dt className="text-slate-500">Version</dt>
                <dd className="font-mono tabular-nums font-semibold text-[#102B46]">1.0.0</dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-3">
                <dt className="text-slate-500">Active Modules</dt>
                <dd className="font-semibold text-[#102B46]">Modules 1–13 Ready</dd>
              </div>
              <div className="py-2 flex items-center justify-between gap-3">
                <dt className="text-slate-500">Computation Engine</dt>
                <dd className="font-semibold text-[#102B46]">Double-Precision Offline</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
};
