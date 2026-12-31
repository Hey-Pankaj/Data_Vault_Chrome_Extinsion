import { Search, X } from 'lucide-react';
import { cn } from '../utils';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  compact?: boolean;
  className?: string;
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search fields, values, categories, or keywords...',
  autoFocus = false,
  compact = false,
  className,
}: SearchBarProps) {
  return (
    <div className={cn('relative flex items-center', className)}>
      <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-zinc-400" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={cn(
          'w-full rounded-xl border border-zinc-800/90 bg-[#11111c] pl-10 pr-9 text-zinc-100 placeholder:text-zinc-500 transition focus:border-violet-500/70 focus:outline-none focus:ring-2 focus:ring-violet-500/20',
          compact ? 'py-2 text-xs' : 'py-2.5 text-sm',
        )}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-2.5 rounded-md p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
          aria-label="Clear search"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
