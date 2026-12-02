import React, { useRef, useState } from 'react';
import { Upload, X, FileSpreadsheet, FileText, CheckCircle2, AlertCircle, FolderInput } from 'lucide-react';
import { DatasetKey, ParsedDataset, RStudioArtifacts } from '../types/analytics';

interface DataUploadDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  datasets: Record<DatasetKey, ParsedDataset | null>;
  rArtifacts: RStudioArtifacts;
  onUploadDataset: (key: DatasetKey, file: File) => Promise<void>;
  onUploadRArtifact: (
    kind: 'inventario' | 'estructura' | 'descriptivosPublicidad' | 'descriptivosCostos' | 'descriptivosVentas',
    file: File
  ) => Promise<void>;
  onLoadAttachedWorkspaceFiles: () => Promise<void>;
  loadingMessage: string | null;
  errorMessage: string | null;
}

interface DropSlotProps {
  title: string;
  expectedName: string;
  accept: string;
  loadedLabel: string | null;
  onFile: (file: File) => void;
}

const DropSlot: React.FC<DropSlotProps> = ({
  title,
  expectedName,
  accept,
  loadedLabel,
  onFile,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onFile(file);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`border rounded-lg p-4 transition-colors ${
        dragging
          ? 'border-[#0F2C59] bg-slate-100'
          : loadedLabel
            ? 'border-slate-200 bg-white'
            : 'border-dashed border-slate-300 bg-slate-50/70'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="text-xs text-slate-500 mt-0.5 truncate" title={expectedName}>
            Referencia: {expectedName}
          </p>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2C59] hover:bg-[#163d7a] rounded-md transition-colors whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          {loadedLabel ? 'Reemplazar' : 'Seleccionar'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
            e.target.value = '';
          }}
        />
      </div>

      <div className="mt-2.5 flex items-center gap-2 text-xs">
        {loadedLabel ? (
          <>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span className="text-emerald-800 font-medium truncate">{loadedLabel}</span>
          </>
        ) : (
          <span className="text-slate-500">Pendiente de cargar · Arrastra aquí o selecciona archivo</span>
        )}
      </div>
    </div>
  );
};

export const DataUploadDrawer: React.FC<DataUploadDrawerProps> = ({
  isOpen,
  onClose,
  datasets,
  rArtifacts,
  onUploadDataset,
  onUploadRArtifact,
  onLoadAttachedWorkspaceFiles,
  loadingMessage,
  errorMessage,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40">
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Gestión de fuentes de datos</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Procesamiento local en el navegador · Sin envío de datos personales a servicios externos
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors"
            aria-label="Cerrar panel de carga"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMessage && (
            <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 flex items-start gap-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {loadingMessage && (
            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 font-medium">
              {loadingMessage}
            </div>
          )}

          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Archivos reales adjuntos al proyecto
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Carga directa de los dos CSV reales proporcionados: Publicidad (Meta Ads abr-2026) y Ventas (Hotmart).
                </p>
              </div>
              <button
                type="button"
                onClick={onLoadAttachedWorkspaceFiles}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <FolderInput className="w-4 h-4" />
                Cargar adjuntos reales
              </button>
            </div>
          </div>

          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#0F2C59]" />
              <h3 className="text-sm font-bold text-slate-900">1. Bases principales de negocio</h3>
            </div>
            <DropSlot
              title="Publicidad (Meta Ads)"
              expectedName="Informe-lanzamiento 01 natalia-abr-1-2026-al-abr-30-2026.csv"
              accept=".csv,.txt,.xlsx,.xls"
              loadedLabel={
                datasets.publicidad
                  ? `${datasets.publicidad.fileName} · ${datasets.publicidad.rowCount} filas · ${datasets.publicidad.colCount} cols`
                  : null
              }
              onFile={(f) => onUploadDataset('publicidad', f)}
            />
            <DropSlot
              title="Costos operativos (Excel)"
              expectedName="Naru_Costos_Operativos_Prorrateo.xlsx"
              accept=".xlsx,.xls,.csv"
              loadedLabel={
                datasets.costos
                  ? `${datasets.costos.fileName} (${datasets.costos.selectedSheet || 'CSV'}) · ${datasets.costos.rowCount} filas`
                  : null
              }
              onFile={(f) => onUploadDataset('costos', f)}
            />
            <DropSlot
              title="Histórico de ventas"
              expectedName="sales_history_20261126150507_3EAF340A1466252454344700353.csv"
              accept=".csv,.txt,.xlsx,.xls"
              loadedLabel={
                datasets.ventas
                  ? `${datasets.ventas.fileName} · ${datasets.ventas.rowCount} filas · ${datasets.ventas.colCount} cols`
                  : null
              }
              onFile={(f) => onUploadDataset('ventas', f)}
            />
          </section>

          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#0F2C59]" />
              <h3 className="text-sm font-bold text-slate-900">2. Salidas exportadas desde RStudio</h3>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <DropSlot
                title="Inventario de bases"
                expectedName="Inventario_Bases.csv"
                accept=".csv"
                loadedLabel={
                  rArtifacts.inventario
                    ? `${rArtifacts.inventario.fileName} · ${rArtifacts.inventario.rows.length} registros`
                    : null
                }
                onFile={(f) => onUploadRArtifact('inventario', f)}
              />
              <DropSlot
                title="Estructura de bases"
                expectedName="Estructura_Bases.txt"
                accept=".txt"
                loadedLabel={rArtifacts.estructura ? rArtifacts.estructura.fileName : null}
                onFile={(f) => onUploadRArtifact('estructura', f)}
              />
              <DropSlot
                title="Descriptivos de Publicidad (RStudio)"
                expectedName="Descriptivos_Publicidad.csv"
                accept=".csv"
                loadedLabel={
                  rArtifacts.descriptivosPublicidad
                    ? `${rArtifacts.descriptivosPublicidad.fileName} · ${rArtifacts.descriptivosPublicidad.rows.length} variables`
                    : null
                }
                onFile={(f) => onUploadRArtifact('descriptivosPublicidad', f)}
              />
              <DropSlot
                title="Descriptivos de Costos (RStudio)"
                expectedName="Descriptivos_Costos.csv"
                accept=".csv"
                loadedLabel={
                  rArtifacts.descriptivosCostos
                    ? `${rArtifacts.descriptivosCostos.fileName} · ${rArtifacts.descriptivosCostos.rows.length} variables`
                    : null
                }
                onFile={(f) => onUploadRArtifact('descriptivosCostos', f)}
              />
              <DropSlot
                title="Descriptivos de Ventas (RStudio)"
                expectedName="Descriptivos_Ventas.csv"
                accept=".csv"
                loadedLabel={
                  rArtifacts.descriptivosVentas
                    ? `${rArtifacts.descriptivosVentas.fileName} · ${rArtifacts.descriptivosVentas.rows.length} variables`
                    : null
                }
                onFile={(f) => onUploadRArtifact('descriptivosVentas', f)}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
