import { FileOutput, Minimize2, PenLine } from 'lucide-react';
import { AppSection } from '../../types/pdf';

interface SidebarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onOpenAbout: () => void;
}

const NAV_ITEMS: Array<{
  id: AppSection;
  label: string;
  icon: typeof PenLine;
}> = [
  { id: 'edit', label: 'Edit', icon: PenLine },
  { id: 'compress', label: 'Compress', icon: Minimize2 },
  { id: 'convert', label: 'Convert', icon: FileOutput },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  onOpenAbout,
}: SidebarProps) {
  return (
    <aside className="flex w-[76px] shrink-0 flex-col items-center bg-[#0c1b44] py-4 text-white select-none">
      {/* App Icon Button -> Opens About Modal */}
      <button
        type="button"
        onClick={onOpenAbout}
        title="About PDF Editor & Converter"
        className="mb-6 flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-sm ring-1 ring-white/25 transition hover:scale-105 hover:ring-sky-300"
      >
        <img
          src="/pdf-solution-logo-P-transparent.png"
          alt="PDF Solution"
          className="h-full w-full object-contain"
        />
      </button>

      {/* Primary Tool Switcher */}
      <nav className="flex w-full flex-col gap-2 px-1.5">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectSection(id)}
              className={`group flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[11px] font-medium transition ${
                isActive
                  ? 'bg-[#1e3a8a] text-white shadow-sm ring-1 ring-white/20'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon
                className={`h-5 w-5 transition ${
                  isActive ? 'text-sky-300' : 'text-slate-300 group-hover:text-white'
                }`}
              />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
