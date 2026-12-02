/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ComplianceChecklistItem,
  CrispPhaseId,
  DatasetKey,
  DecisionThresholds,
  ExpertSignOff,
  FinancialMapping,
  GlobalFilters,
  ModelEvaluationResult,
  ParsedDataset,
  RStudioArtifacts,
} from './types/analytics';
import {
  parseDatasetFile,
  parseGenericCsv,
  parseRStudioDescriptivesCsv,
  parseRStudioModelImport,
  switchExcelSheet,
} from './utils/fileParsers';
import { buildDecisionMatrix, buildDefaultMapping } from './utils/financialPrep';
import { runBrowserModelsOnRealData } from './utils/mlTrainer';
import { LayoutShell, PhaseStatusInfo } from './components/LayoutShell';
import { DataUploadDrawer } from './components/DataUploadDrawer';
import { Phase1Business } from './components/Phase1Business';
import { Phase2DataUnderstanding } from './components/Phase2DataUnderstanding';
import { Phase3DataPrep } from './components/Phase3DataPrep';
import { Phase4Modeling } from './components/Phase4Modeling';
import { Phase5Evaluation } from './components/Phase5Evaluation';
import { Phase6ResponsibleData } from './components/Phase6ResponsibleData';

const INITIAL_CHECKLIST: ComplianceChecklistItem[] = [
  {
    id: 'ley1581',
    category: 'Legal',
    title: 'Cumplimiento Ley 1581 de 2012 (Colombia)',
    description: 'Verificación de finalidad analítica legítima sin exposición de datos personales sensibles.',
    checked: true,
  },
  {
    id: 'anonymization',
    category: 'Privacidad',
    title: 'Anonimización de titulares y clientes',
    description: 'Nombres de clientes, correos, documentos, teléfonos y direcciones están enmascarados en tablas y gráficos.',
    checked: true,
  },
  {
    id: 'local_processing',
    category: 'Seguridad',
    title: 'Procesamiento local sin envío a IA externa',
    description: 'Los archivos CSV y Excel se procesan localmente en el navegador sin transmitir registros a servicios externos.',
    checked: true,
  },
  {
    id: 'no_pii_predictors',
    category: 'Modelado',
    title: 'Exclusión de PII en predictores',
    description: 'Ningún identificador individual ni atributo personal participa en árboles o regresión logística.',
    checked: true,
  },
  {
    id: 'no_leakage',
    category: 'Metodología',
    title: 'Prevención de fuga de información (Data Leakage)',
    description: 'El margen neto del periodo objetivo no se emplea como predictor de su propia clasificación.',
    checked: false,
  },
  {
    id: 'cost_integrity',
    category: 'Finanzas',
    title: 'No duplicación ni omisión silenciosa de costos',
    description: 'Se distingue explícitamente entre rentabilidad parcial y rentabilidad neta real.',
    checked: false,
  },
  {
    id: 'outliers_preserved',
    category: 'Estadística',
    title: 'Identificación de atípicos sin eliminación automática',
    description: 'Los valores extremos se reportan en cuantiles y boxplots sin depuración silenciosa.',
    checked: false,
  },
  {
    id: 'human_oversight',
    category: 'Gobernanza',
    title: 'Validación humana de umbrales y decisiones',
    description: 'El responsable del negocio revisa y aprueba las acciones ESCALAR, SOSTENER y FRENAR.',
    checked: false,
  },
];

