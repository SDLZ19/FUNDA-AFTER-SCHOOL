import { useEffect, useState, type FormEvent } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Edit2, ArrowLeft, ClipboardList, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { getLearner, updateLearner, saveNextOfKin } from '../../api/learners';
import { getGrades } from '../../api/programmes';
import { getMe } from '../../api/auth';
import type { Learner, Grade, User } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import Spinner from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import { FormInput, FormSelect } from '../../components/ui/FormField';
import { RegistrationBadge, PaymentBadge } from '../../components/ui/StatusBadge';
import { formatDate, formatCurrency } from '../../utils/format';
import { getErrorMessage } from '../../api/client';

const schema = z.object({
  fullName: z.string().min(2, 'Full name is required.'),
  gradeId: z.string().optional(),
  schoolName: z.string().optional(),
  relationship: z.enum(['parent', 'guardian', 'self', 'other'], { message: 'Select a relationship.' }),
  relationshipOther: z.string().optional(),
  dateOfBirth: z.string().optional().refine((value) => !value || (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(`${value}T00:00:00`).getTime() <= new Date(new Date().setHours(0, 0, 0, 0)).getTime()
  ), 'Date of birth cannot be in the future.'),
  contactNumber: z.string().optional().refine((value) => !value || /^[0-9+\s\-().]{7,20}$/.test(value), 'Enter a valid contact number.'),
  residentialAddress: z.string().optional(),
  parentName: z.string().optional(),
  parentPhone: z.string().optional().refine((value) => !value || /^[0-9+\s\-().]{7,20}$/.test(value), 'Enter a valid contact number.'),
  parentAlternativePhone: z.string().trim()
    .min(1, 'WhatsApp number is required.')
    .regex(/^[0-9+\s\-().]{7,20}$/, 'Enter a valid WhatsApp number.'),
  parentEmail: z.string().optional().refine((value) => !value || z.string().email().safeParse(value).success, 'Enter a valid email address.'),
  parentAddress: z.string().optional(),
  notes: z.string().optional(),
}).superRefine((values, context) => {
  if (values.relationship === 'other' && !values.relationshipOther?.trim()) {
    context.addIssue({ code: 'custom', path: ['relationshipOther'], message: 'Specify your relationship to the learner.' });
  }
});
type FormValues = z.infer<typeof schema>;

