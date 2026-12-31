import { BUILT_IN_CATEGORIES, VAULT_SCHEMA_VERSION, createBuiltInFields } from '../constants';
import { createStarterSnippets } from '../snippets';
import type { MultiProfileVaultStore, VaultData, VaultProfile } from '../types';

export interface ProfileTemplate {
  id: VaultProfile['id'];
  name: string;
  description: string;
  icon: string;
}

export const BUILT_IN_PROFILE_TEMPLATES: ProfileTemplate[] = [
  {
    id: 'personal',
    name: 'Personal',
    description: 'Core personal details, home address, and everyday contact info.',
    icon: 'User',
  },
  {
    id: 'college',
    name: 'College',
    description: 'Academic credentials, campus details, semester, and university forms.',
    icon: 'GraduationCap',
  },
  {
    id: 'job_applications',
    name: 'Job Applications',
    description: 'Work-ready profile, resume link, skills, GitHub, and job answers.',
    icon: 'Briefcase',
  },
  {
    id: 'freelance',
    name: 'Freelance',
    description: 'Client pitches, freelance portfolio, contact email, and proposals.',
    icon: 'Globe',
  },
];

export function createBlankProfile(
  template: ProfileTemplate,
  isBuiltIn: boolean,
  timestamp: string = new Date().toISOString(),
): VaultProfile {
  return {
    id: template.id,
    name: template.name,
    description: template.description,
    icon: template.icon,
    isBuiltIn,
    categories: BUILT_IN_CATEGORIES.map((c) => ({ ...c })),
    fields: createBuiltInFields(timestamp),
    snippets: createStarterSnippets(timestamp),
    recentActivity: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createDefaultMultiProfileStore(): MultiProfileVaultStore {
  const now = new Date().toISOString();
  return {
    schemaVersion: VAULT_SCHEMA_VERSION,
    activeProfileId: 'personal',
    profiles: BUILT_IN_PROFILE_TEMPLATES.map((tpl) => createBlankProfile(tpl, true, now)),
    onboardingCompleted: false,
  };
}

export function profileToVaultData(
  profile: VaultProfile,
  onboardingCompleted: boolean,
): VaultData {
  return {
    schemaVersion: VAULT_SCHEMA_VERSION,
    categories: profile.categories,
    fields: profile.fields,
    recentActivity: profile.recentActivity,
    onboardingCompleted,
  };
}
