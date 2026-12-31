import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { CreateCategoryInput, VaultCategory } from '../types';
import { cn } from '../utils';
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from './CategoryIcon';

interface CategoryModalProps {
  editingCategory?: VaultCategory | null;
  onClose: () => void;
  onSave: (input: CreateCategoryInput) => Promise<void>;
}

export function CategoryModal({ editingCategory, onClose, onSave }: CategoryModalProps) {
  const [name, setName] = useState(editingCategory?.name ?? '');
  const [description, setDescription] = useState(editingCategory?.description ?? '');
  const [icon, setIcon] = useState(editingCategory?.icon ?? 'FolderKanban');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave({ name, description, icon });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save category.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="pdv-card w-full max-w-md rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h2 className="text-base font-semibold text-zinc-100">
            {editingCategory ? 'Edit Category' : 'Create Custom Category'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Category Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Hackathons, Travel Documents, Medical"
              required
              autoFocus
              className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Description</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief note about what belongs here..."
              className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">Icon</label>
            <div className="grid grid-cols-4 gap-2">
              {CATEGORY_ICON_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setIcon(opt)}
                  className={cn(
                    'flex items-center justify-center rounded-xl border py-2.5 transition',
                    icon === opt
                      ? 'border-violet-500 bg-violet-500/20 text-violet-200'
                      : 'border-zinc-800 bg-[#0d0d16] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200',
                  )}
                >
                  <CategoryIcon name={opt} className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-zinc-800 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-medium text-white hover:from-violet-500 hover:to-blue-500 disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingCategory ? 'Update Category' : 'Create Category'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
