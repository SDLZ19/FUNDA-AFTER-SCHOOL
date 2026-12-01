import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

interface BaseProps {
  label: string;
  error?: string;
  required?: boolean;
  hint?: string;
}

type InputProps = BaseProps & InputHTMLAttributes<HTMLInputElement>;
type SelectProps = BaseProps & SelectHTMLAttributes<HTMLSelectElement> & { children: React.ReactNode };
type TextareaProps = BaseProps & TextareaHTMLAttributes<HTMLTextAreaElement>;

export const FormInput = forwardRef<HTMLInputElement, InputProps>(
  function FormInput({ label, error, required, hint, className, id, ...props }, ref) {
    const fieldId = id ?? `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const errorId = `${fieldId}-error`;
    return (
      <div>
        <label htmlFor={fieldId} className="label">
          {label}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
        {hint && <p className="text-xs text-gray-500 mb-1">{hint}</p>}
        <input ref={ref} id={fieldId} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} className={cn('input', error && 'border-red-400 focus:border-red-500 focus:ring-red-500', className)} {...props} />
        {error && <p id={errorId} className="mt-1 text-xs text-red-600">{error}</p>}
      </div>
    );
  },
);

export const FormSelect = forwardRef<HTMLSelectElement, SelectProps>(
  function FormSelect({ label, error, required, hint, children, className, id, ...props }, ref) {
    const fieldId = id ?? `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const errorId = `${fieldId}-error`;
    return (
      <div>
        <label htmlFor={fieldId} className="label">
          {label}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
        {hint && <p className="text-xs text-gray-500 mb-1">{hint}</p>}
        <select ref={ref} id={fieldId} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} className={cn('input bg-white', error && 'border-red-400 focus:border-red-500 focus:ring-red-500', className)} {...props}>
          {children}
        </select>
        {error && <p id={errorId} className="mt-1 text-xs text-red-600">{error}</p>}
      </div>
    );
  },
);

export const FormTextarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function FormTextarea({ label, error, required, hint, className, id, ...props }, ref) {
    const fieldId = id ?? `field-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const errorId = `${fieldId}-error`;
    return (
      <div>
        <label htmlFor={fieldId} className="label">
          {label}
          {required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
        {hint && <p className="text-xs text-gray-500 mb-1">{hint}</p>}
        <textarea
          ref={ref}
          id={fieldId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          rows={3}
          className={cn('input resize-none', error && 'border-red-400 focus:border-red-500 focus:ring-red-500', className)}
          {...props}
        />
        {error && <p id={errorId} className="mt-1 text-xs text-red-600">{error}</p>}
      </div>
    );
  },
);
