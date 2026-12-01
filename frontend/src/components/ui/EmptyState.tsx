import type { LucideIcon } from 'lucide-react';

interface Props {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  dark?: boolean;
}

export default function EmptyState({ icon: Icon, title, description, action, dark = false }: Props) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
      {Icon && (
        <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
          <Icon className="w-7 h-7 text-gray-400" />
        </div>
      )}
      <h3 className={`text-base font-semibold mb-1 ${dark ? 'text-white' : 'text-gray-900'}`}>{title}</h3>
      {description && <p className={`text-sm max-w-sm mb-4 ${dark ? 'text-slate-300' : 'text-gray-500'}`}>{description}</p>}
      {action}
    </div>
  );
}
