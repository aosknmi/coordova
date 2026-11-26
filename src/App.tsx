import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Download,
  FileText,
  FolderKanban,
  Home,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  AppRoute,
  BearingResult,
  CoordinateResult,
  DistanceResult,
  HorizontalCurveInput,
  HorizontalCurveResult,
  LevellingInput,
  LevellingResult,
  PolygonAreaInput,
  PolygonAreaResult,
  ReportMetadata,
  ReportType,
  SavedComputation,
  SavedSurveyReport,
  SurveyProject,
  SurveyValidationError,
  TOOL_MODULES,
  TopLevelTab,
  TransformationInput,
  TransformationResult,
  TraverseAdjustmentInput,
  TraverseAdjustmentResult,
  TraverseInput,
  TraverseResult,
} from './domain/surveying/index.ts';
import {
  SavedHorizontalCurveRecord,
  SavedLevellingRecord,
  SavedSettingOutRecord,
  SettingOutPersistenceParams,
  SettingOutWriteResult,
  createProjectChecked,
  deleteComputationChecked,
  deleteProjectChecked,
  deleteSettingOutComputationChecked,
  duplicateSettingOutComputationChecked,
  getProjectStorageDiagnostics,
  loadActiveProjectId,
  loadComputationsChecked,
  loadProjectsChecked,
  saveActiveProjectIdChecked,
  saveAreaComputationChecked,
  saveBearingComputationChecked,
  saveCoordinateComputationChecked,
  saveDistanceComputationChecked,
  saveHorizontalCurveComputationChecked,
  saveLevellingComputationChecked,
  saveSettingOutComputationChecked,
  saveTransformationComputationChecked,
  saveTraverseAdjustmentComputationChecked,
  saveTraverseComputationChecked,
  updateHorizontalCurveComputationChecked,
  updateLevellingComputationChecked,
  updateProjectChecked,
  updateSettingOutComputationChecked,
} from './data/projectStorage.ts';
import {
  deleteSavedReportChecked,
  duplicateSavedReportChecked,
  loadSavedReportsChecked,
  recordReportExportChecked,
  renameSavedReportChecked,
  saveNewReportChecked,
  updateSavedReportMetadataChecked,
} from './data/reportStorage.ts';
import {
  CoordovaPreferences,
  loadPreferencesChecked,
  resetPreferencesChecked,
  savePreferencesChecked,
} from './data/preferencesStorage.ts';
import { usePWAInstall } from './hooks/usePWAInstall.ts';
import { CoordovaLogo } from './components/layout/CoordovaLogo.tsx';
import { QuickCalcModal } from './components/layout/QuickCalcModal.tsx';
import { DashboardScreen } from './components/modules/DashboardScreen.tsx';
import { ProjectsScreen } from './components/modules/ProjectsScreen.tsx';
import { ToolsScreen } from './components/modules/ToolsScreen.tsx';
import { ProfileScreen } from './components/modules/ProfileScreen.tsx';
import { CoordinateCalculatorScreen } from './components/modules/CoordinateCalculatorScreen.tsx';
import { BearingCalculatorScreen } from './components/modules/BearingCalculatorScreen.tsx';
import { DistanceCalculatorScreen } from './components/modules/DistanceCalculatorScreen.tsx';
import { TraverseScreen } from './components/modules/TraverseScreen.tsx';
import { TraverseAdjustmentScreen } from './components/modules/TraverseAdjustmentScreen.tsx';
import { SurveyReportsScreen } from './components/modules/SurveyReportsScreen.tsx';
import { UnitConverterScreen } from './components/modules/UnitConverterScreen.tsx';
import { FormulaLibraryScreen } from './components/modules/FormulaLibraryScreen.tsx';
import { CoordinateTransformScreen } from './components/modules/CoordinateTransformScreen.tsx';
import { AreaComputationScreen } from './components/modules/AreaComputationScreen.tsx';
import { HorizontalCurveScreen } from './components/modules/HorizontalCurveScreen.tsx';
import { LevellingScreen } from './components/modules/LevellingScreen.tsx';
import { SettingOutScreen } from './components/modules/SettingOutScreen.tsx';

const TOP_LEVEL_TABS: { id: TopLevelTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'tools', label: 'Tools', icon: Wrench },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'profile', label: 'Profile', icon: User },
];

