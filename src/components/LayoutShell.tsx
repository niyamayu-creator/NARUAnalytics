import React, { useState } from 'react';
import {
  Briefcase,
  Database,
  SlidersHorizontal,
  GitBranch,
  BarChart3,
  ShieldCheck,
  Upload,
  Menu,
  X,
  Filter,
} from 'lucide-react';
import { CrispPhaseId, GlobalFilters } from '../types/analytics';

export interface PhaseStatusInfo {
  id: CrispPhaseId;
  number: string;
  label: string;
  status: 'Completa' | 'En progreso' | 'Pendiente';
}

interface LayoutShellProps {
  activePhase: CrispPhaseId;
  onSelectPhase: (phase: CrispPhaseId) => void;
  phaseStatuses: PhaseStatusInfo[];
  onOpenUploadDrawer: () => void;
  loadedSourcesCount: number;
  filters: GlobalFilters;
  onChangeFilters: (next: GlobalFilters) => void;
  availableFilters: {
    productos: string[];
    canales: string[];
    estrategias: string[];
    periodos: string[];
  };
  children: React.ReactNode;
}

const PHASE_ICONS: Record<CrispPhaseId, React.ComponentType<{ className?: string }>> = {
  phase1: Briefcase,
  phase2: Database,
  phase3: SlidersHorizontal,
  phase4: GitBranch,
  phase5: BarChart3,
  phase6: ShieldCheck,
};

export const LayoutShell: React.FC<LayoutShellProps> = ({
  activePhase,
  onSelectPhase,
  phaseStatuses,
  onOpenUploadDrawer,
  loadedSourcesCount,
  filters,
  onChangeFilters,
  availableFilters,
  children,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const activeInfo = phaseStatuses.find((p) => p.id === activePhase);
  const completedCount = phaseStatuses.filter((p) => p.status === 'Completa').length;
  const hasFilters =
    availableFilters.productos.length > 0 ||
    availableFilters.canales.length > 0 ||
    availableFilters.estrategias.length > 0 ||
    availableFilters.periodos.length > 0;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1F3A] text-slate-100">
      <div className="px-5 py-5 border-b border-slate-800">
        <p className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
          NARU Analytics
        </p>
        <p className="text-xs text-slate-300 mt-1 leading-snug">
          Inteligencia de negocios para infoproductores
        </p>
      </div>

      <div className="px-5 py-3.5 border-b border-slate-800/80">
        <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
          <span>Avance CRISP-DM</span>
          <span className="font-mono tabular-nums text-white">{completedCount}/6</span>
        </div>
        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${(completedCount / 6) * 100}%` }}
          />
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Fases CRISP-DM">
        {phaseStatuses.map((phase) => {
          const Icon = PHASE_ICONS[phase.id];
          const isActive = phase.id === activePhase;
          return (
            <button
              key={phase.id}
              type="button"
              onClick={() => {
                onSelectPhase(phase.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-start gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                isActive
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${isActive ? 'text-[#0B1F3A]' : 'text-slate-400'}`} />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold leading-snug">
                  {phase.number}. {phase.label}
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    isActive
                      ? phase.status === 'Completa'
                        ? 'text-emerald-700 font-medium'
                        : phase.status === 'En progreso'
                          ? 'text-amber-700 font-medium'
                          : 'text-slate-500'
                      : phase.status === 'Completa'
                        ? 'text-emerald-300'
                        : phase.status === 'En progreso'
                          ? 'text-amber-300'
                          : 'text-slate-400'
                  }`}
                >
                  {phase.status}
                </div>
              </div>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
        <p className="text-slate-300 font-medium">Proyecto Académico CRISP-DM</p>
        <p>Maestría en Gestión Estratégica de la Información y la Innovación Digital</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop permanent sidebar */}
      <aside className="hidden lg:block w-[272px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[272px] h-full shrink-0 relative z-10">
            {sidebarContent}
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-4 right-3 p-1.5 text-slate-300 hover:text-white"
              aria-label="Cerrar menú"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div
            className="flex-1 bg-slate-950/50"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar: 3-zone contract */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-1 text-slate-700 hover:bg-slate-100 rounded-md"
              aria-label="Abrir menú de fases"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-base font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0">
              NARU Analytics
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 min-w-0 truncate">
            <span>CRISP-DM</span>
            <span aria-hidden="true">/</span>
            <span className="font-medium text-slate-800 truncate">
              {activeInfo?.number}. {activeInfo?.label}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums whitespace-nowrap">
              {loadedSourcesCount}/3 bases cargadas
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenUploadDrawer}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#13325c] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Cargar archivos
            </button>
          </div>
        </header>

        {/* Contextual Global Filters bar when sales variables exist */}
        {hasFilters && (
          <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                <Filter className="w-3.5 h-3.5" />
                <span>Filtros activos:</span>
              </div>

              <select
                value={filters.producto}
                onChange={(e) => onChangeFilters({ ...filters, producto: e.target.value })}
                className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-slate-50 text-slate-800 max-w-[190px]"
                aria-label="Filtrar por producto"
              >
                <option value="ALL">Todos los productos ({availableFilters.productos.length})</option>
                {availableFilters.productos.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>

              <select
                value={filters.canal}
                onChange={(e) => onChangeFilters({ ...filters, canal: e.target.value })}
                className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-slate-50 text-slate-800 max-w-[170px]"
                aria-label="Filtrar por canal"
              >
                <option value="ALL">Todos los canales ({availableFilters.canales.length})</option>
                {availableFilters.canales.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <select
                value={filters.estrategia}
                onChange={(e) => onChangeFilters({ ...filters, estrategia: e.target.value })}
                className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-slate-50 text-slate-800 max-w-[180px]"
                aria-label="Filtrar por estrategia"
              >
                <option value="ALL">Todas las estrategias ({availableFilters.estrategias.length})</option>
                {availableFilters.estrategias.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <select
                value={filters.periodo}
                onChange={(e) => onChangeFilters({ ...filters, periodo: e.target.value })}
                className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-slate-50 text-slate-800 max-w-[150px]"
                aria-label="Filtrar por periodo"
              >
                <option value="ALL">Todos los periodos ({availableFilters.periodos.length})</option>
                {availableFilters.periodos.map((per) => (
                  <option key={per} value={per}>{per}</option>
                ))}
              </select>

              {(filters.producto !== 'ALL' ||
                filters.canal !== 'ALL' ||
                filters.estrategia !== 'ALL' ||
                filters.periodo !== 'ALL') && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeFilters({ producto: 'ALL', canal: 'ALL', estrategia: 'ALL', periodo: 'ALL' })
                  }
                  className="text-xs font-medium text-[#0B1F3A] hover:underline whitespace-nowrap"
                >
                  Restablecer filtros
                </button>
              )}
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
