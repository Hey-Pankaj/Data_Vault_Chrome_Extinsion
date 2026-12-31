import type { RecentActivityItem, VaultCategory, VaultField } from './vault';
import type { VaultSnippet } from './snippets';

export type BuiltInProfileId = 'personal' | 'college' | 'job_applications' | 'freelance';
export type ProfileId = BuiltInProfileId | (string & {});

export interface VaultProfile {
  id: ProfileId;
  name: string;
  description: string;
  icon: string;
  isBuiltIn: boolean;
  categories: VaultCategory[];
  fields: VaultField[];
  snippets: VaultSnippet[];
  recentActivity: RecentActivityItem[];
  createdAt: string;
  updatedAt: string;
}

export interface MultiProfileVaultStore {
  schemaVersion: number;
  activeProfileId: ProfileId;
  profiles: VaultProfile[];
  onboardingCompleted: boolean;
}

export interface CreateProfileInput {
  name: string;
  description?: string;
  icon?: string;
}
