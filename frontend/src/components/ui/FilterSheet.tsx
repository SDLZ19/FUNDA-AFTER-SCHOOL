import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Filter, X } from 'lucide-react';

interface Props {
  children: ReactNode;
  activeCount: number;
  onApply: () => void;
  onReset: () => void;
}

export default function FilterSheet({ children, activeCount, onApply, onReset }: Props) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const priorOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusableSelector = 'button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const first = sheetRef.current?.querySelector<HTMLElement>(focusableSelector);
    first?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !sheetRef.current) return;
      const focusable = Array.from(sheetRef.current.querySelectorAll<HTMLElement>(focusableSelector));
      const start = focusable[0];
      const end = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === start) {
        event.preventDefault();
        end?.focus();
      } else if (!event.shiftKey && document.activeElement === end) {
        event.preventDefault();
        start?.focus();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = priorOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      triggerRef.current?.focus();
    };
  }, [open]);

  function apply() {
    onApply();
    setOpen(false);
  }

  function reset() {
    onReset();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="btn-secondary inline-flex md:hidden"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Filter className="mr-2 h-4 w-4" />
        Filters{activeCount > 0 && <span className="ml-1 rounded-full bg-[#0f2942] px-2 text-white">{activeCount}</span>}
      </button>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/50 sm:p-4 sm:items-center sm:justify-center md:hidden"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <section
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="filter-sheet-title"
            className="w-full max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:max-w-lg sm:rounded-2xl"
          >
            <header className="mb-4 flex items-center justify-between border-b border-gray-100 pb-3">
              <h2 id="filter-sheet-title" className="font-semibold text-gray-900">Filters</h2>
              <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg" aria-label="Close filters" onClick={() => setOpen(false)}>
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="space-y-4">{children}</div>
            <footer className="mt-5 flex gap-3 border-t border-gray-100 pt-4">
              <button type="button" className="btn-secondary flex-1" onClick={reset}>Reset</button>
              <button type="button" className="btn-primary flex-1" onClick={apply}>Apply</button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
