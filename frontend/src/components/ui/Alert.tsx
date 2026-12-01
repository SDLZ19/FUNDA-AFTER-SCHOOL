import { AlertCircle, CheckCircle, Info, XCircle, X } from 'lucide-react';
import { cn } from '../../utils/cn';

type Variant = 'info' | 'success' | 'warning' | 'error';

interface Props {
  variant?: Variant;
  title?: string;
  children: React.ReactNode;
  onClose?: () => void;
  className?: string;
}

const styles: Record<Variant, { wrapper: string; icon: string; Icon: React.ElementType }> = {
  info:    { wrapper: 'bg-blue-50 border-blue-200 text-blue-800',   icon: 'text-blue-500',   Icon: Info },
  success: { wrapper: 'bg-green-50 border-green-200 text-green-800', icon: 'text-green-500', Icon: CheckCircle },
  warning: { wrapper: 'bg-yellow-50 border-yellow-200 text-yellow-800', icon: 'text-yellow-500', Icon: AlertCircle },
  error:   { wrapper: 'bg-red-50 border-red-200 text-red-800',      icon: 'text-red-500',    Icon: XCircle },
};

export default function Alert({ variant = 'info', title, children, onClose, className }: Props) {
  const { wrapper, icon, Icon } = styles[variant];
  return (
    <div className={cn('flex gap-3 rounded-lg border p-4 text-sm', wrapper, className)} role="alert">
      <Icon className={cn('w-5 h-5 flex-shrink-0 mt-0.5', icon)} />
      <div className="flex-1">
        {title && <p className="font-semibold mb-1">{title}</p>}
        <div>{children}</div>
      </div>
      {onClose && (
        <button onClick={onClose} className="flex-shrink-0 opacity-60 hover:opacity-100">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
