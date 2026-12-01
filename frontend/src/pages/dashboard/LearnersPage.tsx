import { Fragment, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BookOpen, CheckCircle, ClipboardList, Edit2, Plus, UserRound, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { getLearners, createLearner } from '../../api/learners';
import { getGrades } from '../../api/programmes';
import { getMe } from '../../api/auth';
import type { Learner, Grade, RegistrationStatus, User } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import Spinner from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { FormInput, FormSelect } from '../../components/ui/FormField';
import { formatCurrency, formatDate, userRoleLabel } from '../../utils/format';
import { getErrorMessage } from '../../api/client';
import { useAuthStore } from '../../store/authStore';

const phonePattern = /^[0-9+\s\-().]{7,20}$/;

function learnerRegistrationStatusLabel(status: RegistrationStatus): string {
  if (['REGISTERED', 'PACKAGE_PAYMENT_PENDING', 'PACKAGE_PAYMENT_SUBMITTED', 'CONFIRMED', 'ACCEPTED'].includes(status)) {
    return 'Registered';
  }
  if (status === 'DECLINED') return 'Declined';
  if (status === 'CANCELLED') return 'Cancelled';
  return 'Pending';
}

function isValidNonFutureDate(value?: string): boolean {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return !Number.isNaN(date.getTime()) && date <= today;
}

const optionalPhone = z.string().optional().refine(
  (value) => !value?.trim() || phonePattern.test(value.trim()),
  'Enter a valid contact number.',
);

const schema = z.object({
  fullName: z.string().trim().min(2, 'Learner full name is required.'),
  gradeId: z.string().min(1, 'Grade is required.'),
  schoolName: z.string().optional(),
  gender: z.enum(['Male', 'Female'], { message: 'Select Male or Female.' }),
  relationship: z.enum(['parent', 'guardian', 'self', 'other'], {
    message: 'Select your relationship to the learner.',
  }),
  relationshipOther: z.string().optional(),
  dateOfBirth: z.string().optional().refine(isValidNonFutureDate, 'Date of birth cannot be in the future.'),
  contactNumber: optionalPhone,
  residentialAddress: z.string().optional(),
  parentName: z.string().optional(),
  parentPhone: optionalPhone,
  parentAlternativePhone: z.string().trim()
    .min(1, 'WhatsApp number is required.')
    .regex(phonePattern, 'Enter a valid WhatsApp number.'),
  parentEmail: z.string().optional().refine(
    (value) => !value?.trim() || z.string().email().safeParse(value.trim()).success,
    'Enter a valid email address.',
  ),
  parentAddress: z.string().optional(),
}).superRefine((values, context) => {
  if (values.relationship === 'other' && !values.relationshipOther?.trim()) {
    context.addIssue({
      code: 'custom',
      path: ['relationshipOther'],
      message: 'Specify your relationship to the learner.',
    });
  }
});

type FormValues = z.infer<typeof schema>;

const today = new Date();
const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

export default function LearnersPage() {
  const { user } = useAuthStore();
  const [learners, setLearners] = useState<Learner[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [account, setAccount] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: '',
      gradeId: '',
      gender: undefined,
      relationship: 'parent',
      relationshipOther: '',
      dateOfBirth: '',
      contactNumber: '',
      residentialAddress: '',
      parentName: '',
      parentPhone: '',
      parentAlternativePhone: '',
      parentEmail: '',
      parentAddress: '',
    },
  });

  const relationship = watch('relationship');
  const selfProfile = learners.find((learner) => learner.relationship?.toLowerCase() === 'self');

  async function load() {
    try {
      const [learnerResponse, gradeResponse, accountResponse] = await Promise.all([getLearners(), getGrades(), getMe()]);
      if (learnerResponse.data) setLearners(learnerResponse.data);
      if (gradeResponse.data) setGrades(gradeResponse.data);
      if (accountResponse.data) setAccount(accountResponse.data);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function openAddLearner(forceSelf = false) {
    setProfileLoading(true);
    try {
      const response = await getMe();
      if (!response.data) throw new Error('Could not load your account details.');
      const currentAccount = response.data;
      const relationshipDefault = forceSelf || currentAccount.accountType === 'LEARNER' ? 'self' : 'parent';
      setAccount(currentAccount);
      reset({
        fullName: relationshipDefault === 'self' ? currentAccount.fullName : '',
        gradeId: '',
        relationship: relationshipDefault,
        relationshipOther: '',
        dateOfBirth: '',
        contactNumber: '',
        residentialAddress: '',
        parentName: relationshipDefault === 'self' ? '' : currentAccount.fullName,
        parentPhone: relationshipDefault === 'self' ? '' : currentAccount.mobileNumber ?? '',
        parentAlternativePhone: currentAccount.mobileNumber ?? '',
        parentEmail: relationshipDefault === 'self' ? '' : currentAccount.email,
        parentAddress: relationshipDefault === 'self' ? '' : currentAccount.residentialAddress ?? '',
      });
      setModalOpen(true);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setProfileLoading(false);
    }
  }

  function closeModal() {
    if (isSubmitting || profileLoading) return;
    if (isDirty && !window.confirm('Discard the learner details you have entered?')) return;
    setModalOpen(false);
    reset();
  }

  async function onSubmit(values: FormValues) {
    if (!account) {
      toast.error('Reload your account details before adding a learner.');
      return;
    }
    try {
      const payload = {
        ...values,
        fullName: values.relationship === 'self' ? account.fullName : values.fullName.trim(),
        relationshipOther: values.relationship === 'other' ? values.relationshipOther?.trim() : undefined,
        schoolName: values.schoolName?.trim() || undefined,
        parentName: values.parentName?.trim() || undefined,
        parentPhone: values.parentPhone?.trim() || undefined,
        parentAlternativePhone: values.parentAlternativePhone.trim(),
        parentEmail: values.parentEmail?.trim() || undefined,
        parentAddress: values.parentAddress?.trim() || undefined,
        contactNumber: values.contactNumber?.trim() || undefined,
        residentialAddress: values.residentialAddress?.trim() || undefined,
      };
      const response = await createLearner(payload);
      if (!response.data) throw new Error('The learner profile was not saved.');

      setLearners((previous) => [response.data!, ...previous]);
      toast.success('Learner profile added.');
      setModalOpen(false);
      reset();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  if (loading) return <PageSpinner />;

  return (
    <div>
      <PageHeader
        title={user?.accountType === 'LEARNER' ? 'My Profile' : 'My Learners'}
        description={user?.accountType === 'LEARNER'
          ? 'Manage your learner profile and registration.'
          : 'Manage the learner profiles linked to your account.'}
        dark
        action={
          <div className="flex flex-wrap gap-2">
            {user?.accountType === 'LEARNER' && (selfProfile ? (
              <Link to={`/my-learners/${selfProfile.id}`} className="btn-secondary">
                <UserRound className="w-4 h-4 mr-1" /> View your profile
              </Link>
            ) : (
              <button type="button" className="btn-secondary" disabled={profileLoading} onClick={() => void openAddLearner(true)}>
                <UserRound className="w-4 h-4 mr-1" /> Complete your profile
              </button>
            ))}
            {user?.accountType !== 'LEARNER' && <button type="button" className="btn-primary" disabled={profileLoading} onClick={() => void openAddLearner()}>
              {profileLoading ? <Spinner size="sm" className="text-white" /> : <Plus className="w-4 h-4 mr-1" />}
              Add Learner
            </button>}
          </div>
        }
      />

      {learners.length === 0 ? (
        <EmptyState
          icon={Users}
          title={user?.accountType === 'LEARNER' ? 'Complete your profile' : 'No learners added yet'}
          description={user?.accountType === 'LEARNER'
            ? 'Add your learner details to start the registration process.'
            : 'Add a learner profile to start the registration process.'}
          dark
          action={
            <button type="button" className="btn-primary" disabled={profileLoading} onClick={() => void openAddLearner()}>
              <Plus className="w-4 h-4 mr-1" /> {user?.accountType === 'LEARNER' ? 'Complete profile' : 'Add learner'}
            </button>
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {learners.map((learner) => {
            const registrations = (learner.registrations ?? []).filter((registration) => registration.status !== 'CANCELLED');
            const displayContactNumber = learner.parentAlternativePhone || learner.contactNumber;
            const hasConfirmedPaidRegistration = registrations.some((registration) =>
              registration.status === 'CONFIRMED' &&
              registration.payments?.some((payment) => payment.status === 'PAYMENT_CONFIRMED'),
            );
            const currentProgrammes = [...new Set(
              registrations
                .filter((registration) => !['CANCELLED', 'DECLINED'].includes(registration.status))
                .map((registration) => registration.programmeNameSnapshot ?? registration.programme?.name)
                .filter((name): name is string => Boolean(name)),
            )];
            const registrationStatuses = [...new Set(registrations.map((registration) => learnerRegistrationStatusLabel(registration.status)))];
            return (
              <Fragment key={learner.id}>
              <article className="card p-5 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                    <span className="text-[#0f2942] font-bold">{learner.fullName.charAt(0).toUpperCase()}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900 truncate">{learner.fullName}</p>
                    <p className="text-xs text-gray-500">{learner.grade?.name ?? 'No grade'}</p>
                  </div>
                </div>
                <div className="text-sm text-gray-600 space-y-0.5">
                  {learner.schoolName && <p>School: {learner.schoolName}</p>}
                  {displayContactNumber && <p>WhatsApp: {displayContactNumber}</p>}
                  {learner.residentialAddress && <p>Address: {learner.residentialAddress}</p>}
                  {learner.relationship && (
                    <p>Relationship: {learner.relationship === 'other' ? learner.relationshipOther || 'Other' : learner.relationship}</p>
                  )}
                  <p>{registrations.length} registration{registrations.length === 1 ? '' : 's'}</p>
                  {registrationStatuses.length > 0 && <p>Registration status: {registrationStatuses.join(', ')}</p>}
                  {currentProgrammes.length > 0 && <p>Programmes: {currentProgrammes.join(', ')}</p>}
                </div>
                <div className="mt-auto pt-3 border-t border-gray-100 flex flex-wrap gap-2">
                  <Link to={`/my-learners/${learner.id}`} className="btn-secondary text-xs">View profile</Link>
                  <Link to={`/my-learners/${learner.id}?edit=1`} className="btn-secondary text-xs">
                    <Edit2 className="w-3.5 h-3.5 mr-1" /> Edit
                  </Link>
                  {registrations.some((registration) => !['CANCELLED', 'DECLINED'].includes(registration.status)) ? (
                    <Link to={`/my-learners/${learner.id}#registrations`} className="btn-primary text-xs">
                      <ClipboardList className="w-3.5 h-3.5 mr-1" /> View registration
                    </Link>
                  ) : (
                    <Link to={`/my-registrations/new?learnerId=${encodeURIComponent(learner.id)}`} className="btn-primary text-xs">
                      <Plus className="w-3.5 h-3.5 mr-1" /> Register Now
                    </Link>
                  )}
                </div>
                <p className="text-xs text-gray-400">Added {formatDate(learner.createdAt)}</p>
              </article>
              {hasConfirmedPaidRegistration && (
                <section className="card flex flex-col items-center justify-center gap-4 border border-emerald-200 bg-emerald-50 p-6 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
                    <CheckCircle className="h-10 w-10 text-emerald-600" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-semibold text-gray-900">Registration successful</h2>
                    <p className="mt-2 text-sm leading-relaxed text-gray-600">
                      You have successfully registered. You&apos;ll be added to the WhatsApp group for the next steps, further arrangements, and communication.
                    </p>
                  </div>
                </section>
              )}
              </Fragment>
            );
          })}
        </div>
      )}

      {user?.accountType === 'LEARNER' && account && (
        <section className="card mt-5 p-5">
          <h2 className="font-semibold text-gray-900 mb-3">Account information</h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="text-gray-500">Account holder</dt><dd className="font-medium text-gray-900">{account.fullName}</dd></div>
            <div><dt className="text-gray-500">Email</dt><dd className="font-medium text-gray-900">{account.email}</dd></div>
            <div><dt className="text-gray-500">Account type</dt><dd className="font-medium text-gray-900">{userRoleLabel(account.role, account.accountType)}</dd></div>
            <div><dt className="text-gray-500">Member since</dt><dd className="font-medium text-gray-900">{formatDate(account.createdAt)}</dd></div>
          </dl>
        </section>
      )}

      <Modal open={modalOpen} onClose={closeModal} title={relationship === 'self' ? 'Complete Your Profile' : 'Add Learner'} size="xl">
        <form
          onSubmit={handleSubmit(onSubmit, () => toast.error('Please correct the highlighted fields.'))}
          className="flex max-h-[calc(100dvh-10rem)] flex-col"
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-2 pb-5">
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-900 border-b border-gray-100 pb-2">Learner Information</h3>
              <FormInput
                label="Learner full name"
                required
                error={errors.fullName?.message}
                placeholder="Learner's full name"
                readOnly={relationship === 'self'}
                {...register('fullName')}
              />
              <FormSelect label="Grade" required error={errors.gradeId?.message} {...register('gradeId')}>
                <option value="">Select a grade…</option>
                {grades.map((grade) => <option key={grade.id} value={grade.id}>{grade.name}</option>)}
              </FormSelect>
              <FormInput label="School name" error={errors.schoolName?.message} placeholder="e.g. Greenfield High School" {...register('schoolName')} />
              <FormSelect label="Gender" error={errors.gender?.message} {...register('gender')}>
                <option value="">Select gender…</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </FormSelect>
              {account?.accountType === 'LEARNER' ? (
                <div>
                  <span className="label">Relationship to learner</span>
                  <p className="text-sm text-gray-700">Self (learner account)</p>
                  <input type="hidden" value="self" {...register('relationship')} />
                </div>
              ) : (
                <FormSelect label="Relationship to learner" required error={errors.relationship?.message} {...register('relationship')}>
                  <option value="">Select…</option>
                  <option value="parent">Parent</option>
                  <option value="guardian">Guardian</option>
                  <option value="other">Other</option>
                </FormSelect>
              )}
              {relationship === 'other' && (
                <FormInput
                  label="Specify your relationship"
                  required
                  error={errors.relationshipOther?.message}
                  placeholder="e.g. Aunt, uncle, or family friend"
                  {...register('relationshipOther')}
                />
              )}
              <FormInput
                label="Date of birth"
                type="date"
                max={todayString}
                error={errors.dateOfBirth?.message}
                {...register('dateOfBirth')}
              />
              <FormInput label="Learner contact number" type="tel" error={errors.contactNumber?.message} placeholder="+27 82 000 0000" {...register('contactNumber')} />
              {relationship === 'self' && (
                <FormInput
                  label="WhatsApp number"
                  type="tel"
                  required
                  error={errors.parentAlternativePhone?.message}
                  placeholder="+27 82 000 0000"
                  {...register('parentAlternativePhone')}
                />
              )}
              <FormInput label="Learner residential address" error={errors.residentialAddress?.message} {...register('residentialAddress')} />
            </section>

            <section className="space-y-4 border-t border-gray-100 pt-4">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Parent/Guardian Details</h3>
                <p className="text-xs text-gray-500 mt-1">
                  {relationship === 'self'
                    ? 'Add a parent or guardian WhatsApp number; other contact details are optional.'
                    : 'Your account details are pre-filled. Please confirm the WhatsApp number is correct and can receive messages.'}
                </p>
              </div>
              <FormInput label="Parent/Guardian full name" error={errors.parentName?.message} placeholder="Full name" {...register('parentName')} />
              <div className="grid sm:grid-cols-2 gap-4">
                <FormInput label="Contact number" type="tel" error={errors.parentPhone?.message} placeholder="+27 82 000 0000" {...register('parentPhone')} />
                <FormInput label="Email address" type="email" error={errors.parentEmail?.message} placeholder="parent@example.com" {...register('parentEmail')} />
              </div>
              <FormInput
                label="Parent/Guardian WhatsApp number"
                type="tel"
                required
                error={errors.parentAlternativePhone?.message}
                placeholder="+27 82 000 0000"
                {...register('parentAlternativePhone')}
              />
              <FormInput label="Parent/Guardian residential address (if different)" error={errors.parentAddress?.message} {...register('parentAddress')} />
            </section>
          </div>
          <div className="flex shrink-0 justify-end gap-3 border-t border-gray-100 bg-white pt-4">
            <button type="button" className="btn-secondary" onClick={closeModal} disabled={isSubmitting || profileLoading}>Cancel</button>
            <button
              type="submit"
              disabled={isSubmitting || profileLoading}
              className="btn-primary"
            >
              {isSubmitting ? <Spinner size="sm" className="text-white" /> : <><BookOpen className="w-4 h-4 mr-1" /> {relationship === 'self' ? 'Save profile' : 'Add Learner'}</>}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
