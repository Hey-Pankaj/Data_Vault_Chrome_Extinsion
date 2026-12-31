import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRightLeft, CheckCircle2, Layers, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { CategoryIcon } from '../components';
import type { CreateProfileInput, ProfileId, VaultProfile } from '../types';
import { cn } from '../utils';

interface ProfilesPageProps {
  profiles: VaultProfile[];
  activeProfileId: ProfileId;
  onSwitchProfile: (profileId: ProfileId) => Promise<void>;
  onCreateProfile: (input: CreateProfileInput) => Promise<void>;
  onRenameProfile: (profileId: ProfileId, patch: Partial<CreateProfileInput>) => Promise<void>;
  onDeleteProfile: (profileId: ProfileId) => Promise<void>;
  onCopyFieldAcrossProfiles: (fieldId: string, targetProfileId: ProfileId) => Promise<void>;
  onNotify: (msg: string, variant?: 'success' | 'error' | 'info') => void;
}

export function ProfilesPage({
  profiles,
  activeProfileId,
  onSwitchProfile,
  onCreateProfile,
  onRenameProfile,
  onDeleteProfile,
  onCopyFieldAcrossProfiles,
  onNotify,
}: ProfilesPageProps) {
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<ProfileId | null>(null);
  const [editName, setEditName] = useState('');

  // Explicit user-approved cross-profile copy state
  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? profiles[0],
    [profiles, activeProfileId],
  );
  const populatedFields = useMemo(
    () => activeProfile.fields.filter((f) => f.value.trim().length > 0),
    [activeProfile],
  );
  const otherProfiles = useMemo(
    () => profiles.filter((p) => p.id !== activeProfile.id),
    [profiles, activeProfile.id],
  );

  const [selectedFieldId, setSelectedFieldId] = useState('');
  const [targetProfileId, setTargetProfileId] = useState(otherProfiles[0]?.id ?? '');
  const [transferBusy, setTransferBusy] = useState(false);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      await onCreateProfile({ name: newName, description: newDesc });
      onNotify(`Created and switched to profile "${newName.trim()}".`, 'success');
      setNewName('');
      setNewDesc('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create profile.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyField = async (e: FormEvent) => {
    e.preventDefault();
    const fieldId = selectedFieldId || populatedFields[0]?.id;
    const destId = targetProfileId || otherProfiles[0]?.id;
    if (!fieldId || !destId) return;

    setTransferBusy(true);
    try {
      await onCopyFieldAcrossProfiles(fieldId, destId);
      const destName = profiles.find((p) => p.id === destId)?.name ?? 'target profile';
      onNotify(`Copied selected field into "${destName}".`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to copy field.', 'error');
    } finally {
      setTransferBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-zinc-50">
          Isolated Information Profiles
        </h2>
        <p className="mt-0.5 text-xs text-zinc-400">
          Keep Personal, College, Job Applications, Freelance, and Custom profiles strictly separate.
          VaultX never mixes data across profiles without your explicit approval.
        </p>
      </div>

      {/* Isolation Guarantee Banner */}
      <div className="flex items-center gap-2.5 rounded-2xl border border-violet-500/20 bg-violet-500/5 px-4 py-3 text-xs text-zinc-300">
        <ShieldCheck className="h-4 w-4 shrink-0 text-violet-400" />
        <span>
          Active profile: <strong className="text-zinc-100">{activeProfile.name}</strong>.
          Command Palette, Snippets, and Smart Autofill read exclusively from this profile.
        </span>
      </div>

      {/* Profiles Grid */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {profiles.map((profile) => {
          const isActive = profile.id === activeProfileId;
          const savedCount = profile.fields.filter((f) => f.value.trim().length > 0).length;
          const snippetCount = profile.snippets.length;
          const isEditing = editingId === profile.id;

          return (
            <div
              key={profile.id}
              className={cn(
                'pdv-card flex flex-col justify-between rounded-2xl p-4 transition',
                isActive && 'border-violet-500/50 bg-violet-500/5',
              )}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/10 text-violet-300">
                      <CategoryIcon name={profile.icon} className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="rounded-lg border border-violet-500/50 bg-[#0b0b12] px-2 py-1 text-xs text-zinc-100"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              void onRenameProfile(profile.id, { name: editName }).then(() =>
                                setEditingId(null),
                              );
                            }}
                            className="rounded-lg bg-violet-600 px-2 py-1 text-[11px] text-white"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-sm font-semibold text-zinc-100">
                            {profile.name}
                          </h3>
                          {isActive && (
                            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                              Active
                            </span>
                          )}
                        </div>
                      )}
                      <p className="mt-0.5 text-[11px] text-zinc-400">
                        {savedCount} saved fields · {snippetCount} snippets
                      </p>
                    </div>
                  </div>

                  {!profile.isBuiltIn && !isEditing && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(profile.id);
                          setEditName(profile.name);
                        }}
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                        title="Rename profile"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onDeleteProfile(profile.id).then(() =>
                            onNotify(`Deleted profile "${profile.name}".`, 'info'),
                          )
                        }
                        className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-300"
                        title="Delete custom profile"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="mt-2.5 text-xs text-zinc-400">{profile.description}</p>
              </div>

              <div className="mt-4 flex justify-end">
                {isActive ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Currently Selected
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      void onSwitchProfile(profile.id).then(() =>
                        onNotify(`Switched to "${profile.name}" profile.`, 'success'),
                      )
                    }
                    className="rounded-xl border border-violet-500/35 bg-violet-500/15 px-3.5 py-1.5 text-xs font-medium text-violet-200 transition hover:bg-violet-500/25"
                  >
                    Switch to Profile
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create Custom Profile & Explicit Cross-Profile Copy */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <form onSubmit={handleCreate} className="pdv-card space-y-3.5 rounded-2xl p-5">
          <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
            <Layers className="h-4 w-4 text-violet-400" />
            <h3 className="text-sm font-semibold text-zinc-100">Create Custom Profile</h3>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Profile Name</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Open Source, Research, Startup"
              required
              className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-sm text-zinc-100 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-300">Description</label>
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Optional description..."
              className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {creating ? 'Creating...' : 'Create Profile'}
          </button>
        </form>

        <form onSubmit={handleCopyField} className="pdv-card space-y-3.5 rounded-2xl p-5">
          <div className="flex items-center gap-2 border-b border-zinc-800 pb-3">
            <ArrowRightLeft className="h-4 w-4 text-blue-400" />
            <h3 className="text-sm font-semibold text-zinc-100">
              Explicit Copy to Another Profile
            </h3>
          </div>

          <p className="text-xs text-zinc-400">
            Copy one specific saved field from <strong>{activeProfile.name}</strong> into another
            profile only when you choose to share it.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Field from {activeProfile.name}
              </label>
              <select
                value={selectedFieldId || populatedFields[0]?.id || ''}
                onChange={(e) => setSelectedFieldId(e.target.value)}
                disabled={populatedFields.length === 0}
                className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none"
              >
                {populatedFields.length === 0 ? (
                  <option value="">No saved fields yet</option>
                ) : (
                  populatedFields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">
                Destination Profile
              </label>
              <select
                value={targetProfileId || otherProfiles[0]?.id || ''}
                onChange={(e) => setTargetProfileId(e.target.value)}
                disabled={otherProfiles.length === 0}
                className="w-full rounded-xl border border-zinc-800 bg-[#0b0b13] px-3 py-2 text-xs text-zinc-100 focus:border-violet-500 focus:outline-none"
              >
                {otherProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={transferBusy || populatedFields.length === 0 || otherProfiles.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/35 bg-blue-500/20 px-4 py-2 text-xs font-medium text-blue-100 hover:bg-blue-500/30 disabled:opacity-50"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            {transferBusy ? 'Copying...' : 'Approve & Copy Field'}
          </button>
        </form>
      </div>
    </div>
  );
}
