import {
  Briefcase,
  Command,
  DatabaseBackup,
  FileCode2,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Lock,
  Settings,
  Shield,
  Sparkles,
  User,
  Wand2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type {
  ProfileId,
  ScreenId,
  StorageQuotaInfo,
  VaultLockState,
  VaultProfile,
} from '../types';
import { cn, formatBytes } from '../utils';

interface NavItem {
  id: ScreenId;
  label: string;
  icon: LucideIcon;
  section: 'overview' | 'vault' | 'system';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'overview' },
  { id: 'snippets', label: 'Snippets', icon: FileCode2, section: 'overview' },
  { id: 'autofill', label: 'Smart Autofill', icon: Wand2, section: 'overview' },
  { id: 'profiles', label: 'Profiles', icon: Layers, section: 'overview' },
  { id: 'personal', label: 'Personal & Contact', icon: User, section: 'vault' },
  { id: 'education', label: 'Education', icon: GraduationCap, section: 'vault' },
  { id: 'professional', label: 'Professional', icon: Briefcase, section: 'vault' },
  { id: 'custom', label: 'Custom Fields', icon: Sparkles, section: 'vault' },
  { id: 'backup', label: 'Backup & Restore', icon: DatabaseBackup, section: 'system' },
  { id: 'settings', label: 'Settings', icon: Settings, section: 'system' },
  { id: 'welcome', label: 'Setup & Privacy', icon: Shield, section: 'system' },
];

interface SidebarProps {
  activeScreen: ScreenId;
  onSelectScreen: (screen: ScreenId) => void;
  profiles: VaultProfile[];
  activeProfileId: ProfileId;
  onSwitchProfile: (profileId: ProfileId) => void;
  onOpenCommandPalette: () => void;
  lockState: VaultLockState;
  quota: StorageQuotaInfo | null;
  onLockNow: () => void;
}

export function Sidebar({
  activeScreen,
  onSelectScreen,
  profiles,
  activeProfileId,
  onSwitchProfile,
  onOpenCommandPalette,
  lockState,
  quota,
  onLockNow,
}: SidebarProps) {
  const renderGroup = (section: NavItem['section'], title: string) => (
    <div className="space-y-1">
      <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
        {title}
      </p>
      {NAV_ITEMS.filter((item) => item.section === section).map((item) => {
        const Icon = item.icon;
        const active = activeScreen === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectScreen(item.id)}
            className={cn(
              'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition',
              active
                ? 'border border-violet-500/30 bg-violet-500/15 text-zinc-50'
                : 'border border-transparent text-zinc-400 hover:bg-zinc-900/70 hover:text-zinc-200',
            )}
          >
            <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-violet-300' : 'text-zinc-500')} />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <aside className="flex w-full shrink-0 flex-col justify-between border-b border-zinc-800/80 bg-[#0b0b12] p-4 lg:min-h-screen lg:w-64 lg:border-b-0 lg:border-r">
      <div>
        <div className="flex items-center gap-2.5 px-2 pb-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-500/30 bg-violet-600/20 text-violet-300">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-zinc-50">VaultX</h1>
            <p className="text-[11px] text-zinc-400">Personal Workspace</p>
          </div>
        </div>

        {/* Active Profile Switcher + Command Palette trigger */}
        <div className="mb-4 space-y-2">
          <div>
            <label htmlFor="vaultx-profile-select" className="sr-only">
              Active Profile
            </label>
            <select
              id="vaultx-profile-select"
              value={activeProfileId}
              onChange={(e) => onSwitchProfile(e.target.value)}
              className="w-full rounded-xl border border-zinc-800 bg-[#10101a] px-3 py-2 text-xs font-medium text-zinc-100 focus:border-violet-500 focus:outline-none"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Profile: {p.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="flex w-full items-center justify-between rounded-xl border border-zinc-800 bg-[#10101a] px-3 py-2 text-xs text-zinc-300 transition hover:border-violet-500/40 hover:text-zinc-100"
          >
            <span className="inline-flex items-center gap-2">
              <Command className="h-3.5 w-3.5 text-violet-400" />
              Command Palette
            </span>
            <kbd className="rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-400">
              Ctrl+K
            </kbd>
          </button>
        </div>

        <nav className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-1 lg:space-y-4">
          {renderGroup('overview', 'Workspace')}
          {renderGroup('vault', 'Data Vault')}
          {renderGroup('system', 'Security & Tools')}
        </nav>
      </div>

      <div className="mt-6 space-y-3 border-t border-zinc-800/80 pt-4">
        {quota && (
          <div className="rounded-xl border border-zinc-800/80 bg-[#0f0f18] px-3 py-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">Local Storage</span>
              <span className="font-medium text-zinc-200">{formatBytes(quota.bytesInUse)}</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-violet-500"
                style={{ width: `${Math.max(2, quota.percentUsed)}%` }}
              />
            </div>
            <p className="mt-1 text-[10px] text-zinc-500">
              {quota.percentUsed}% of {formatBytes(quota.quotaBytes)} local quota
            </p>
          </div>
        )}

        {lockState.isPinEnabled && (
          <button
            type="button"
            onClick={onLockNow}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-[#12121e] px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-violet-500/40 hover:text-white"
          >
            <Lock className="h-3.5 w-3.5 text-violet-400" />
            Lock Vault Now
          </button>
        )}
      </div>
    </aside>
  );
}
