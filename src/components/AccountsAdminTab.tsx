import React, { useState } from 'react';
import { 
  FolderTree, 
  Plus, 
  Edit2, 
  Trash2, 
  Check, 
  X, 
  Building2, 
  Sliders, 
  Tag, 
  DollarSign, 
  Save, 
  Layers,
  ArrowDownRight,
  ArrowUpRight
} from 'lucide-react';
import { AccountCategory, Project, TransactionType } from '../types';
import { formatCurrency } from '../utils/formatters';

interface AccountsAdminTabProps {
  categories: AccountCategory[];
  projects: Project[];
  onAddCategory: (cat: Omit<AccountCategory, 'id'>) => void;
  onUpdateCategory: (id: string, cat: Partial<AccountCategory>) => void;
  onDeleteCategory: (id: string) => void;
  onAddProject: (proj: Omit<Project, 'id'>) => void;
  onUpdateProject: (id: string, proj: Partial<Project>) => void;
}

export const AccountsAdminTab: React.FC<AccountsAdminTabProps> = ({
  categories,
  projects,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onAddProject,
  onUpdateProject,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'categories' | 'projects'>('categories');
  const [categoryTypeFilter, setCategoryTypeFilter] = useState<TransactionType>('egreso');

  // Category creation / editing state
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);

  const [catName, setCatName] = useState('');
  const [catCode, setCatCode] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catColor, setCatColor] = useState('#3B82F6');
  const [catType, setCatType] = useState<TransactionType>('egreso');

  // Preset color palette for categories
  const PRESET_COLORS = [
    '#3B82F6', '#10B981', '#F59E0B', '#EF4444', 
    '#8B5CF6', '#EC4899', '#14B8A6', '#6366F1', 
    '#64748B', '#D97706', '#059669', '#2563EB'
  ];

  const handleStartCreateCat = (type: TransactionType) => {
    setCatType(type);
    setCatName('');
    setCatCode(type === 'ingreso' ? `ING-0${categories.filter(c => c.type === 'ingreso').length + 1}` : `EGR-RUB${categories.filter(c => c.type === 'egreso').length + 1}`);
    setCatDescription('');
    setCatColor(type === 'ingreso' ? '#10B981' : '#F59E0B');
    setIsCreatingCategory(true);
    setEditingCategoryId(null);
  };

  const handleStartEditCat = (cat: AccountCategory) => {
    setEditingCategoryId(cat.id);
    setCatName(cat.name);
    setCatCode(cat.code);
    setCatDescription(cat.description || '');
    setCatColor(cat.color);
    setCatType(cat.type);
    setIsCreatingCategory(false);
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      alert('Por favor ingrese un nombre para la cuenta/rubro');
      return;
    }

    if (isCreatingCategory) {
      onAddCategory({
        type: catType,
        name: catName.trim(),
        code: catCode.trim() || 'RUB',
        description: catDescription.trim(),
        color: catColor,
        isDefault: false,
      });
      setIsCreatingCategory(false);
    } else if (editingCategoryId) {
      onUpdateCategory(editingCategoryId, {
        name: catName.trim(),
        code: catCode.trim(),
        description: catDescription.trim(),
        color: catColor,
        type: catType,
      });
      setEditingCategoryId(null);
    }
  };

  const filteredCategories = categories.filter((c) => c.type === categoryTypeFilter);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-white tracking-tight">Plan de Cuentas & Configuración (Back)</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
              Administración de Rubros
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Gestiona, edita o crea nuevas cuentas y rubros de imputación tanto para Origen de Fondos (Ingresos) como Aplicación de Fondos (Egresos).
          </p>
        </div>

        {/* Sub-tabs switch */}
        <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
          <button
            onClick={() => setActiveSubTab('categories')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 ${
              activeSubTab === 'categories'
                ? 'bg-purple-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FolderTree className="h-3.5 w-3.5" />
            <span>Plan de Cuentas ({categories.length})</span>
          </button>
          <button
            onClick={() => setActiveSubTab('projects')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 ${
              activeSubTab === 'projects'
                ? 'bg-purple-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Obras Activas ({projects.length})</span>
          </button>
        </div>
      </div>

      {activeSubTab === 'categories' && (
        <div className="space-y-5">
          {/* Action and Filter Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-900/60 p-4 rounded-xl border border-slate-800">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCategoryTypeFilter('egreso')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 ${
                  categoryTypeFilter === 'egreso'
                    ? 'bg-rose-500 text-white shadow'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <ArrowDownRight className="h-3.5 w-3.5" />
                <span>Rubros de Egresos ({categories.filter(c => c.type === 'egreso').length})</span>
              </button>

              <button
                onClick={() => setCategoryTypeFilter('ingreso')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition flex items-center gap-1.5 ${
                  categoryTypeFilter === 'ingreso'
                    ? 'bg-emerald-500 text-slate-950 shadow font-bold'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>Cuentas de Ingresos ({categories.filter(c => c.type === 'ingreso').length})</span>
              </button>
            </div>

            <button
              onClick={() => handleStartCreateCat(categoryTypeFilter)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-lg shadow transition"
            >
              <Plus className="h-4 w-4" />
              <span>+ Nueva Cuenta de {categoryTypeFilter === 'ingreso' ? 'Ingreso' : 'Egreso'}</span>
            </button>
          </div>

          {/* Form Modal / Inline Box for Create or Edit Category */}
          {(isCreatingCategory || editingCategoryId) && (
            <form onSubmit={handleSaveCategory} className="bg-slate-900 border-2 border-purple-500/50 p-5 rounded-2xl shadow-xl space-y-4 animate-fadeIn">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h4 className="font-bold text-sm text-purple-300 flex items-center gap-2">
                  <Tag className="h-4 w-4" />
                  {isCreatingCategory ? 'Crear Nueva Cuenta / Rubro' : 'Editar Cuenta / Rubro'}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingCategory(false);
                    setEditingCategoryId(null);
                  }}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Código de Cuenta
                  </label>
                  <input
                    type="text"
                    value={catCode}
                    onChange={(e) => setCatCode(e.target.value)}
                    placeholder="Ej: EGR-HORM"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-purple-400"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Nombre del Rubro / Cuenta
                  </label>
                  <input
                    type="text"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Ej: Hormigón Elaborado & Bombas"
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-400"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Descripción o Subrubros incluidos (Opcional)
                </label>
                <input
                  type="text"
                  value={catDescription}
                  onChange={(e) => setCatDescription(e.target.value)}
                  placeholder="Ej: Camiones mixer, servicio de bomba pluma y aditivos"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-purple-400"
                />
              </div>

              {/* Color Picker */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Color Identificador
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCatColor(c)}
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        catColor === c ? 'border-white scale-110 shadow-lg' : 'border-transparent hover:scale-105'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={catColor}
                    onChange={(e) => setCatColor(e.target.value)}
                    className="h-7 w-7 rounded-full bg-transparent border-0 cursor-pointer"
                    title="Color personalizado"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingCategory(false);
                    setEditingCategoryId(null);
                  }}
                  className="px-3 py-1.5 bg-slate-800 text-slate-300 text-xs font-semibold rounded-lg hover:bg-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-lg shadow flex items-center gap-1.5"
                >
                  <Save className="h-4 w-4" />
                  <span>Guardar Cuenta</span>
                </button>
              </div>
            </form>
          )}

          {/* Categories Grid List */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCategories.map((cat) => (
              <div
                key={cat.id}
                className="bg-slate-900 border border-slate-800 p-4 rounded-xl shadow flex flex-col justify-between hover:border-slate-700 transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="font-mono text-xs font-bold text-slate-400 uppercase">
                        {cat.code}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleStartEditCat(cat)}
                        className="p-1 text-slate-400 hover:text-amber-400 hover:bg-slate-800 rounded transition"
                        title="Editar cuenta"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`¿Estás seguro de eliminar el rubro "${cat.name}"?`)) {
                            onDeleteCategory(cat.id);
                          }
                        }}
                        className="p-1 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded transition"
                        title="Eliminar cuenta"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h4 className="font-bold text-sm text-slate-100 mb-1">{cat.name}</h4>
                  {cat.description && (
                    <p className="text-xs text-slate-400 line-clamp-2">{cat.description}</p>
                  )}
                </div>

                <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500">
                  <span className="capitalize">{cat.type === 'ingreso' ? '🟢 Origen de Fondos' : '🔴 Aplicación de Fondos'}</span>
                  {cat.isDefault && <span className="bg-slate-800 px-1.5 py-0.5 rounded text-slate-400">Predefinido</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Projects Subtab */}
      {activeSubTab === 'projects' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {projects.map((p) => (
              <div
                key={p.id}
                className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow space-y-3"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-800/40">
                      {p.code}
                    </span>
                    <h4 className="font-bold text-base text-white mt-1">{p.name}</h4>
                    {p.address && <p className="text-xs text-slate-400">{p.address}</p>}
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {p.status === 'active' ? 'En Ejecución' : 'Finalizada'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-950 p-3 rounded-xl border border-slate-800">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Presupuesto ($ ARS):</span>
                    <span className="font-mono font-bold text-slate-200">{formatCurrency(p.budgetARS, 'ARS')}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Presupuesto (u$s USD):</span>
                    <span className="font-mono font-bold text-emerald-400">{formatCurrency(p.budgetUSD, 'USD')}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">t.c. de Referencia:</span>
                    <span className="font-mono font-bold text-amber-400">${p.defaultExchangeRate}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Cliente / Comitente:</span>
                    <span className="font-bold text-slate-300 truncate block">{p.client || '-'}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