export default function LearnerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [learner, setLearner] = useState<Learner | null>(null);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [account, setAccount] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [savingNextOfKin, setSavingNextOfKin] = useState(false);
  const [nextOfKinFields, setNextOfKinFields] = useState({
    fullName: '',
    relationship: '',
    contactNumber: '',
    alternateNumber: '',
    email: '',
    residentialAddress: '',
  });

  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } =
    useForm<FormValues>({ resolver: zodResolver(schema) });
  const relationship = watch('relationship');

  useEffect(() => {
    if (!id) return;
    Promise.all([getLearner(id), getGrades(), getMe()])
      .then(([l, g, me]) => {
        if (me.data) setAccount(me.data);
        if (l.data) {
          setLearner(l.data as Learner);
          setNextOfKinFields({
            fullName: l.data.nextOfKin?.fullName ?? '',
            relationship: l.data.nextOfKin?.relationship ?? '',
            contactNumber: l.data.nextOfKin?.contactNumber ?? '',
            alternateNumber: l.data.nextOfKin?.alternateNumber ?? '',
            email: l.data.nextOfKin?.email ?? '',
            residentialAddress: l.data.nextOfKin?.residentialAddress ?? '',
          });
          const storedRelationship = String(l.data.relationship ?? '').toLowerCase();
          const normalizedRelationship = ['parent', 'guardian', 'self'].includes(storedRelationship)
            ? storedRelationship as FormValues['relationship']
            : 'other';
          reset({
            fullName: l.data.fullName,
            gradeId: l.data.gradeId ?? '',
            schoolName: l.data.schoolName ?? '',
            relationship: normalizedRelationship,
            relationshipOther: normalizedRelationship === 'other'
              ? l.data.relationshipOther ?? l.data.relationship ?? ''
              : l.data.relationshipOther ?? '',
            dateOfBirth: l.data.dateOfBirth ? l.data.dateOfBirth.split('T')[0] : '',
            contactNumber: l.data.contactNumber ?? '',
            residentialAddress: l.data.residentialAddress ?? '',
            parentName: l.data.parentName ?? '',
            parentPhone: l.data.parentPhone ?? '',
            parentAlternativePhone: l.data.parentAlternativePhone ?? '',
            parentEmail: l.data.parentEmail ?? '',
            parentAddress: l.data.parentAddress ?? '',
            notes: l.data.notes ?? '',
          });
        }
        if (g.data) setGrades(g.data as Grade[]);
      })
      .catch(() => setError('Could not load learner.'))
      .finally(() => setLoading(false));
  }, [id, reset]);

  useEffect(() => {
    if (learner && searchParams.get('edit') === '1') {
      setEditing(true);
      setSearchParams({}, { replace: true });
    }
  }, [learner, searchParams, setSearchParams]);

  async function onSubmit(values: FormValues) {
    if (!id) return;
    try {
      const res = await updateLearner(id, {
        ...values,
        fullName: values.relationship === 'self' ? account?.fullName ?? values.fullName : values.fullName,
        relationshipOther: values.relationship === 'other' ? values.relationshipOther?.trim() : undefined,
      });
      if (res.data) {
        setLearner((prev) => ({ ...prev!, ...res.data! }));
        toast.success('Learner updated.');
        setEditing(false);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function onSaveNextOfKin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!id) return;
    setSavingNextOfKin(true);
    try {
      const response = await saveNextOfKin(id, nextOfKinFields);
      if (response.data) {
        setLearner((current) => current ? { ...current, nextOfKin: response.data } : current);
        toast.success('Additional contact details saved.');
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingNextOfKin(false);
    }
  }

  if (loading) return <PageSpinner />;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!learner) return null;
  const registrations = (learner.registrations ?? []).filter((registration) => registration.status !== 'CANCELLED');

  return (
    <div>
      <Link to="/my-learners" className="inline-flex items-center gap-1 text-sm text-white hover:text-white mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to learners
      </Link>

      <div className="grid lg:grid-cols-5 gap-6">
        {/* Profile card */}
        <div className="lg:col-span-3 card p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-semibold text-gray-900">Learner Profile</h2>
            <button className="btn-secondary text-xs" onClick={() => setEditing(true)}>
              <Edit2 className="w-3.5 h-3.5 mr-1" /> Edit
            </button>
          </div>

          <div className="flex items-center gap-4 mb-6 rounded-lg bg-gray-50 p-4">
            <div className="w-14 h-14 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
              <span className="text-[#0f2942] font-bold text-xl">
                {learner.fullName.charAt(0).toUpperCase()}
              </span>
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-gray-900 text-lg break-words">{learner.fullName}</p>
              <p className="text-sm text-gray-500">{learner.grade?.name ?? 'No grade set'}</p>
            </div>
          </div>

          <dl className="space-y-3 text-sm">
            {learner.schoolName && (
              <div><dt className="text-gray-500">School</dt><dd className="font-medium text-gray-900">{learner.schoolName}</dd></div>
            )}
            {learner.relationship && (
              <div><dt className="text-gray-500">Relationship</dt><dd className="font-medium text-gray-900 capitalize">{learner.relationship === 'other' ? learner.relationshipOther || 'Other' : learner.relationship}</dd></div>
            )}
            {learner.dateOfBirth && (
              <div><dt className="text-gray-500">Date of birth</dt><dd className="font-medium text-gray-900">{formatDate(learner.dateOfBirth)}</dd></div>
            )}
            {learner.contactNumber && (
              <div><dt className="text-gray-500">Learner contact number</dt><dd className="font-medium text-gray-900">{learner.contactNumber}</dd></div>
            )}
            {learner.residentialAddress && (
              <div><dt className="text-gray-500">Residential address</dt><dd className="font-medium text-gray-900">{learner.residentialAddress}</dd></div>
            )}
            {learner.parentName && (
              <div><dt className="text-gray-500">Parent/Guardian</dt><dd className="font-medium text-gray-900">{learner.parentName}</dd></div>
            )}
            {learner.parentPhone && (
              <div><dt className="text-gray-500">Parent/Guardian contact number</dt><dd className="font-medium text-gray-900">{learner.parentPhone}</dd></div>
            )}
            {learner.parentAlternativePhone && (
              <div><dt className="text-gray-500">Parent/Guardian WhatsApp number</dt><dd className="font-medium text-gray-900">{learner.parentAlternativePhone}</dd></div>
            )}
            {learner.parentEmail && (
              <div><dt className="text-gray-500">Parent/Guardian email</dt><dd className="font-medium text-gray-900">{learner.parentEmail}</dd></div>
            )}
            {learner.parentAddress && (
              <div><dt className="text-gray-500">Parent/Guardian address</dt><dd className="font-medium text-gray-900">{learner.parentAddress}</dd></div>
            )}
            {learner.notes && (
              <div><dt className="text-gray-500">Notes</dt><dd className="text-gray-700">{learner.notes}</dd></div>
            )}
            <div><dt className="text-gray-500">Added</dt><dd className="font-medium text-gray-900">{formatDate(learner.createdAt)}</dd></div>
          </dl>

          <section className="card p-6 mt-6">
            <h2 className="font-semibold text-gray-900">Additional Contact Details</h2>
            <p className="text-sm text-gray-500 mt-1 mb-4">
              Optional additional contact for <strong>{learner.fullName}</strong>.
            </p>
            <form onSubmit={onSaveNextOfKin} className="grid sm:grid-cols-2 gap-4">
              {([
                ['fullName', 'Full name', true],
                ['relationship', 'Relationship to learner', true],
                ['contactNumber', 'Contact number', true],
                ['alternateNumber', 'WhatsApp number', false],
                ['email', 'Email address', false],
                ['residentialAddress', 'Residential address', false],
              ] as const).map(([field, label, required]) => (
                <label key={field} className={field === 'residentialAddress' ? 'sm:col-span-2' : ''}>
                  <span className="label">{label}{required && <span className="text-red-500"> *</span>}</span>
                  <input
                    className="input"
                    required={required}
                    type={field === 'email' ? 'email' : 'text'}
                    value={nextOfKinFields[field]}
                    onChange={(event) => setNextOfKinFields((current) => ({ ...current, [field]: event.target.value }))}
                  />
                </label>
              ))}
              <div className="sm:col-span-2 flex justify-end">
                <button type="submit" className="btn-primary" disabled={savingNextOfKin}>
                  {savingNextOfKin ? <Spinner size="sm" className="text-white" /> : <><Save className="w-4 h-4 mr-1" /> Save contact details</>}
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* Registrations */}
        <div id="registrations" className="lg:col-span-2 card">
          <div className="flex items-center justify-between p-5 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">Registrations</h2>
            {registrations.some((registration) => !['CANCELLED', 'DECLINED'].includes(registration.status)) ? (
              <Link to={`/my-registrations/${registrations.find((registration) => !['CANCELLED', 'DECLINED'].includes(registration.status))?.id}`} className="btn-primary text-xs">
                <ClipboardList className="w-3.5 h-3.5 mr-1" /> View registration
              </Link>
            ) : (
              <Link to={`/my-registrations/new?learnerId=${encodeURIComponent(learner.id)}`} className="btn-primary text-xs">
                <ClipboardList className="w-3.5 h-3.5 mr-1" /> Register Now
              </Link>
            )}
          </div>

          {registrations.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm text-gray-500 mb-3">No registrations for this learner yet.</p>
              <Link to={`/my-registrations/new?learnerId=${encodeURIComponent(learner.id)}`} className="btn-primary text-xs">Register for a programme</Link>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {registrations.map((reg) => {
                const payment = reg.status === 'CANCELLED'
                  ? reg.payments?.find((item) => item.status === 'PAYMENT_CONFIRMED')
                  : reg.payments?.[0];
                return (
                <li key={reg.id}>
                  <Link
                    to={`/my-registrations/${reg.id}`}
                    className="flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition-colors"
                  >
                    <div>
                      <p className="text-sm font-medium text-gray-900">{reg.programmeNameSnapshot ?? reg.programme?.name}</p>
                      <p className="text-xs font-mono text-gray-400 mt-0.5">{reg.referenceNumber}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{formatDate(reg.createdAt)}</p>
                      <p className="text-xs text-gray-500 mt-0.5">Monthly programme fee: {formatCurrency(reg.programmeFeeSnapshot ?? reg.programme?.fee)}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <RegistrationBadge status={reg.status} />
                      {payment && (
                        <>
                          <PaymentBadge status={payment.status} />
                          <span className="text-xs text-gray-500">{formatCurrency(payment.amountDue)}</span>
                        </>
                      )}
                    </div>
                  </Link>
                </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Edit modal */}
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit Learner" size="md">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 max-h-[calc(100vh-12rem)] overflow-y-auto pr-2">
          <FormInput label="Full name" required error={errors.fullName?.message} readOnly={relationship === 'self'} {...register('fullName')} />
          <FormSelect label="Grade" error={errors.gradeId?.message} {...register('gradeId')}>
            <option value="">Select grade…</option>
            {grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </FormSelect>
          <FormInput label="School name" {...register('schoolName')} />
          <FormSelect label="Relationship" required error={errors.relationship?.message} {...register('relationship')}>
            <option value="">Select…</option>
            <option value="parent">Parent</option>
            <option value="guardian">Guardian</option>
            <option value="self">Self</option>
            <option value="other">Other</option>
          </FormSelect>
          {relationship === 'other' && (
            <FormInput label="Specify relationship" required error={errors.relationshipOther?.message} {...register('relationshipOther')} />
          )}
          <FormInput label="Date of birth" type="date" {...register('dateOfBirth')} />
          <FormInput label="Learner contact number" type="tel" error={errors.contactNumber?.message} {...register('contactNumber')} />
          <FormInput label="Learner residential address" error={errors.residentialAddress?.message} {...register('residentialAddress')} />
          <div className="border-t border-gray-100 pt-4">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Parent/Guardian Details</h3>
            <p className="text-xs text-gray-500 mb-4">These details belong to this learner profile and are separate from your sign-in account.</p>
            <div className="space-y-4">
              <FormInput label="Parent/Guardian full name" {...register('parentName')} />
              <FormInput label="Contact number" type="tel" autoComplete="tel" error={errors.parentPhone?.message} {...register('parentPhone')} />
              <FormInput
                label={relationship === 'self' ? 'WhatsApp number' : 'Parent/Guardian WhatsApp number'}
                type="tel"
                required
                error={errors.parentAlternativePhone?.message}
                {...register('parentAlternativePhone')}
              />
              <FormInput label="Email address" type="email" autoComplete="email" error={errors.parentEmail?.message} {...register('parentEmail')} />
              <FormInput label="Parent/Guardian residential address (if different)" error={errors.parentAddress?.message} {...register('parentAddress')} />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>Cancel</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary">
              {isSubmitting ? <Spinner size="sm" className="text-white" /> : 'Save changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
