import { cn } from '../../utils/cn';
import type { LucideIcon } from 'lucide-react';

interface Props {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  color?: 'indigo' | 'green' | 'yellow' | 'red' | 'blue' | 'gray';
  className?: string;
}

const colorMap = {
  indigo: { bg: 'bg-indigo-50', icon: 'text-[#0f2942]', value: 'text-[#0f2942]' },
  green:  { bg: 'bg-green-50',  icon: 'text-green-600',  value: 'text-green-700' },
  yellow: { bg: 'bg-yellow-50', icon: 'text-yellow-600', value: 'text-yellow-700' },
  red:    { bg: 'bg-red-50',    icon: 'text-red-600',    value: 'text-red-700' },
  blue:   { bg: 'bg-blue-50',   icon: 'text-blue-600',   value: 'text-blue-700' },
  gray:   { bg: 'bg-gray-50',   icon: 'text-gray-600',   value: 'text-gray-700' },
};

export default function StatCard({ label, value, icon: Icon, color = 'indigo', className }: Props) {
  const c = colorMap[color];
  return (
    <div className={cn('card p-5 flex items-center gap-4', className)}>
      {Icon && (
        <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0', c.bg)}>
          <Icon className={cn('w-5 h-5', c.icon)} />
        </div>
      )}
      <div>
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
        <p className={cn('text-2xl font-bold mt-0.5', c.value)}>{value}</p>
      </div>
    </div>
  );
}
