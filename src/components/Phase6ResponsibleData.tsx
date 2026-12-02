import React from 'react';
import { ShieldCheck, Lock, EyeOff, Download, UserCheck, CheckCircle2, ArrowRight } from 'lucide-react';
import {
  ComplianceChecklistItem,
  DatasetKey,
  ExpertSignOff,
  ParsedDataset,
} from '../types/analytics';
import { downloadTextFile } from '../utils/fileParsers';
import { RFoundationBlock } from './RFoundationBlock';

interface Phase6ResponsibleDataProps {
  datasets: Record<DatasetKey, ParsedDataset | null>;
  checklist: ComplianceChecklistItem[];
  onToggleChecklist: (id: string) => void;
  expertSignOff: ExpertSignOff;
  onChangeExpertSignOff: (next: ExpertSignOff) => void;
  cycleCompleted: boolean;
  onCompleteCycle: () => void;
  onBackToPhase1: () => void;
}

const GOVERNANCE_PILLARS = [
  {
    title: 'Ley 1581 de 2012 (Colombia) y Protección de Datos',
    body: 'Aplicación de los principios de legalidad, finalidad, libertad, veracidad, transparencia, acceso restringido, seguridad y confidencialidad sobre los datos de titulares y clientes.',
  },
  {
    title: 'Minimización y Anonimización / Seudonimización',
    body: 'Los nombres de compradores, correos electrónicos, documentos de identidad, teléfonos y direcciones físicas son enmascarados automáticamente en todas las vistas y excluidos de gráficos y modelado.',
  },
  {
    title: 'Procesamiento Local y Seguridad de la Información',
    body: 'Todos los archivos CSV y Excel se procesan localmente en la memoria del navegador. Ningún registro personal o comercial se transmite a servicios externos ni modelos de IA.',
  },
  {
    title: 'Trazabilidad, Calidad y Transparencia de Modelos',
    body: 'Cada indicador diferencia rentabilidad real frente a parcial, conserva valores atípicos sin eliminarlos silenciosamente y utiliza exclusivamente modelos interpretables (rpart y multinom).',
  },
  {
    title: 'Identificación de Sesgos y Limitaciones',
    body: 'Las muestras concentradas en un periodo de lanzamiento o un único mercado geográfico (ej. Costa Rica / CRC) pueden inducir sesgos de generalización que deben documentarse antes de escalar.',
  },
  {
    title: 'Control de Acceso y Supervisión Humana',
    body: 'Los resultados analíticos y predictivos no ejecutan decisiones automáticas de pauta o presupuesto; requieren validación explícita del productor y responsable estratégico.',
  },
];

