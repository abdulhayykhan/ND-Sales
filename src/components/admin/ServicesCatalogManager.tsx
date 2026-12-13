import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_SERVICES, SERVICE_CATEGORIES } from '../../data/defaultServices';
import { formatPKR } from '../../lib/format';
import { deleteService, upsertService } from '../../lib/salesService';
import { ServiceItem } from '../../types';

interface ServicesCatalogManagerProps {
  services: ServiceItem[];
  onSuccess: (msg: string) => void;
  onError: (msg: string) => void;
}

export const ServicesCatalogManager: React.FC<ServicesCatalogManagerProps> = ({
  services,
  onSuccess,
  onError,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<string>(SERVICE_CATEGORIES[0]);
  const [formPrice, setFormPrice] = useState('');
  const [formVariable, setFormVariable] = useState(false);
  const [formEditableDefault, setFormEditableDefault] = useState(false);
  const [formAliases, setFormAliases] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.aliases || []).some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [services, search, categoryFilter]);

  const openAdd = () => {
    setEditing(null);
    setIsAdding(true);
    setFormName('');
    setFormCategory(SERVICE_CATEGORIES[0]);
    setFormPrice('');
    setFormVariable(false);
    setFormEditableDefault(false);
    setFormAliases('');
  };

  const openEdit = (srv: ServiceItem) => {
    setIsAdding(false);
    setEditing(srv);
    setFormName(srv.name);
    setFormCategory(srv.category);
    setFormPrice(srv.isVariablePrice ? '' : String(srv.unitPrice));
    setFormVariable(srv.isVariablePrice);
    setFormEditableDefault(Boolean(srv.isEditableDefault));
    setFormAliases((srv.aliases || []).join(', '));
  };

  const closeModal = () => {
    setEditing(null);
    setIsAdding(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      onError('Service name enter karein.');
      return;
    }

    const numericPrice = formVariable ? 0 : Math.max(0, Number(formPrice) || 0);
    if (!formVariable && numericPrice <= 0) {
      onError('Valid unit price enter karein ya Variable Price tick karein.');
      return;
    }

    const slugId =
      editing?.id ||
      `srv_${formName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}_${Date.now().toString(36)}`;

    const payload: ServiceItem = {
      id: slugId,
      name: formName.trim(),
      category: formCategory,
      unitPrice: numericPrice,
      isVariablePrice: formVariable,
      isEditableDefault: !formVariable && formEditableDefault,
      unitLabel: editing?.unitLabel,
      aliases: formAliases
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      active: editing ? editing.active : true,
      sortOrder: editing ? editing.sortOrder : (services.length + 1) * 10,
    };

    setSaving(true);
    try {
      await upsertService(payload);
      onSuccess(editing ? 'Service updated.' : 'New service added to rate list.');
      closeModal();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Service save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (srv: ServiceItem) => {
    try {
      await upsertService({ ...srv, active: !srv.active });
      onSuccess(`${srv.name} ${srv.active ? 'hidden' : 'activated'}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Toggle failed.');
    }
  };

  const handleDelete = async (srv: ServiceItem) => {
    if (!window.confirm(`Remove "${srv.name}" from the catalog?`)) return;
    try {
      await deleteService(srv.id);
      onSuccess(`Removed ${srv.name} from catalog.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleRestoreMissingDefaults = async () => {
    setSaving(true);
    try {
      const existingIds = new Set(services.map((s) => s.id));
      const missing = DEFAULT_SERVICES.filter((d) => !existingIds.has(d.id));
      if (missing.length === 0) {
        onSuccess('All default Naeem Documentation services are already present.');
        setSaving(false);
        return;
      }
      await Promise.all(missing.map((m) => upsertService(m)));
      onSuccess(`Restored ${missing.length} default services.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-cream flex items-center gap-2">
              <Tag className="w-5 h-5 text-gold" /> Services & Rate List ({services.length})
            </h2>
            <p className="text-xs text-dim">
              Reception autocomplete aur auto-pricing isi rate list se chalti hai
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleRestoreMissingDefaults()}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-dim hover:text-cream flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore Missing
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="px-3.5 py-2 rounded-xl bg-gold hover:bg-gold2 text-navy text-xs font-bold flex items-center gap-1.5 shadow-glow"
            >
              <Plus className="w-4 h-4" /> Add Service
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-dim absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search service or alias..."
              className="w-full bg-[#040d1a] border border-white/10 focus:border-gold rounded-xl pl-10 pr-4 py-2.5 text-sm text-cream outline-none"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="sm:w-64 bg-[#040d1a] border border-white/10 focus:border-gold rounded-xl px-3 py-2.5 text-xs text-cream outline-none"
          >
            <option value="all">All Categories</option>
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {filtered.map((srv) => (
          <div
            key={srv.id}
            className={`glass-card rounded-xl p-3.5 flex items-center justify-between gap-3 ${
              srv.active ? '' : 'opacity-50'
            }`}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-cream truncate">{srv.name}</p>
              <p className="text-[11px] text-dim truncate">
                {srv.category}
                {srv.isEditableDefault ? ' · Editable default' : ''}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#040d1a] border border-white/10 text-gold">
                {srv.isVariablePrice
                  ? 'Variable'
                  : `${formatPKR(srv.unitPrice)}${srv.isEditableDefault ? '+' : ''}`}
              </span>

              <button
                type="button"
                onClick={() => openEdit(srv)}
                title="Edit Rate"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-gold/20 text-dim hover:text-gold"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void handleToggleActive(srv)}
                title={srv.active ? 'Hide from suggestions' : 'Show in suggestions'}
                className={`text-[10px] px-2 py-1 rounded-lg border font-medium ${
                  srv.active
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-dim'
                }`}
              >
                {srv.active ? 'On' : 'Off'}
              </button>

              <button
                type="button"
                onClick={() => void handleDelete(srv)}
                title="Remove service"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-dim hover:text-red-300"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Modal */}
      {(isAdding || editing) && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full glass-card rounded-2xl p-6 shadow-card border border-gold/30 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-cream">
                {editing ? 'Edit Service Rate' : 'Add New Service'}
              </h3>
              <button
                onClick={closeModal}
                className="p-1.5 rounded-lg bg-white/5 text-dim hover:text-cream"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs text-dim mb-1">Service Name *</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Color Print (A4)"
                  className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-sm text-cream outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-dim mb-1">Category</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3 py-2.5 text-sm text-cream outline-none"
                >
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-2 text-xs text-cream cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formVariable}
                    onChange={(e) => setFormVariable(e.target.checked)}
                    className="accent-[#f7a928]"
                  />
                  Variable / Manual Price
                </label>

                {!formVariable && (
                  <label className="flex items-center gap-2 text-xs text-cream cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formEditableDefault}
                      onChange={(e) => setFormEditableDefault(e.target.checked)}
                      className="accent-[#f7a928]"
                    />
                    Default Editable (+)
                  </label>
                )}
              </div>

              {!formVariable && (
                <div>
                  <label className="block text-xs text-dim mb-1">Unit Rate (Rs.) *</label>
                  <input
                    type="number"
                    min={1}
                    value={formPrice}
                    onChange={(e) => setFormPrice(e.target.value)}
                    placeholder="e.g. 150"
                    className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-sm font-mono text-cream outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs text-dim mb-1">
                  Search Keywords / Aliases (comma separated)
                </label>
                <input
                  type="text"
                  value={formAliases}
                  onChange={(e) => setFormAliases(e.target.value)}
                  placeholder="e.g. photo, pic, image"
                  className="w-full bg-[#040d1a] border border-white/15 focus:border-gold rounded-xl px-3.5 py-2.5 text-xs text-cream outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 rounded-xl border border-white/15 text-xs text-dim hover:text-cream"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-gold hover:bg-gold2 text-navy text-xs font-bold flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : 'Save Service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