export default function App() {
  const [activePhase, setActivePhase] = useState<CrispPhaseId>('phase1');
  const [uploadDrawerOpen, setUploadDrawerOpen] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [datasets, setDatasets] = useState<Record<DatasetKey, ParsedDataset | null>>({
    publicidad: null,
    costos: null,
    ventas: null,
  });

  const [rArtifacts, setRArtifacts] = useState<RStudioArtifacts>({});

  const [selectedColumnsByDataset, setSelectedColumnsByDataset] = useState<Record<DatasetKey, string[]>>({
    publicidad: [],
    costos: [],
    ventas: [],
  });

  const [mapping, setMapping] = useState<FinancialMapping>(() =>
    buildDefaultMapping(null, null, null)
  );

  const [thresholds, setThresholds] = useState<DecisionThresholds>({
    frenarMax: 15,
    escalarMin: 30,
  });

  const [filters, setFilters] = useState<GlobalFilters>({
    producto: 'ALL',
    canal: 'ALL',
    estrategia: 'ALL',
    periodo: 'ALL',
  });

  const [treeModel, setTreeModel] = useState<ModelEvaluationResult | null>(null);
  const [logisticModel, setLogisticModel] = useState<ModelEvaluationResult | null>(null);
  const [modelImportError, setModelImportError] = useState<string | null>(null);

  const [checklist, setChecklist] = useState<ComplianceChecklistItem[]>(INITIAL_CHECKLIST);
  const [phase2Confirmed, setPhase2Confirmed] = useState(false);
  const [preparationConfirmed, setPreparationConfirmed] = useState(false);
  const [evaluationConfirmed, setEvaluationConfirmed] = useState(false);
  const [hasCustomImportedTree, setHasCustomImportedTree] = useState(false);
  const [hasCustomImportedLogistic, setHasCustomImportedLogistic] = useState(false);
  const autoLoadAttemptedRef = useRef(false);
  const [expertSignOff, setExpertSignOff] = useState<ExpertSignOff>({
    expertName: '',
    role: '',
    approvedAt: '',
    decisionStatus: 'Pendiente',
    notes: '',
  });

  const applyDatasetUpdate = (key: DatasetKey, parsed: ParsedDataset) => {
    setPreparationConfirmed(false);
    setDatasets((prev) => {
      const next = { ...prev, [key]: parsed };
      setMapping(buildDefaultMapping(next.publicidad, next.costos, next.ventas));
      return next;
    });
    setSelectedColumnsByDataset((prev) => ({
      ...prev,
      [key]: parsed.columnProfiles.filter((c) => !c.isPII).map((c) => c.name),
    }));
  };

  const handleUploadDataset = async (key: DatasetKey, file: File) => {
    setErrorMessage(null);
    setLoadingMessage(`Procesando ${file.name}...`);
    try {
      const parsed = await parseDatasetFile(file, key);
      applyDatasetUpdate(key, parsed);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'No fue posible procesar el archivo seleccionado.'
      );
    } finally {
      setLoadingMessage(null);
    }
  };

  const handleSwitchExcelSheet = (key: DatasetKey, sheetName: string) => {
    const current = datasets[key];
    if (!current) return;
    const updated = switchExcelSheet(current, sheetName);
    applyDatasetUpdate(key, updated);
  };

  const handleUploadRArtifact = async (
    kind: 'inventario' | 'estructura' | 'descriptivosPublicidad' | 'descriptivosCostos' | 'descriptivosVentas',
    file: File
  ) => {
    setErrorMessage(null);
    setLoadingMessage(`Importando salida de RStudio: ${file.name}...`);
    try {
      if (kind === 'estructura') {
        const text = await file.text();
        setRArtifacts((prev) => ({ ...prev, estructura: { fileName: file.name, text } }));
      } else if (kind === 'inventario') {
        const { rows, columns } = await parseGenericCsv(file);
        setRArtifacts((prev) => ({ ...prev, inventario: { fileName: file.name, rows, columns } }));
      } else {
        const rows = await parseRStudioDescriptivesCsv(file);
        setRArtifacts((prev) => ({ ...prev, [kind]: { fileName: file.name, rows } }));
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Error al leer el archivo exportado desde RStudio.'
      );
    } finally {
      setLoadingMessage(null);
    }
  };

  const handleLoadAttachedWorkspaceFiles = async (silent = false) => {
    setErrorMessage(null);
    if (!silent) {
      setLoadingMessage('Cargando archivos CSV reales adjuntos al proyecto...');
    }
    try {
      const pubUrl = '/assets/aistudio/Informe-lanzamiento_01_natalia-abr-1-2026-al-abr-30-2026_9b7dda2f.csv';
      const ventUrl = '/assets/aistudio/sales_history_20261126150507_3EAF340A1466252454344700353_ee879986.csv';

      const [pubRes, ventRes] = await Promise.all([fetch(pubUrl), fetch(ventUrl)]);
      if (!pubRes.ok || !ventRes.ok) {
        throw new Error('No se encontraron los archivos adjuntos en /assets/aistudio/. Cárgalos manualmente.');
      }

      const [pubBlob, ventBlob] = await Promise.all([pubRes.blob(), ventRes.blob()]);
      const pubFile = new File(
        [pubBlob],
        'Informe-lanzamiento 01 natalia-abr-1-2026-al-abr-30-2026.csv',
        { type: 'text/csv' }
      );
      const ventFile = new File(
        [ventBlob],
        'sales_history_20261126150507_3EAF340A1466252454344700353.csv',
        { type: 'text/csv' }
      );

      const [parsedPub, parsedVent] = await Promise.all([
        parseDatasetFile(pubFile, 'publicidad'),
        parseDatasetFile(ventFile, 'ventas'),
      ]);

      setPreparationConfirmed(false);
      setDatasets((prev) => {
        const next = { ...prev, publicidad: parsedPub, ventas: parsedVent };
        setMapping(buildDefaultMapping(next.publicidad, next.costos, next.ventas));
        return next;
      });
      setSelectedColumnsByDataset((prev) => ({
        ...prev,
        publicidad: parsedPub.columnProfiles.filter((c) => !c.isPII).map((c) => c.name),
        ventas: parsedVent.columnProfiles.filter((c) => !c.isPII).map((c) => c.name),
      }));
      if (!silent) {
        setUploadDrawerOpen(false);
      }
    } catch (err) {
      if (!silent) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Error al cargar los archivos adjuntos.'
        );
      }
    } finally {
      if (!silent) {
        setLoadingMessage(null);
      }
    }
  };

  useEffect(() => {
    if (autoLoadAttemptedRef.current) return;
    autoLoadAttemptedRef.current = true;
    void handleLoadAttachedWorkspaceFiles(true);
  }, []);

  const handleToggleDatasetColumn = (key: DatasetKey, colName: string) => {
    setSelectedColumnsByDataset((prev) => {
      const current = prev[key] ?? [];
      const exists = current.includes(colName);
      return {
        ...prev,
        [key]: exists ? current.filter((c) => c !== colName) : [...current, colName],
      };
    });
  };

  const handleImportModel = async (
    modelKey: 'decision_tree' | 'multinomial_logistic',
    file: File
  ) => {
    setModelImportError(null);
    try {
      const parsed = await parseRStudioModelImport(file, modelKey);
      if (modelKey === 'decision_tree') {
        setTreeModel(parsed);
        setHasCustomImportedTree(true);
      } else {
        setLogisticModel(parsed);
        setHasCustomImportedLogistic(true);
      }
    } catch (err) {
      setModelImportError(
        err instanceof Error ? err.message : 'No se pudo interpretar el archivo de resultados del modelo.'
      );
    }
  };

  const handleToggleChecklist = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  };

  const { rows: decisionRows, kpis, integrationWarnings, availableFilters } = useMemo(
    () =>
      buildDecisionMatrix(
        datasets.publicidad,
        datasets.costos,
        datasets.ventas,
        mapping,
        thresholds,
        filters
      ),
    [datasets, mapping, thresholds, filters]
  );

  const handleRunBrowserModels = () => {
    if (!datasets.ventas || decisionRows.length === 0) return;
    setModelImportError(null);
    const { treeModel: nextTree, logisticModel: nextLogistic } = runBrowserModelsOnRealData(
      datasets.ventas,
      decisionRows,
      mapping
    );
    setHasCustomImportedTree(false);
    setHasCustomImportedLogistic(false);
    setTreeModel(nextTree);
    setLogisticModel(nextLogistic);
  };

  useEffect(() => {
    if (!datasets.ventas || decisionRows.length === 0) return;
    if (hasCustomImportedTree && hasCustomImportedLogistic) return;
    const { treeModel: nextTree, logisticModel: nextLogistic } = runBrowserModelsOnRealData(
      datasets.ventas,
      decisionRows,
      mapping
    );
    if (!hasCustomImportedTree) {
      setTreeModel(nextTree);
    }
    if (!hasCustomImportedLogistic) {
      setLogisticModel(nextLogistic);
    }
  }, [datasets.ventas, decisionRows, mapping, hasCustomImportedTree, hasCustomImportedLogistic]);

  const cycleCompleted =
    checklist.every((c) => c.checked) && expertSignOff.decisionStatus !== 'Pendiente';

  const handleCompleteCycle = () => {
    setChecklist((prev) => prev.map((item) => ({ ...item, checked: true })));
    setExpertSignOff((prev) => ({
      ...prev,
      decisionStatus: prev.decisionStatus === 'Pendiente' ? 'Aprobado para ciclo' : prev.decisionStatus,
      approvedAt: prev.approvedAt || new Date().toISOString().slice(0, 10),
    }));
  };

  const loadedSourcesCount =
    (datasets.publicidad ? 1 : 0) + (datasets.costos ? 1 : 0) + (datasets.ventas ? 1 : 0);

  const phaseStatuses: PhaseStatusInfo[] = useMemo(() => {
    const p1Status: PhaseStatusInfo['status'] =
      loadedSourcesCount > 0 ? 'Completa' : 'En progreso';
    const p2Status: PhaseStatusInfo['status'] =
      loadedSourcesCount === 3 || (loadedSourcesCount > 0 && phase2Confirmed)
        ? 'Completa'
        : loadedSourcesCount > 0
          ? 'En progreso'
          : 'Pendiente';
    const p3Status: PhaseStatusInfo['status'] =
      decisionRows.length > 0 &&
      (preparationConfirmed || (loadedSourcesCount === 3 && !kpis.isPartialProfitability))
        ? 'Completa'
        : decisionRows.length > 0 || loadedSourcesCount > 0
          ? 'En progreso'
          : 'Pendiente';
    const p4Status: PhaseStatusInfo['status'] =
      treeModel && logisticModel ? 'Completa' : treeModel || logisticModel ? 'En progreso' : 'Pendiente';
    const p5Status: PhaseStatusInfo['status'] =
      treeModel &&
      logisticModel &&
      (evaluationConfirmed || expertSignOff.decisionStatus !== 'Pendiente')
        ? 'Completa'
        : treeModel || logisticModel || decisionRows.length > 0
          ? 'En progreso'
          : 'Pendiente';
    const p6Status: PhaseStatusInfo['status'] =
      cycleCompleted
        ? 'Completa'
        : checklist.some((c) => c.checked)
          ? 'En progreso'
          : 'Pendiente';

    return [
      { id: 'phase1', number: '1', label: 'Entendimiento del negocio', status: p1Status },
      { id: 'phase2', number: '2', label: 'Entendimiento de los datos', status: p2Status },
      { id: 'phase3', number: '3', label: 'Preparación de los datos', status: p3Status },
      { id: 'phase4', number: '4', label: 'Modelado', status: p4Status },
      { id: 'phase5', number: '5', label: 'Evaluación', status: p5Status },
      { id: 'phase6', number: '6', label: 'Manejo responsable de los datos', status: p6Status },
    ];
  }, [
    loadedSourcesCount,
    phase2Confirmed,
    decisionRows.length,
    kpis.isPartialProfitability,
    preparationConfirmed,
    treeModel,
    logisticModel,
    evaluationConfirmed,
    checklist,
    expertSignOff.decisionStatus,
    cycleCompleted,
  ]);

  return (
    <LayoutShell
      activePhase={activePhase}
      onSelectPhase={setActivePhase}
      phaseStatuses={phaseStatuses}
      onOpenUploadDrawer={() => setUploadDrawerOpen(true)}
      loadedSourcesCount={loadedSourcesCount}
      filters={filters}
      onChangeFilters={setFilters}
      availableFilters={availableFilters}
    >
      {activePhase === 'phase1' && (
        <Phase1Business
          datasets={datasets}
          kpis={kpis}
          onOpenUploadDrawer={() => setUploadDrawerOpen(true)}
          onNavigatePhase2={() => setActivePhase('phase2')}
        />
      )}

      {activePhase === 'phase2' && (
        <Phase2DataUnderstanding
          datasets={datasets}
          rArtifacts={rArtifacts}
          onUploadDataset={handleUploadDataset}
          onSwitchExcelSheet={handleSwitchExcelSheet}
          onUploadRArtifact={handleUploadRArtifact}
          onOpenUploadDrawer={() => setUploadDrawerOpen(true)}
          onAdvancePhase3={() => {
            setPhase2Confirmed(true);
            setActivePhase('phase3');
          }}
        />
      )}

      {activePhase === 'phase3' && (
        <Phase3DataPrep
          datasets={datasets}
          mapping={mapping}
          onChangeMapping={setMapping}
          thresholds={thresholds}
          onChangeThresholds={setThresholds}
          decisionRows={decisionRows}
          kpis={kpis}
          integrationWarnings={integrationWarnings}
          selectedColumnsByDataset={selectedColumnsByDataset}
          onToggleDatasetColumn={handleToggleDatasetColumn}
          onSwitchExcelSheet={handleSwitchExcelSheet}
          preparationConfirmed={preparationConfirmed}
          onConfirmAndAdvance={() => {
            setPreparationConfirmed(true);
            setActivePhase('phase4');
          }}
        />
      )}

      {activePhase === 'phase4' && (
        <Phase4Modeling
          treeModel={treeModel}
          logisticModel={logisticModel}
          onImportModel={handleImportModel}
          modelImportError={modelImportError}
          canRunBrowserModels={Boolean(datasets.ventas && decisionRows.length > 0)}
          onRunBrowserModels={handleRunBrowserModels}
          onAdvancePhase5={() => setActivePhase('phase5')}
        />
      )}

      {activePhase === 'phase5' && (
        <Phase5Evaluation
          treeModel={treeModel}
          logisticModel={logisticModel}
          decisionRows={decisionRows}
          expertSignOff={expertSignOff}
          onAdvancePhase6={() => {
            setEvaluationConfirmed(true);
            setActivePhase('phase6');
          }}
        />
      )}

      {activePhase === 'phase6' && (
        <Phase6ResponsibleData
          datasets={datasets}
          checklist={checklist}
          onToggleChecklist={handleToggleChecklist}
          expertSignOff={expertSignOff}
          onChangeExpertSignOff={setExpertSignOff}
          cycleCompleted={cycleCompleted}
          onCompleteCycle={handleCompleteCycle}
          onBackToPhase1={() => setActivePhase('phase1')}
        />
      )}

      <DataUploadDrawer
        isOpen={uploadDrawerOpen}
        onClose={() => setUploadDrawerOpen(false)}
        datasets={datasets}
        rArtifacts={rArtifacts}
        onUploadDataset={handleUploadDataset}
        onUploadRArtifact={handleUploadRArtifact}
        onLoadAttachedWorkspaceFiles={() => handleLoadAttachedWorkspaceFiles(false)}
        loadingMessage={loadingMessage}
        errorMessage={errorMessage}
      />
    </LayoutShell>
  );
}
