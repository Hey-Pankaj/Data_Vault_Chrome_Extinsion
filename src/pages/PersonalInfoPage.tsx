import type { CreateFieldInput, UpdateFieldInput, VaultData, VaultField } from '../types';
import { CategoryFieldsView } from './CategoryFieldsView';

interface CategoryScreenProps {
  vaultData: VaultData;
  copiedId: string | null;
  onCopyField: (field: VaultField) => void;
  onQuickSave: (fieldId: string, nextValue: string) => Promise<void>;
  onCreateField: (input: CreateFieldInput) => Promise<void>;
  onUpdateField: (fieldId: string, patch: UpdateFieldInput) => Promise<void>;
  onDeleteField: (field: VaultField) => Promise<void>;
  onToggleFavorite: (fieldId: string) => Promise<void>;
}

export function PersonalInfoPage(props: CategoryScreenProps) {
  return (
    <CategoryFieldsView
      title="Personal, Contact & Address"
      subtitle="Core identity, emails, phone numbers, and residential address details."
      categories={props.vaultData.categories}
      targetCategoryIds={['personal', 'contact', 'address']}
      fields={props.vaultData.fields}
      copiedId={props.copiedId}
      onCopy={props.onCopyField}
      onQuickSave={props.onQuickSave}
      onCreateField={props.onCreateField}
      onUpdateField={props.onUpdateField}
      onDeleteField={props.onDeleteField}
      onToggleFavorite={props.onToggleFavorite}
    />
  );
}
