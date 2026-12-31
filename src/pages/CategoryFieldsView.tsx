import { useMemo, useState } from 'react';
import { Filter, Plus, Star } from 'lucide-react';
import {
  CategoryIcon,
  EmptyState,
  FieldCard,
  FieldEditorModal,
  SearchBar,
} from '../components';
import { searchVaultFields } from '../services';
import type {
  CategoryId,
  CreateFieldInput,
  UpdateFieldInput,
  VaultCategory,
  VaultField,
} from '../types';
import { cn } from '../utils';

interface CategoryFieldsViewProps {
  title: string;
  subtitle: string;
  categories: VaultCategory[];
  targetCategoryIds: CategoryId[];
  fields: VaultField[];
  copiedId: string | null;
  onCopy: (field: VaultField) => void;
  onQuickSave: (fieldId: string, nextValue: string) => Promise<void>;
  onCreateField: (input: CreateFieldInput) => Promise<void>;
  onUpdateField: (fieldId: string, patch: UpdateFieldInput) => Promise<void>;
  onDeleteField: (field: VaultField) => Promise<void>;
  onToggleFavorite: (fieldId: string) => Promise<void>;
}

export function CategoryFieldsView({
  title,
  subtitle,
  categories,
  targetCategoryIds,
  fields,
  copiedId,
  onCopy,
  onQuickSave,
  onCreateField,
  onUpdateField,
  onDeleteField,
  onToggleFavorite,
}: CategoryFieldsViewProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<CategoryId | 'all'>(
    targetCategoryIds.length === 1 ? targetCategoryIds[0] : 'all',
  );
  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [onlyPopulated, setOnlyPopulated] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingField, setEditingField] = useState<VaultField | null>(null);

  const relevantCategories = useMemo(
    () => categories.filter((c) => targetCategoryIds.includes(c.id)),
    [categories, targetCategoryIds],
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const scopedFields = useMemo(() => {
    const base = fields.filter((f) => targetCategoryIds.includes(f.categoryId));
    return searchVaultFields(base, categories, query, {
      categoryId: selectedCategoryId,
      onlyFavorites,
      onlyPopulated,
    });
  }, [fields, targetCategoryIds, categories, query, selectedCategoryId, onlyFavorites, onlyPopulated]);

  const defaultModalCategory =
    selectedCategoryId !== 'all' ? selectedCategoryId : targetCategoryIds[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-50">{title}</h2>
          <p className="mt-0.5 text-xs text-zinc-400">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg shadow-violet-950/30 transition hover:from-violet-500 hover:to-blue-500"
        >
          <Plus className="h-4 w-4" />
          Add Field
        </button>
      </div>

      {relevantCategories.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategoryId('all')}
            className={cn(
              'rounded-xl border px-3 py-1.5 text-xs font-medium transition',
              selectedCategoryId === 'all'
                ? 'border-violet-500/40 bg-violet-500/20 text-violet-200'
                : 'border-zinc-800 bg-[#10101a] text-zinc-400 hover:text-zinc-200',
            )}
          >
            All Sections
          </button>
          {relevantCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition',
                selectedCategoryId === cat.id
                  ? 'border-violet-500/40 bg-violet-500/20 text-violet-200'
                  : 'border-zinc-800 bg-[#10101a] text-zinc-400 hover:text-zinc-200',
              )}
            >
              <CategoryIcon name={cat.icon} className="h-3.5 w-3.5" />
              {cat.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder={`Search ${title.toLowerCase()}...`}
          className="flex-1"
        />

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition',
              onlyFavorites
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-zinc-800 bg-[#11111c] text-zinc-400 hover:text-zinc-200',
            )}
          >
            <Star className="h-3.5 w-3.5" />
            Favorites
          </button>

          <button
            type="button"
            onClick={() => setOnlyPopulated((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition',
              onlyPopulated
                ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                : 'border-zinc-800 bg-[#11111c] text-zinc-400 hover:text-zinc-200',
            )}
          >
            <Filter className="h-3.5 w-3.5" />
            Saved Only
          </button>
        </div>
      </div>

      {scopedFields.length === 0 ? (
        <EmptyState
          icon={<Filter className="h-5 w-5" />}
          title="No matching fields"
          description="Try clearing your search or filters, or add a new custom field to this section."
          action={
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setOnlyFavorites(false);
                setOnlyPopulated(false);
              }}
              className="rounded-xl border border-zinc-800 bg-[#12121e] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-violet-500/40"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {scopedFields.map((field) => (
            <FieldCard
              key={field.id}
              field={field}
              categoryLabel={
                relevantCategories.length > 1
                  ? categoryMap.get(field.categoryId)?.name
                  : undefined
              }
              isCopied={copiedId === field.id}
              onCopy={onCopy}
              onQuickSave={onQuickSave}
              onToggleFavorite={onToggleFavorite}
              onEditModal={setEditingField}
              onDelete={onDeleteField}
            />
          ))}
        </div>
      )}

      {(showAddModal || editingField) && (
        <FieldEditorModal
          categories={relevantCategories}
          defaultCategoryId={defaultModalCategory}
          editingField={editingField}
          onClose={() => {
            setShowAddModal(false);
            setEditingField(null);
          }}
          onCreate={onCreateField}
          onUpdate={onUpdateField}
        />
      )}
    </div>
  );
}
