import { BUILT_IN_CATEGORIES, createBuiltInFields } from '../constants';
import { createStarterSnippets } from '../snippets';
import type {
  CreateProfileInput,
  MultiProfileVaultStore,
  ProfileId,
  VaultCategory,
  VaultField,
  VaultProfile,
  VaultSnippet,
} from '../types';
import { normalizeText, slugifyKey } from '../utils';
import { createBlankProfile } from './defaultProfiles';

export function getActiveProfile(store: MultiProfileVaultStore): VaultProfile {
  return (
    store.profiles.find((p) => p.id === store.activeProfileId) ??
    store.profiles[0]
  );
}

export function normalizeProfileSchema(profile: VaultProfile): VaultProfile {
  const categoryMap = new Map<string, VaultCategory>(
    profile.categories.map((c) => [c.id, { ...c }]),
  );
  for (const builtIn of BUILT_IN_CATEGORIES) {
    if (!categoryMap.has(builtIn.id)) {
      categoryMap.set(builtIn.id, { ...builtIn });
    }
  }

  const fieldByKey = new Map<string, VaultField>();
  for (const f of profile.fields) {
    // Migrate legacy v1 "current_role" field cleanly to "professional_summary" if empty or preserve as custom
    if (f.key === 'current_role' && !profile.fields.some((x) => x.key === 'professional_summary')) {
      fieldByKey.set(`${f.categoryId}::professional_summary`, {
        ...f,
        id: 'field_professional_summary',
        key: 'professional_summary',
        label: 'Professional Summary',
        tags: f.tags ?? ['work', 'bio'],
      });
      continue;
    }
    fieldByKey.set(`${f.categoryId}::${f.key}`, {
      ...f,
      tags: Array.isArray(f.tags) ? f.tags : [],
    });
  }

  for (const bf of createBuiltInFields()) {
    const composite = `${bf.categoryId}::${bf.key}`;
    if (!fieldByKey.has(composite)) {
      fieldByKey.set(composite, bf);
    }
  }

  const snippets: VaultSnippet[] = Array.isArray(profile.snippets)
    ? profile.snippets.map((s) => ({
        ...s,
        tags: Array.isArray(s.tags) ? s.tags : [],
      }))
    : createStarterSnippets();

  return {
    ...profile,
    categories: Array.from(categoryMap.values()).sort((a, b) => a.order - b.order),
    fields: Array.from(fieldByKey.values()),
    snippets,
    recentActivity: Array.isArray(profile.recentActivity) ? profile.recentActivity : [],
  };
}

export function createProfileInStore(
  store: MultiProfileVaultStore,
  input: CreateProfileInput,
): MultiProfileVaultStore {
  const name = input.name.trim();
  if (!name) throw new Error('Profile name is required.');

  const duplicate = store.profiles.some(
    (p) => normalizeText(p.name) === normalizeText(name),
  );
  if (duplicate) {
    throw new Error(`A profile named "${name}" already exists.`);
  }

  const baseId = slugifyKey(name) || `profile_${Date.now()}`;
  const id = store.profiles.some((p) => p.id === baseId)
    ? `${baseId}_${Date.now()}`
    : baseId;

  const newProfile = createBlankProfile(
    {
      id,
      name,
      description: input.description?.trim() || 'Custom isolated information profile.',
      icon: input.icon ?? 'Layers',
    },
    false,
  );

  return {
    ...store,
    activeProfileId: newProfile.id,
    profiles: [...store.profiles, newProfile],
  };
}

export function renameProfileInStore(
  store: MultiProfileVaultStore,
  profileId: ProfileId,
  patch: Partial<CreateProfileInput>,
): MultiProfileVaultStore {
  const target = store.profiles.find((p) => p.id === profileId);
  if (!target) throw new Error('Profile not found.');

  const nextName = patch.name !== undefined ? patch.name.trim() : target.name;
  if (!nextName) throw new Error('Profile name cannot be empty.');

  const duplicate = store.profiles.some(
    (p) => p.id !== profileId && normalizeText(p.name) === normalizeText(nextName),
  );
  if (duplicate) {
    throw new Error(`A profile named "${nextName}" already exists.`);
  }

  return {
    ...store,
    profiles: store.profiles.map((p) =>
      p.id === profileId
        ? {
            ...p,
            name: nextName,
            description:
              patch.description !== undefined ? patch.description.trim() : p.description,
            icon: patch.icon ?? p.icon,
            updatedAt: new Date().toISOString(),
          }
        : p,
    ),
  };
}

export function deleteProfileInStore(
  store: MultiProfileVaultStore,
  profileId: ProfileId,
): MultiProfileVaultStore {
  const target = store.profiles.find((p) => p.id === profileId);
  if (!target) return store;
  if (target.isBuiltIn) throw new Error('Built-in profiles cannot be deleted.');
  if (store.profiles.length <= 1) throw new Error('At least one profile must remain.');

  const remaining = store.profiles.filter((p) => p.id !== profileId);
  const nextActive =
    store.activeProfileId === profileId ? remaining[0].id : store.activeProfileId;

  return {
    ...store,
    activeProfileId: nextActive,
    profiles: remaining,
  };
}