function isTopLevelTab(route: AppRoute): route is TopLevelTab {
  return (
    route === 'home' ||
    route === 'projects' ||
    route === 'tools' ||
    route === 'reports' ||
    route === 'profile'
  );
}

export default function App() {
  const [routeHistory, setRouteHistory] = useState<AppRoute[]>(['home']);
  const route: AppRoute = routeHistory[routeHistory.length - 1] ?? 'home';

  const [projects, setProjects] = useState<SurveyProject[]>(
    () => loadProjectsChecked().projects
  );
  const [activeProjectId, setActiveProjectId] = useState<string>(() =>
    loadActiveProjectId(loadProjectsChecked().projects)
  );
  const [computations, setComputations] = useState<SavedComputation[]>(
    () => loadComputationsChecked().computations
  );
  const [reports, setReports] = useState<SavedSurveyReport[]>(
    () => loadSavedReportsChecked().reports
  );
  const [preferences, setPreferences] = useState<CoordovaPreferences>(
    () => loadPreferencesChecked().value
  );

  const [storageError, setStorageError] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const diag = getProjectStorageDiagnostics();
    const repRes = loadSavedReportsChecked();
    const prefRes = loadPreferencesChecked();
    const errs = [...diag.errors];
    if (!repRes.ok && repRes.error) errs.push(repRes.error);
    if (!prefRes.ok && prefRes.error) errs.push(prefRes.error);
    return errs.length > 0 ? errs[0] : null;
  });
  const [storageWarning, setStorageWarning] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const diag = getProjectStorageDiagnostics();
    const repRes = loadSavedReportsChecked();
    const warns = [...diag.warnings];
    if (repRes.ok && repRes.error) warns.push(repRes.error);
    return warns.length > 0 ? warns[0] : null;
  });

  const pwa = usePWAInstall();

  const [quickCalcOpen, setQuickCalcOpen] = useState(false);
  const [openCreateProjectTrigger, setOpenCreateProjectTrigger] = useState(0);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  const loadTokenRef = useRef(0);
  const [loadedCoordinate, setLoadedCoordinate] = useState<CoordinateResult | null>(null);
  const [loadedBearing, setLoadedBearing] = useState<{
    token: number;
    result: BearingResult;
  } | null>(null);
  const [loadedDistance, setLoadedDistance] = useState<DistanceResult | null>(null);
  const [loadedTraverse, setLoadedTraverse] = useState<{
    input: TraverseInput;
    result: TraverseResult;
  } | null>(null);
  const [loadedAdjustment, setLoadedAdjustment] = useState<{
    input: TraverseAdjustmentInput;
    result: TraverseAdjustmentResult;
  } | null>(null);
  const [loadedTransformation, setLoadedTransformation] = useState<{
    input: TransformationInput;
    result: TransformationResult;
  } | null>(null);
  const [loadedArea, setLoadedArea] = useState<{
    input: PolygonAreaInput;
    result: PolygonAreaResult;
  } | null>(null);
  const [loadedCurve, setLoadedCurve] = useState<{
    token: number;
    record: SavedHorizontalCurveRecord;
  } | null>(null);
  const [loadedLevelling, setLoadedLevelling] = useState<{
    token: number;
    record: SavedLevellingRecord;
  } | null>(null);
  const [loadedSettingOut, setLoadedSettingOut] = useState<{
    token: number;
    record: SavedSettingOutRecord;
  } | null>(null);

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];

  const clearLoadedModuleStates = () => {
    setLoadedCoordinate(null);
    setLoadedBearing(null);
    setLoadedDistance(null);
    setLoadedTraverse(null);
    setLoadedAdjustment(null);
    setLoadedTransformation(null);
    setLoadedArea(null);
    setLoadedCurve(null);
    setLoadedLevelling(null);
    setLoadedSettingOut(null);
  };

  const navigateTo = (nextRoute: AppRoute, preserveLoaded = false) => {
    if (!preserveLoaded) {
      clearLoadedModuleStates();
    }
    if (nextRoute !== 'reports') {
      setSelectedReportId(null);
    }
    setRouteHistory((prev) => {
      const current = prev[prev.length - 1];
      if (isTopLevelTab(nextRoute)) {
        if (current === nextRoute && prev.length === 1) return prev;
        return [nextRoute];
      }
      if (current === nextRoute) return prev;
      return [...prev, nextRoute];
    });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const goBack = () => {
    setRouteHistory((prev) => {
      if (prev.length <= 1) return ['tools'];
      return prev.slice(0, -1);
    });
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const activeModuleMeta = useMemo(() => {
    if (isTopLevelTab(route)) return null;
    return TOOL_MODULES.find((m) => m.route === route) ?? null;
  }, [route]);

  const activeTopTab: TopLevelTab = useMemo(() => {
    if (isTopLevelTab(route)) return route;
    return 'tools';
  }, [route]);

  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    const st = saveActiveProjectIdChecked(projectId);
    if (!st.ok) {
      setStorageError(st.error || 'Failed to save active project selection.');
    } else {
      setStorageError(null);
    }
  };

  const handleCreateProject = (name: string, location: string): boolean => {
    const res = createProjectChecked(name, location);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to create project in offline storage.');
      return false;
    }
    setProjects(res.projects);
    setActiveProjectId(res.activeProjectId ?? res.projects[0].id);
    setStorageError(null);
    return true;
  };

  const handleUpdateProject = (id: string, name: string, location: string): boolean => {
    const res = updateProjectChecked(id, name, location);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to update project in offline storage.');
      return false;
    }
    setProjects(res.projects);
    setStorageError(null);
    return true;
  };

  const handleDeleteProject = (projectId: string): boolean => {
    const res = deleteProjectChecked(projectId);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to delete project from offline storage.');
      return false;
    }
    setProjects(res.projects);
    setComputations(res.computations);
    setActiveProjectId(res.activeProjectId);
    setStorageError(null);
    return true;
  };

  const refreshProjectsList = () => {
    setProjects(loadProjectsChecked().projects);
  };

  const handleSaveCoordinate = (result: CoordinateResult): boolean => {
    const res = saveCoordinateComputationChecked(activeProject.id, result);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to save Coordinate calculation.');
      return false;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return true;
  };

  const handleSaveBearing = (result: BearingResult): boolean => {
    const res = saveBearingComputationChecked(activeProject.id, result);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to save Bearing conversion.');
      return false;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return true;
  };

  const handleSaveDistance = (result: DistanceResult): boolean => {
    const res = saveDistanceComputationChecked(activeProject.id, result);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to save Distance calculation.');
      return false;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return true;
  };

  const handleSaveTraverse = (input: TraverseInput, result: TraverseResult): boolean => {
    const res = saveTraverseComputationChecked(activeProject.id, input, result);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to save Traverse calculation.');
      return false;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return true;
  };

  const handleSaveAdjustment = (
    input: TraverseAdjustmentInput,
    result: TraverseAdjustmentResult
  ): boolean => {
    const res = saveTraverseAdjustmentComputationChecked(activeProject.id, input, result);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to save Traverse Adjustment.');
      return false;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return true;
  };

  const handleSaveTransformation = (
    input: TransformationInput,
    result: TransformationResult
  ): boolean => {
    const res = saveTransformationComputationChecked(activeProject.id, input, result);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to save Coordinate Transformation.');
      return false;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return true;
  };

  const handleSaveArea = (input: PolygonAreaInput, result: PolygonAreaResult): boolean => {
    const res = saveAreaComputationChecked(activeProject.id, input, result);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to save Polygon Area calculation.');
      return false;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return true;
  };

  const handleSaveHorizontalCurve = (
    projectId: string,
    input: HorizontalCurveInput,
    result: HorizontalCurveResult,
    computationName: string
  ): SavedHorizontalCurveRecord | null => {
    const res = saveHorizontalCurveComputationChecked(
      projectId,
      input,
      result,
      computationName
    );
    if (!res.ok || !res.record) {
      setStorageError(res.error || 'Failed to save Horizontal Curve computation.');
      return null;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return res.record;
  };

  const handleUpdateHorizontalCurve = (
    recordId: string,
    projectId: string,
    input: HorizontalCurveInput,
    result: HorizontalCurveResult,
    computationName: string
  ): SavedHorizontalCurveRecord | null => {
    const res = updateHorizontalCurveComputationChecked(
      recordId,
      projectId,
      input,
      result,
      computationName
    );
    if (!res.ok || !res.record) {
      setStorageError(res.error || 'Failed to update Horizontal Curve computation.');
      return null;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return res.record;
  };

  const handleSaveLevelling = (
    projectId: string,
    input: LevellingInput,
    result: LevellingResult,
    computationName: string,
    adjustmentTolerance?: number | null
  ): SavedLevellingRecord | null => {
    const res = saveLevellingComputationChecked(
      projectId,
      input,
      result,
      computationName,
      adjustmentTolerance
    );
    if (!res.ok || !res.record) {
      setStorageError(res.error || 'Failed to save Levelling computation.');
      return null;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return res.record;
  };

  const handleUpdateLevelling = (
    recordId: string,
    projectId: string,
    input: LevellingInput,
    result: LevellingResult,
    computationName: string,
    adjustmentTolerance?: number | null
  ): SavedLevellingRecord | null => {
    const res = updateLevellingComputationChecked(
      recordId,
      projectId,
      input,
      result,
      computationName,
      adjustmentTolerance
    );
    if (!res.ok || !res.record) {
      setStorageError(res.error || 'Failed to update Levelling computation.');
      return null;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return res.record;
  };

  const handleSaveSettingOut = (
    params: SettingOutPersistenceParams
  ): SettingOutWriteResult => {
    const res = saveSettingOutComputationChecked(params);
    if (res.ok) {
      setComputations(res.computations);
      refreshProjectsList();
      setStorageError(null);
    } else if (res.error) {
      setStorageError(res.error);
    }
    return res;
  };

  const handleUpdateSettingOut = (
    recordId: string,
    params: SettingOutPersistenceParams
  ): SettingOutWriteResult => {
    const res = updateSettingOutComputationChecked(recordId, params);
    if (res.ok) {
      setComputations(res.computations);
      refreshProjectsList();
      setStorageError(null);
    } else if (res.error) {
      setStorageError(res.error);
    }
    return res;
  };

  const handleDuplicateSettingOut = (recordId: string): SettingOutWriteResult => {
    const res = duplicateSettingOutComputationChecked(recordId);
    if (res.ok) {
      setComputations(res.computations);
      refreshProjectsList();
      setStorageError(null);
    } else if (res.error) {
      setStorageError(res.error);
    }
    return res;
  };

  const handleDeleteSavedSettingOut = (recordId: string) => {
    const res = deleteSettingOutComputationChecked(recordId);
    if (res.ok) {
      setComputations(res.computations);
      refreshProjectsList();
      setStorageError(null);
    } else if (res.error) {
      setStorageError(res.error);
    }
    return res;
  };

  const handleDeleteComputation = (id: string): boolean => {
    const res = deleteComputationChecked(id);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to delete computation from offline storage.');
      return false;
    }
    setComputations(res.computations);
    refreshProjectsList();
    setStorageError(null);
    return true;
  };

  const handleLoadComputation = (comp: SavedComputation) => {
    clearLoadedModuleStates();
    if (comp.type === 'COORDINATE') {
      setLoadedCoordinate({ ...comp.result });
      navigateTo('coordinate', true);
    } else if (comp.type === 'BEARING') {
      setLoadedBearing({
        token: ++loadTokenRef.current,
        result: { ...comp.result },
      });
      navigateTo('bearing', true);
    } else if (comp.type === 'DISTANCE') {
      setLoadedDistance({ ...comp.result });
      navigateTo('distance', true);
    } else if (comp.type === 'TRAVERSE') {
      setLoadedTraverse({ input: comp.input, result: comp.result });
      navigateTo('traverse', true);
    } else if (comp.type === 'TRAVERSE_ADJUSTMENT') {
      setLoadedAdjustment({ input: comp.input, result: comp.result });
      navigateTo('adjustment', true);
    } else if (comp.type === 'TRANSFORMATION') {
      setLoadedTransformation({ input: comp.input, result: comp.result });
      navigateTo('transformation', true);
    } else if (comp.type === 'AREA') {
      setLoadedArea({ input: comp.input, result: comp.result });
      navigateTo('area', true);
    } else if (comp.type === 'HORIZONTAL_CURVE') {
      setLoadedCurve({
        token: ++loadTokenRef.current,
        record: comp,
      });
      navigateTo('horizontal-curve', true);
    } else if (comp.type === 'LEVELLING') {
      setLoadedLevelling({
        token: ++loadTokenRef.current,
        record: comp,
      });
      navigateTo('levelling', true);
    } else if (comp.type === 'SETTING_OUT') {
      setLoadedSettingOut({
        token: ++loadTokenRef.current,
        record: comp,
      });
      navigateTo('setting-out', true);
    }
  };

  const handleCreateReport = (params: {
    reportType: ReportType;
    metadata: ReportMetadata;
    computations: SavedComputation[];
  }) => {
    const res = saveNewReportChecked(params);
    if (!res.ok) {
      const msg = res.error || 'Failed to save generated survey report to offline storage.';
      setStorageError(msg);
      throw new SurveyValidationError(msg);
    }
    setReports(res.all);
    setStorageError(null);
    return res.saved;
  };

  const handleUpdateReportMetadata = (reportId: string, metadata: ReportMetadata) => {
    const res = updateSavedReportMetadataChecked(reportId, metadata);
    if (!res.ok) {
      const msg = res.error || 'Failed to update saved survey report in offline storage.';
      setStorageError(msg);
      throw new SurveyValidationError(msg);
    }
    setReports(res.all);
    setStorageError(null);
    return res.updated;
  };

  const handleRenameReport = (reportId: string, newTitle: string) => {
    const res = renameSavedReportChecked(reportId, newTitle);
    if (!res.ok) {
      const msg = res.error || 'Failed to rename saved survey report in offline storage.';
      setStorageError(msg);
      throw new SurveyValidationError(msg);
    }
    setReports(res.all);
    setStorageError(null);
    return res.updated;
  };

  const handleDuplicateReport = (reportId: string) => {
    const res = duplicateSavedReportChecked(reportId);
    if (!res.ok) {
      const msg = res.error || 'Failed to duplicate saved survey report in offline storage.';
      setStorageError(msg);
      throw new SurveyValidationError(msg);
    }
    setReports(res.all);
    setStorageError(null);
    return res.duplicated;
  };

  const handleDeleteReport = (reportId: string): boolean => {
    const res = deleteSavedReportChecked(reportId);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to delete saved report from offline storage.');
      return false;
    }
    setReports(res.all);
    setStorageError(null);
    return true;
  };

  const handleRecordExport = (reportId: string, format: 'PDF' | 'CSV', filename: string) => {
    const res = recordReportExportChecked(reportId, format, filename);
    if (!res.ok) {
      setStorageError(res.error || 'Export completed, but export history could not be saved locally.');
      return;
    }
    setReports(res.all);
    setStorageError(null);
  };

  const handleUpdatePreferences = (next: CoordovaPreferences): boolean => {
    const res = savePreferencesChecked(next);
    if (!res.ok) {
      setStorageError(res.error || 'Failed to save preferences to offline storage.');
      return false;
    }
    setPreferences(res.preferences);
    setStorageError(null);
    return true;
  };

  const handleResetPreferences = (): boolean => {
    const res = resetPreferencesChecked();
    if (!res.ok) {
      setStorageError(res.error || 'Failed to restore preferences in offline storage.');
      return false;
    }
    setPreferences(res.preferences);
    setStorageError(null);
    return true;
  };

  const handleCreateNewProjectShortcut = () => {
    setOpenCreateProjectTrigger((n) => n + 1);
    navigateTo('projects');
  };

  const handleOpenReport = (reportId: string) => {
    setSelectedReportId(reportId);
    navigateTo('reports');
  };

  const savedTraversesForAdjustment = computations.filter(
    (c): c is Extract<SavedComputation, { type: 'TRAVERSE' }> => c.type === 'TRAVERSE'
  );

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#102B46] flex flex-col">
      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark or Mobile Module Back Bar */}
          <div className="flex items-center gap-2.5 min-w-0">
            {activeModuleMeta && (
              <button
                type="button"
                onClick={goBack}
                aria-label="Go back"
                className="md:hidden min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 bg-[#F8FAFC] flex items-center justify-center text-[#102B46] hover:border-[#20B89A]"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="flex items-center gap-2.5 text-left rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#20B89A] shrink-0"
            >
              <CoordovaLogo className="w-8 h-8 shrink-0" />
              <div className="min-w-0">
                <div className="text-base sm:text-lg font-bold tracking-tight text-[#102B46] leading-none">
                  COORDOVA
                </div>
                <div className="hidden sm:block text-[10px] font-medium text-[#18987F] mt-0.5 truncate">
                  {activeModuleMeta
                    ? `Module ${activeModuleMeta.moduleNumber} · ${activeModuleMeta.shortTitle}`
                    : 'Precision in Every Coordinate.'}
                </div>
              </div>
            </button>
          </div>

          {/* Zone 2: Clean 5-Destination Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            {TOP_LEVEL_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTopTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => navigateTo(tab.id)}
                  className={`py-1.5 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'text-[#102B46] font-semibold border-[#20B89A]'
                      : 'border-transparent hover:text-[#102B46]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-[#18987F]' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action (+ optional Install App when eligible) */}
          <div className="flex items-center gap-2 shrink-0">
            {pwa.canInstall && (
              <button
                type="button"
                onClick={() => void pwa.promptInstall()}
                aria-label="Install COORDOVA offline app"
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-[#102B46] hover:border-[#20B89A] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#18987F]" />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setQuickCalcOpen(true)}
              className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-[#102B46] text-white hover:bg-[#183B5E] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Calculator className="w-3.5 h-3.5 text-[#20B89A]" />
              <span className="hidden sm:inline">New Calculation</span>
              <span className="sm:hidden">New Calc</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-8 pb-24 md:pb-12">
        {storageError && (
          <div
            role="alert"
            className="mb-5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-800 flex items-center justify-between gap-3"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{storageError}</span>
            </span>
            <button
              type="button"
              aria-label="Dismiss storage error"
              onClick={() => setStorageError(null)}
              className="p-1 text-rose-700 hover:text-rose-900 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {storageWarning && (
          <div
            role="status"
            className="mb-5 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-medium text-amber-900 flex items-center justify-between gap-3"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{storageWarning}</span>
            </span>
            <button
              type="button"
              aria-label="Dismiss storage warning"
              onClick={() => setStorageWarning(null)}
              className="p-1 text-amber-800 hover:text-amber-950 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {route === 'home' && (
          <DashboardScreen
            activeProject={activeProject}
            projects={projects}
            computations={computations}
            reports={reports}
            preferences={preferences}
            onNavigate={navigateTo}
            onOpenQuickCalc={() => setQuickCalcOpen(true)}
            onCreateNewProjectShortcut={handleCreateNewProjectShortcut}
            onSelectProject={handleSelectProject}
            onLoadComputation={handleLoadComputation}
            onOpenReport={handleOpenReport}
          />
        )}

        {route === 'projects' && (
          <ProjectsScreen
            projects={projects}
            activeProjectId={activeProject.id}
            computations={computations}
            reports={reports}
            preferences={preferences}
            openCreateTrigger={openCreateProjectTrigger}
            onSelectProject={handleSelectProject}
            onCreateProject={handleCreateProject}
            onUpdateProject={handleUpdateProject}
            onDeleteProject={handleDeleteProject}
            onDeleteComputation={handleDeleteComputation}
            onLoadComputation={handleLoadComputation}
            onOpenReports={() => navigateTo('reports')}
          />
        )}

        {route === 'tools' && <ToolsScreen onOpenModule={navigateTo} />}

        {route === 'reports' && (
          <SurveyReportsScreen
            activeProject={activeProject}
            projects={projects}
            computations={computations}
            reports={reports}
            initialReportId={selectedReportId}
            defaultSurveyorName={preferences.surveyorName}
            defaultOrganization={preferences.organization}
            onCreateReport={handleCreateReport}
            onUpdateReportMetadata={handleUpdateReportMetadata}
            onRenameReport={handleRenameReport}
            onDuplicateReport={handleDuplicateReport}
            onDeleteReport={handleDeleteReport}
            onRecordExport={handleRecordExport}
            onOpenModule={navigateTo}
          />
        )}

        {route === 'profile' && (
          <ProfileScreen
            preferences={preferences}
            projectCount={projects.length}
            computationCount={computations.length}
            reportCount={reports.length}
            onUpdatePreferences={handleUpdatePreferences}
            onResetPreferences={handleResetPreferences}
          />
        )}

        {route === 'coordinate' && (
          <CoordinateCalculatorScreen
            initialLoad={loadedCoordinate}
            preferences={preferences}
            onBack={goBack}
            onSaveResult={handleSaveCoordinate}
          />
        )}

        {route === 'bearing' && (
          <BearingCalculatorScreen
            initialLoad={loadedBearing}
            preferences={preferences}
            onBack={goBack}
            onSaveResult={handleSaveBearing}
          />
        )}

        {route === 'distance' && (
          <DistanceCalculatorScreen
            initialLoad={loadedDistance}
            preferences={preferences}
            onBack={goBack}
            onSaveResult={handleSaveDistance}
          />
        )}

        {route === 'traverse' && (
          <TraverseScreen
            initialLoad={loadedTraverse}
            preferences={preferences}
            onBack={goBack}
            onSaveTraverse={handleSaveTraverse}
          />
        )}

        {route === 'adjustment' && (
          <TraverseAdjustmentScreen
            savedTraverses={savedTraversesForAdjustment}
            initialLoad={loadedAdjustment}
            preferences={preferences}
            onBack={goBack}
            onSaveAdjustment={handleSaveAdjustment}
          />
        )}

        {route === 'converter' && (
          <UnitConverterScreen preferences={preferences} onBack={goBack} />
        )}

        {route === 'formulas' && (
          <FormulaLibraryScreen onNavigate={navigateTo} onBack={goBack} />
        )}

        {route === 'transformation' && (
          <CoordinateTransformScreen
            savedComputations={computations}
            initialLoad={loadedTransformation}
            preferences={preferences}
            onBack={goBack}
            onSaveTransformation={handleSaveTransformation}
          />
        )}

        {route === 'area' && (
          <AreaComputationScreen
            savedComputations={computations}
            initialLoad={loadedArea}
            preferences={preferences}
            onBack={goBack}
            onSaveArea={handleSaveArea}
          />
        )}

        {route === 'horizontal-curve' && (
          <HorizontalCurveScreen
            preferences={preferences}
            projects={projects}
            activeProjectId={activeProject.id}
            savedComputations={computations}
            initialLoad={loadedCurve}
            onSaveCurve={handleSaveHorizontalCurve}
            onUpdateCurve={handleUpdateHorizontalCurve}
            onDeleteSavedCurve={handleDeleteComputation}
            onBack={goBack}
          />
        )}

        {route === 'levelling' && (
          <LevellingScreen
            preferences={preferences}
            projects={projects}
            activeProjectId={activeProject.id}
            savedComputations={computations}
            initialLoad={loadedLevelling}
            onSaveLevelling={handleSaveLevelling}
            onUpdateLevelling={handleUpdateLevelling}
            onDeleteSavedLevelling={handleDeleteComputation}
            onBack={goBack}
          />
        )}

        {route === 'setting-out' && (
          <SettingOutScreen
            preferences={preferences}
            projects={projects}
            activeProjectId={activeProject.id}
            savedComputations={computations}
            initialLoad={loadedSettingOut}
            defaultSurveyorName={preferences.surveyorName}
            defaultOrganization={preferences.organization}
            onSaveSettingOut={handleSaveSettingOut}
            onUpdateSettingOut={handleUpdateSettingOut}
            onDuplicateSettingOut={handleDuplicateSettingOut}
            onDeleteSavedSettingOut={handleDeleteSavedSettingOut}
            onSaveGeneratedReport={handleCreateReport}
            onOpenReport={handleOpenReport}
            onRecordExport={handleRecordExport}
            onBack={goBack}
          />
        )}
      </main>

      {/* Quick Calculation Launcher Modal */}
      <QuickCalcModal
        open={quickCalcOpen}
        onClose={() => setQuickCalcOpen(false)}
        onSelectModule={navigateTo}
      />

      {/* Bottom Navigation Bar (5 Clean Primary Destinations Only) */}
      <nav
        aria-label="Bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {TOP_LEVEL_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTopTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateTo(tab.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors ${
                  active ? 'text-[#102B46]' : 'text-slate-500 hover:text-[#102B46]'
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-full transition-colors ${
                    active ? 'bg-[#20B89A]/15 text-[#18987F]' : ''
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span
                  className={`text-[10.5px] tracking-tight mt-0.5 whitespace-nowrap ${
                    active ? 'font-bold text-[#102B46]' : 'font-medium'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
