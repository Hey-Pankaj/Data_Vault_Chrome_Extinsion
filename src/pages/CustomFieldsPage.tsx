import { useMemo, useState } from 'react';
import { FolderPlus, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  CategoryIcon,
  CategoryModal,
  EmptyState,
  FieldCard,
  FieldEditorModal,
  SearchBar,
} from '../components';
import { searchVaultFields } from '../services';
import type {
  CategoryId,
  CreateCategoryInput,
  CreateFieldInput,
  UpdateFieldInput,
  VaultCategory,
  VaultData,
  VaultField,
} from '../types';
import { cn } from '../utils';

interface CustomFieldsPageProps {
  vaultData: VaultData;
  copiedId: string | null;
  onCopyField: (field: VaultField) => void;
  onQuickSave: (fieldId: string, nextValue: string) => Promise<void>;
  onCreateField: (input: CreateFieldInput) => Promise<void>;
  onUpdateField: (fieldId: string, patch: UpdateFieldInput) => Promise<void>;
  onDeleteField: (field: VaultField) => Promise<void>;
  onToggleFavorite: (fieldId: string) => Promise<void>;
  onCreateCategory: (input: CreateCategoryInput) => Promise<void>;
  onEditCategory: (categoryId: CategoryId, patch: Partial<CreateCategoryInput>) => Promise<void>;
  onDeleteCategory: (categoryId: CategoryId) => Promise<void>;
}

export function CustomFieldsPage({
  vaultData,
  copiedId,
  onCopyField,
  onQuickSave,
  onCreateField,
  onUpdateField,
  onDeleteField,
  onToggleFavorite,
  onCreateCategory,
  onEditCategory,
  onDeleteCategory,
}: CustomFieldsPageProps) {
  const customCategories = useMemo(
    () => vaultData.categories.filter((c) => c.id === 'custom' || !c.isBuiltIn),
    [vaultData.categories],
  );

  const [selectedCatId, setSelectedCatId] = useState<CategoryId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [showFieldModal, setShowFieldModal] = useState(false);
  const [editingField, setEditingField] = useState<VaultField | null>(null);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<VaultCategory | null>(null);

  const customCatIds = useMemo(
    () => new Set(customCategories.map((c) => c.id)),
    [customCategories],
  );

  const filteredFields = useMemo(() => {
    const base = vaultData.fields.filter((f) => customCatIds.has(f.categoryId));
    return searchVaultFields(base, vaultData.categories, query, {
      categoryId: selectedCatId,
    });
  }, [vaultData.fields, vaultData.categories, customCatIds, query, selectedCatId]);

  const categoryMap = useMemo(
    () => new Map(vaultData.categories.map((c) => [c.id, c])),
    [vaultData.categories],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
            Custom Categories & Fields
          </h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            Create custom categories and specialized fields with autofill keywords.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowCategoryModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#12121e] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-blue-500/40"
          >
            <FolderPlus className="h-4 w-4 text-blue-400" />
            New Category
          </button>
          <button
            type="button"
            onClick={() => setShowFieldModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg shadow-violet-950/30 transition hover:from-violet-500 hover:to-blue-500"
          >
            <Plus className="h-4 w-4" />
            Add Custom Field
          </button>
        </div>
      </div>

      {/* Category Chips */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedCatId('all')}
          className={cn(
            'rounded-xl border px-3 py-1.5 text-xs font-medium transition',
            selectedCatId === 'all'
              ? 'border-violet-500/40 bg-violet-500/20 text-violet-200'
              : 'border-zinc-800 bg-[#10101a] text-zinc-400 hover:text-zinc-200',
          )}
        >
          All Custom ({vaultData.fields.filter((f) => customCatIds.has(f.categoryId)).length})
        </button>

        {customCategories.map((cat) => {
          const count = vaultData.fields.filter((f) => f.categoryId === cat.id).length;
          return (
            <div
              key={cat.id}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-medium transition',
                selectedCatId === cat.id
                  ? 'border-violet-500/40 bg-violet-500/20 text-violet-200'
                  : 'border-zinc-800 bg-[#10101a] text-zinc-300',
              )}
            >
              <button
                type="button"
                onClick={() => setSelectedCatId(cat.id)}
                className="inline-flex items-center gap-1.5 py-0.5"
              >
                <CategoryIcon name={cat.icon} className="h-3.5 w-3.5" />
                <span>{cat.name}</span>
                <span className="text-[10px] text-zinc-500">({count})</span>
              </button>

              {!cat.isBuiltIn && (
                <div className="ml-1 flex items-center gap-0.5 border-l border-zinc-800 pl-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingCategory(cat)}
                    className="rounded p-0.5 text-zinc-400 hover:text-zinc-100"
                    title="Rename category"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedCatId === cat.id) setSelectedCatId('all');
                      void onDeleteCategory(cat.id);
                    }}
                    className="rounded p-0.5 text-zinc-400 hover:text-rose-300"
                    title="Delete category and its fields"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <SearchBar
        value={query}
        onChange={setQuery}
        placeholder="Search custom fields and categories..."
      />

      {filteredFields.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" />}
          title="No custom fields yet"
          description="Add custom fields like Student ID, Coding Handles, T-Shirt Size, or create your own custom categories."
          action={
            <button
              type="button"
              onClick={() => setShowFieldModal(true)}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-medium text-white"
            >
              Add Your First Custom Field
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filteredFields.map((field) => (
            <FieldCard
              key={field.id}
              field={field}
              categoryLabel={categoryMap.get(field.categoryId)?.name}
              isCopied={copiedId === field.id}
              onCopy={onCopyField}
              onQuickSave={onQuickSave}
              onToggleFavorite={onToggleFavorite}
              onEditModal={setEditingField}
              onDelete={onDeleteField}
            />
          ))}
        </div>
      )}

      {(showFieldModal || editingField) && (
        <FieldEditorModal
          categories={vaultData.categories}
          defaultCategoryId={selectedCatId === 'all' ? 'custom' : selectedCatId}
          editingField={editingField}
          onClose={() => {
            setShowFieldModal(false);
            setEditingField(null);
          }}
          onCreate={onCreateField}
          onUpdate={onUpdateField}
        />
      )}

      {(showCategoryModal || editingCategory) && (
        <CategoryModal
          editingCategory={editingCategory}
          onClose={() => {
            setShowCategoryModal(false);
            setEditingCategory(null);
          }}
          onSave={async (input) => {
            if (editingCategory) {
              await onEditCategory(editingCategory.id, input);
            } else {
              await onCreateCategory(input);
            }
          }}
        />
      )}
    </div>
  );
}