export const Phase6ResponsibleData: React.FC<Phase6ResponsibleDataProps> = ({
  datasets,
  checklist,
  onToggleChecklist,
  expertSignOff,
  onChangeExpertSignOff,
  cycleCompleted,
  onCompleteCycle,
  onBackToPhase1,
}) => {
  const checkedCount = checklist.filter((c) => c.checked).length;

  const piiAudit = (['publicidad', 'costos', 'ventas'] as DatasetKey[]).flatMap((key) => {
    const ds = datasets[key];
    if (!ds) return [];
    return ds.columnProfiles
      .filter((p) => p.isPII)
      .map((p) => ({
        dataset: ds.label,
        column: p.name,
        reason: p.piiReason ?? 'Dato personal',
      }));
  });

  const handleExportReport = () => {
    const lines = [
      'NARU ANALYTICS - REPORTE DE MANEJO RESPONSABLE DE DATOS (FASE 6 CRISP-DM)',
      `Fecha de generación: ${new Date().toISOString()}`,
      'Principio rector: El modelo recomienda; el responsable del negocio decide.',
      '',
      `Cumplimiento de lista de verificación: ${checkedCount}/${checklist.length}`,
      ...checklist.map((c) => `[${c.checked ? 'X' : ' '}] ${c.category} - ${c.title}`),
      '',
      'COLUMNAS PERSONALES DETECTADAS Y ANONIMIZADAS (LEY 1581 DE 2012):',
      ...(piiAudit.length > 0
        ? piiAudit.map((a) => `- ${a.dataset}: ${a.column} (${a.reason}) -> [Anonimizado y excluido de ML]`)
        : ['- No se han cargado bases con columnas personales aún.']),
      '',
      'VALIDACIÓN DEL EXPERTO DEL NEGOCIO:',
      `Nombre: ${expertSignOff.expertName || 'Pendiente'}`,
      `Rol: ${expertSignOff.role || 'Pendiente'}`,
      `Estado: ${expertSignOff.decisionStatus}`,
      `Fecha aprobación: ${expertSignOff.approvedAt || 'Pendiente'}`,
      `Observaciones: ${expertSignOff.notes || 'Sin observaciones registradas'}`,
    ];
    downloadTextFile('Reporte_Cumplimiento_Ley1581_NARU.txt', lines.join('\n'));
  };

  return (
    <div className="space-y-8">
      {/* Header + Core Principle */}
      <section className="bg-[#0B1F3A] text-white rounded-xl p-6 sm:p-8 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <p className="text-xs font-semibold text-slate-300">
              Fase 6 · Manejo responsable de los datos
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold leading-tight">
              &ldquo;El modelo recomienda; el responsable del negocio decide&rdquo;
            </h1>
            <p className="text-sm text-slate-200 leading-relaxed">
              Marco ético, legal y de gobernanza de datos alineado con la Ley 1581 de 2012 de Colombia, garantizando minimización, anonimización, procesamiento local en navegador y supervisión humana obligatoria.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportReport}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Exportar acta de cumplimiento
          </button>
        </div>
      </section>

      {/* Governance Pillars */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {GOVERNANCE_PILLARS.map((pillar) => (
          <div key={pillar.title} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="flex items-center gap-2 text-[#0B1F3A]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900">{pillar.title}</h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{pillar.body}</p>
          </div>
        ))}
      </section>

      {/* Live PII Audit & Local Privacy Guarantee */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Auditoría activa de protección de datos personales (PII)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Columnas sensibles detectadas automáticamente en tus archivos y protegidas en el navegador.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-md">
            <Lock className="w-3.5 h-3.5" />
            <span>Procesamiento 100% local · Cero envío a IA externa</span>
          </div>
        </div>

        {piiAudit.length === 0 ? (
          <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 text-xs text-slate-600 flex items-center gap-2">
            <EyeOff className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              No se detectaron columnas personales en las bases cargadas actualmente (o la base de Ventas aún está pendiente de cargar).
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold text-slate-700">Base de origen</th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-700">Columna detectada</th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-700">Clasificación</th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-700">Acción aplicada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {piiAudit.map((item, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 text-slate-800">{item.dataset}</td>
                    <td className="px-3 py-2 font-mono font-medium text-slate-900">{item.column}</td>
                    <td className="px-3 py-2 text-amber-800">{item.reason}</td>
                    <td className="px-3 py-2 text-emerald-800 font-medium">
                      Enmascarado en tablas · Excluido de frecuencias y ML
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Checklist + Expert Sign-off */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Lista de verificación de cumplimiento
            </h2>
            <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
              {checkedCount}/{checklist.length} verificados
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {checklist.map((item) => (
              <label key={item.id} className="py-3 flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={() => onToggleChecklist(item.id)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-slate-900">
                    {item.category}: {item.title}
                  </p>
                  <p className="text-slate-600">{item.description}</p>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#0B1F3A]" />
            <h2 className="text-base font-bold text-slate-900">
              Espacio de validación del experto del negocio
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Registra la revisión humana de los umbrales, hallazgos estadísticos y decisiones estratégicas antes de ejecutar cambios de presupuesto.
          </p>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nombre del responsable / experto
              </label>
              <input
                type="text"
                value={expertSignOff.expertName}
                onChange={(e) =>
                  onChangeExpertSignOff({ ...expertSignOff, expertName: e.target.value })
                }
                placeholder="Ej. Natalia Segura / Dirección estratégica"
                className="w-full border border-slate-300 rounded-md px-3 py-2 bg-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Cargo o rol</label>
                <input
                  type="text"
                  value={expertSignOff.role}
                  onChange={(e) =>
                    onChangeExpertSignOff({ ...expertSignOff, role: e.target.value })
                  }
                  placeholder="Ej. Infoproductora / Trafficker"
                  className="w-full border border-slate-300 rounded-md px-3 py-2 bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Fecha de validación</label>
                <input
                  type="date"
                  value={expertSignOff.approvedAt}
                  onChange={(e) =>
                    onChangeExpertSignOff({ ...expertSignOff, approvedAt: e.target.value })
                  }
                  className="w-full border border-slate-300 rounded-md px-3 py-2 bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Estado de aprobación</label>
              <select
                value={expertSignOff.decisionStatus}
                onChange={(e) =>
                  onChangeExpertSignOff({
                    ...expertSignOff,
                    decisionStatus: e.target.value as ExpertSignOff['decisionStatus'],
                  })
                }
                className="w-full border border-slate-300 rounded-md px-3 py-2 bg-white"
              >
                <option value="Pendiente">Pendiente</option>
                <option value="Aprobado con observaciones">Aprobado con observaciones</option>
                <option value="Aprobado para ciclo">Aprobado para ciclo</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Observaciones de validación y supervisión humana
              </label>
              <textarea
                rows={4}
                value={expertSignOff.notes}
                onChange={(e) =>
                  onChangeExpertSignOff({ ...expertSignOff, notes: e.target.value })
                }
                placeholder="Documenta si los umbrales de margen, el prorrateo de costos y las recomendaciones son coherentes con el negocio..."
                className="w-full border border-slate-300 rounded-md px-3 py-2 bg-white"
              />
            </div>
          </div>
        </div>
      </section>

      <RFoundationBlock
        title="Gobernanza y manejo responsable de datos en script R"
        rFunctions="FASE 6 · Ley 1581 de 2012"
        originNote="Política aplicada transversalmente en preparación, frecuencias y modelado"
        code={`############################################################
# FASE 6. MANEJO RESPONSABLE DE LOS DATOS
############################################################
# Ley 1581 de 2012 (Colombia) - Protección de datos personales.
# No utilizar nombres, correos, documentos ni teléfonos como predictores.
# Validación de resultados con el experto del negocio:
# "El modelo recomienda; el responsable del negocio decide".`}
      />

      {/* Cycle Completion Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${cycleCompleted ? 'text-emerald-700' : 'text-[#0B1F3A]'}`} />
            <h3 className="text-sm font-bold text-slate-900">
              {cycleCompleted
                ? 'Ciclo CRISP-DM completado y validado (6/6 fases)'
                : 'Cierre de Fase 6 · Validar cumplimiento y completar ciclo CRISP-DM'}
            </h3>
          </div>
          <p className="text-xs text-slate-600">
            {cycleCompleted
              ? 'Todas las verificaciones de gobernanza y aprobación del experto han quedado registradas. Puedes exportar el acta de cumplimiento o revisar el resumen ejecutivo.'
              : 'Marca la lista de verificación ética y aprueba la validación para completar las 6 fases del proyecto.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!cycleCompleted ? (
            <button
              type="button"
              onClick={onCompleteCycle}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-[#143561] rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Validar cumplimiento y finalizar ciclo
            </button>
          ) : (
            <button
              type="button"
              onClick={onBackToPhase1}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <span>Ver resumen ejecutivo (Fase 1)</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
