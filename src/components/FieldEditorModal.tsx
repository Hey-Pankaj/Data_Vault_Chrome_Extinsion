import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  CategoryId,
  CreateFieldInput,
  FieldInputType,
  UpdateFieldInput,
  VaultCategory,
  VaultField,
} from '../types';

interface FieldEditorModalProps {
  categories: VaultCategory[];
  defaultCategoryId: CategoryId;
  editingField?: VaultField | null;
  onClose: () => void;
  onCreate: (input: CreateFieldInput) => Promise<void>;
  onUpdate: (fieldId: string, patch: UpdateFieldInput) => Promise<void>;
}

const INPUT_TYPES: Array<{ value: FieldInputType; label: string }> = [
  { value: 'text', label: 'Text' },
  { value: 'email', label: 'Email' },
  { value: 'tel', label: 'Phone' },
  { value: 'url', label: 'URL / Link' },
  { value: 'date', label: 'Date' },
  { value: 'number', label: 'Number' },
  { value: 'textarea', label: 'Multi-line Text' },
];

export function FieldEditorModal({
  categories,
  defaultCategoryId,
  editingField,
  onClose,
  onCreate,
  onUpdate,
}: FieldEditorModalProps) {
  const isEditing = Boolean(editingField);
  const [categoryId, setCategoryId] = useState<CategoryId>(
    editingField?.categoryId ?? defaultCategoryId,
  );
  const [label, setLabel] = useState(editingField?.label ?? '');
  const [value, setValue] = useState(editingField?.value ?? '');
  const [inputType, setInputType] = useState<FieldInputType>(editingField?.inputType ?? 'text');
  const [aliasesText, setAliasesText] = useState(editingField?.aliases.join(', ') ?? '');
  const [tagsText, setTagsText] = useState((editingField?.tags ?? []).join(', '));
  const [isSensitive, setIsSensitive] = useState(editingField?.isSensitive ?? false);
  const [isFavorite, setIsFavorite] = useState(editingField?.isFavorite ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const parsedAliases = aliasesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedTags = tagsText
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    try {
      if (isEditing && editingField) {
        await onUpdate(editingField.id, {
          categoryId: editingField.isBuiltIn ? editingField.categoryId : categoryId,
          label: editingField.isBuiltIn ? editingField.label : label,
          value,
          inputType: editingField.isBuiltIn ? editingField.inputType : inputType,
          aliases: parsedAliases,
          tags: parsedTags,
          isSensitive,
          isFavorite,
        });
      } else {
        await onCreate({
          categoryId,
          label,
          value,
          inputType,
          aliases: parsedAliases,
          tags: parsedTags,
          isSensitive,
          isFavorite,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save field.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="pdv-card w-full max-w-lg rounded-2xl p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <h2 className="text-base font-semibold text-zinc-100">
            {isEditing ? `Edit "${editingField?.label}"` : 'Add New Field'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Category</label>
              <select
                value={categoryId}
                disabled={Boolean(editingField?.isBuiltIn)}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none disabled:opacity-60"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Input Type</label>
              <select
                value={inputType}
                disabled={Boolean(editingField?.isBuiltIn)}
                onChange={(e) => setInputType(e.target.value as FieldInputType)}
                className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none disabled:opacity-60"
              >
                {INPUT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Field Label</label>
            <input
              type="text"
              value={label}
              disabled={Boolean(editingField?.isBuiltIn)}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. LeetCode Profile, Passport Number, Roll Number"
              required
              className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none disabled:opacity-60"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Saved Value</label>
            {inputType === 'textarea' ? (
              <textarea
                rows={3}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Enter value..."
                className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
              />
            ) : inputType === 'select' && editingField?.options?.length ? (
              <select
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
              >
                <option value="">Select value...</option>
                {editingField.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={inputType === 'date' ? 'date' : 'text'}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={editingField?.placeholder ?? 'Enter value...'}
                className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
              />
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">
              Tags <span className="text-zinc-500">(comma-separated)</span>
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="e.g. identity, job, links"
              className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">
              Autofill Matching Keywords <span className="text-zinc-500">(comma-separated)</span>
            </label>
            <input
              type="text"
              value={aliasesText}
              onChange={(e) => setAliasesText(e.target.value)}
              placeholder="e.g. roll no, student id, registration number"
              className="w-full rounded-xl border border-zinc-800 bg-[#0d0d16] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={isSensitive}
                onChange={(e) => setIsSensitive(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-violet-500"
              />
              Mark as sensitive (confirm before autofill)
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={isFavorite}
                onChange={(e) => setIsFavorite(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 accent-violet-500"
              />
              Pin to favorites
            </label>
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
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Field'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
