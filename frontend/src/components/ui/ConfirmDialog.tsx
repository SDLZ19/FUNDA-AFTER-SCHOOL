import Modal from './Modal';
import Spinner from './Spinner';

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  loading?: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  variant?: 'danger' | 'primary';
}

export default function ConfirmDialog({
  open, onClose, onConfirm, loading, title, description,
  confirmLabel = 'Confirm', variant = 'danger',
}: Props) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      {description && <p className="text-sm text-gray-600 mb-5">{description}</p>}
      <div className="flex justify-end gap-3">
        <button onClick={onClose} disabled={loading} className="btn-secondary">
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={loading}
          className={variant === 'danger' ? 'btn-danger' : 'btn-primary'}
        >
          {loading ? <Spinner size="sm" className="text-white" /> : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
