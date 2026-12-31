import type { CreateFieldInput, UpdateFieldInput, VaultData, VaultField } from '../types';
import { CategoryFieldsView } from './CategoryFieldsView';

interface ProfessionalPageProps {
  vaultData: VaultData;
  copiedId: string | null;
  onCopyField: (field: VaultField) => void;
  onQuickSave: (fieldId: string, nextValue: string) => Promise<void>;
  onCreateField: (input: CreateFieldInput) => Promise<void>;
  onUpdateField: (fieldId: string, patch: UpdateFieldInput) => Promise<void>;
  onDeleteField: (field: VaultField) => Promise<void>;
  onToggleFavorite: (fieldId: string) => Promise<void>;
}

export function ProfessionalPage(props: ProfessionalPageProps) {
  return (
    <CategoryFieldsView
      title="Professional Information"
      subtitle="Skills, GitHub, LinkedIn, portfolio, resume link, and professional summary."
      categories={props.vaultData.categories}
      targetCategoryIds={['professional']}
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
