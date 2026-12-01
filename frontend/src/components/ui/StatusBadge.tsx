import {
  registrationStatusClass, registrationStatusLabel,
  paymentStatusClass, paymentStatusLabel,
} from '../../utils/format';
import type { RegistrationStatus, PaymentStatus } from '../../types';

export function RegistrationBadge({ status }: { status: RegistrationStatus }) {
  return (
    <span className={registrationStatusClass(status)}>
      {registrationStatusLabel(status)}
    </span>
  );
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  return (
    <span className={paymentStatusClass(status)}>
      {paymentStatusLabel(status)}
    </span>
  );
}
