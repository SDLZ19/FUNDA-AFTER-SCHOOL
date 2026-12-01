interface Props {
  title: string;
  description?: string;
  action?: React.ReactNode;
  dark?: boolean;
}

export default function PageHeader({ title, description, action, dark = false }: Props) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
      <div>
        <h1 className={`text-xl font-bold ${dark ? 'text-white' : 'text-gray-900'}`}>{title}</h1>
        {description && <p className={`text-sm mt-0.5 ${dark ? 'text-slate-300' : 'text-gray-500'}`}>{description}</p>}
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  );
}
