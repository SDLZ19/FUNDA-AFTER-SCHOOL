import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import toast from 'react-hot-toast';
import { ArrowLeft, ArrowRight, CheckCircle, ChevronDown } from 'lucide-react';
import { getLearners } from '../../api/learners';
import { getProgrammes } from '../../api/programmes';
import { createRegistration } from '../../api/registrations';
import type { Learner, Programme } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import Spinner from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import Alert from '../../components/ui/Alert';
import { formatCurrency, formatDate, programmeTypeLabel, userRoleLabel } from '../../utils/format';
import { getErrorMessage } from '../../api/client';
import { useAuthStore } from '../../store/authStore';

const schema = z.object({
  learnerId: z.string().min(1, 'Select a learner.'),
  programmeId: z.string().min(1, 'Select a programme.'),
});

type FormValues = z.infer<typeof schema>;
const steps = ['Learner', 'Programme', 'Results', 'Review'];

export default function NewRegistrationPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuthStore();
  const [learners, setLearners] = useState<Learner[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [loading, setLoading] = useState(true);
  const [step, setStep] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [resultsDocument, setResultsDocument] = useState<File | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { learnerId: '', programmeId: '' },
  });

  const learnerId = watch('learnerId');
  const programmeId = watch('programmeId');
  const selectedLearner = learners.find((learner) => learner.id === learnerId);
  const selectedProgramme = programmes.find((programme) => programme.id === programmeId);
  const registrationFee = Number(selectedProgramme?.registrationFee ?? 0);

  useEffect(() => {
    Promise.all([getLearners(), getProgrammes()])
      .then(([learnersResponse, programmesResponse]) => {
        if (learnersResponse.data) {
          setLearners(learnersResponse.data);
          const requestedLearnerId = searchParams.get('learnerId');
          if (requestedLearnerId && learnersResponse.data.some((learner) => learner.id === requestedLearnerId)) {
            setValue('learnerId', requestedLearnerId);
            setStep(1);
          }
        }
        if (programmesResponse.data) {
          setProgrammes(programmesResponse.data.filter((programme) => programme.status === 'ACTIVE'));
        }
      })
      .catch((error) => toast.error(getErrorMessage(error)))
      .finally(() => setLoading(false));
  }, [searchParams, setValue]);

  async function continueStep() {
    if (step === 2 && !resultsDocument) {
      toast.error('A certified results document is required.');
      return;
    }
    const valid = step === 2 ? true : await trigger(step === 0 ? 'learnerId' : 'programmeId');
    if (valid) setStep((current) => Math.min(current + 1, steps.length - 1));
  }

  async function handleResultsFile(file: File | undefined) {
      if (!file) return;
      const acceptedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
      if (!acceptedTypes.includes(file.type)) {
        toast.error('Only PDF, JPG, and PNG files are accepted.');
        return;
      }
      const maxBytes = 10 * 1024 * 1024;
      if (file.size <= maxBytes) {
        setResultsDocument(file);
        return;
      }
      if (file.type.startsWith('image/') && 'createImageBitmap' in window) {
        try {
          const bitmap = await createImageBitmap(file);
          const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const context = canvas.getContext('2d');
          if (!context) throw new Error('Image resizing is unavailable.');
          context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Resize failed.')), file.type, 0.85);
          });
          const resized = new File([blob], file.name, { type: file.type });
          if (resized.size > maxBytes) {
            toast.error(`The resized image is still larger than 10 MB. Choose a smaller image.`);
            return;
          }
          setResultsDocument(resized);
          toast.success('Image resized to at most 2400 px on its long edge.');
          bitmap.close();
        } catch {
          toast.error('The image is too large. Maximum size is 10 MB.');
        }
      } else {
        toast.error('The file is too large. Maximum size is 10 MB.');
      }
  }

  async function onSubmit(values: FormValues) {
    if (!confirmed) {
      toast.error('Confirm the registration details before submitting.');
      return;
    }

    try {
      if (!resultsDocument) {
        toast.error('A certified results document is required.');
        return;
      }
      const response = await createRegistration({ ...values, resultsDocument });
      if (!response.data) throw new Error('The registration could not be saved.');
      toast.success('Registration submitted.');
      navigate(`/my-registrations/${response.data.id}`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  if (loading) return <PageSpinner />;

  return (
    <div className="max-w-3xl">
      <Link to="/my-registrations" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[#0f2942] mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to registrations
      </Link>
      <PageHeader title="Register for a Programme" description="Choose a learner and programme, then review the details before submitting." dark />

      <div className="mb-5 rounded-lg bg-white p-3 text-[#0f2942] sm:hidden" aria-live="polite">
        <p className="text-sm font-semibold">Step {step + 1} of {steps.length} · {steps[step]}</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-blue-100">
          <div className={`h-full rounded-full bg-[#0f2942] transition-[width] ${
            step === 0 ? 'w-1/4' : step === 1 ? 'w-1/2' : step === 2 ? 'w-3/4' : 'w-full'
          }`} />
        </div>
      </div>

      <ol className="hidden sm:grid grid-cols-4 gap-2 mb-6" aria-label="Registration progress">
        {steps.map((label, index) => (
          <li key={label} className={`rounded-lg px-2 py-3 text-center text-xs sm:text-sm font-medium ${
            index === step ? 'bg-white text-[#0f2942]' : index < step ? 'bg-green-100 text-green-800' : 'bg-white/10 text-blue-100'
          }`}>
            <span className="block text-xs opacity-70">Step {index + 1}</span>{label}
          </li>
        ))}
      </ol>

      {learners.length === 0 && (
        <Alert variant="warning" className="mb-4">
          {user?.accountType === 'LEARNER'
            ? 'Your account is set up, but your learner profile is not complete. Add your grade before registering.'
            : 'Your account is set up, but no learner profile is linked yet. Add a learner and grade before registering.'}{' '}
          <Link className="font-semibold underline" to={user?.accountType === 'LEARNER' ? '/my-profile' : '/my-learners'}>
            {user?.accountType === 'LEARNER' ? 'Complete your profile' : 'Add a learner'}
          </Link>.
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="card p-5 sm:p-7 space-y-6">
        {step === 0 && (
          <section>
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Account and learner</h2>
            <p className="text-sm text-gray-500 mb-4">Account details come from your authenticated account and cannot be changed here.</p>
            <dl className="grid gap-3 rounded-lg bg-gray-50 p-4 text-sm sm:grid-cols-2">
              <div><dt className="text-gray-500">Account holder</dt><dd className="font-medium text-gray-900">{user?.fullName ?? '—'}</dd></div>
              <div><dt className="text-gray-500">Email</dt><dd className="font-medium text-gray-900">{user?.email ?? '—'}</dd></div>
              <div><dt className="text-gray-500">Account type</dt><dd className="font-medium text-gray-900">{user ? userRoleLabel(user.role, user.accountType) : '—'}</dd></div>
              <div><dt className="text-gray-500">Registration date</dt><dd className="font-medium text-gray-900">{formatDate(new Date().toISOString())}</dd></div>
            </dl>

            <label htmlFor="learnerId" className="label mt-5 block">Learner <span className="text-red-500">*</span></label>
            <select id="learnerId" className="input" {...register('learnerId')}>
              <option value="">Select a learner</option>
              {learners.map((learner) => (
                <option key={learner.id} value={learner.id}>
                  {learner.fullName}{learner.grade?.name ? ` · ${learner.grade.name}` : ''}
                </option>
              ))}
            </select>
            {errors.learnerId && <p className="mt-1 text-xs text-red-600">{errors.learnerId.message}</p>}
            {selectedLearner && (
              <div className="mt-4 rounded-lg border border-gray-200 p-4 text-sm">
                <p className="font-semibold text-gray-900">{selectedLearner.fullName}</p>
                <p className="text-gray-600">{selectedLearner.grade?.name ?? 'Grade not set'} · {selectedLearner.schoolName ?? 'School not set'}</p>
              </div>
            )}
            <Link to={user?.accountType === 'LEARNER' ? '/my-profile' : '/my-learners'} className="inline-block mt-4 text-sm font-medium text-[#0f2942] hover:underline">
              Add or update learner details
            </Link>
          </section>
        )}

        {step === 1 && (
          <section>
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Choose a programme</h2>
            <p className="text-sm text-gray-500 mb-4">
              Select one programme. The non-refundable registration fee is paid first; the monthly programme/package fee is paid separately after registration is verified.
            </p>
            {selectedLearner && (
              <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm">
                <p className="text-xs text-gray-500">Registering learner</p>
                <p className="font-semibold text-gray-900">{selectedLearner.fullName}</p>
                <p className="text-gray-600">{selectedLearner.grade?.name ?? 'Grade not set'} · {selectedLearner.schoolName ?? 'School not set'}</p>
              </div>
            )}
            {programmes.length === 0 ? (
              <Alert variant="info">There are no programmes available for registration right now.</Alert>
            ) : (
              <div className="space-y-3">
                {programmes.map((programme) => (
                  <article key={programme.id} className={`rounded-xl border p-4 ${
                    programmeId === programme.id ? 'border-[#0f2942] bg-blue-50' : 'border-gray-200'
                  }`}>
                    <label className="flex min-h-11 items-start gap-3 cursor-pointer">
                      <input type="radio" value={programme.id} className="mt-1 h-5 w-5 shrink-0" {...register('programmeId')} />
                      <span className="flex-1">
                        <span className="block font-semibold text-gray-900">{programme.name}</span>
                        <span className="block text-xs text-gray-500 mt-0.5">{programmeTypeLabel(programme.type)}</span>
                        <span className="block text-sm font-semibold text-[#0f2942] mt-2">
                          Monthly programme fee: {formatCurrency(programme.fee)}
                        </span>
                      </span>
                    </label>
                    <details className="group mt-3 border-t border-gray-200 pt-3">
                      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium text-[#0f2942] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                        <span>About this programme</span>
                        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
                      </summary>
                      <div className="space-y-2 pt-3 text-sm text-gray-600">
                        <p>{programme.description?.trim() || 'Programme information has not yet been provided. Please contact Funda for details.'}</p>
                        {programme.duration && <p><strong>Duration:</strong> {programme.duration}</p>}
                        {programme.eligibilityRequirements && <p><strong>Requirements:</strong> {programme.eligibilityRequirements}</p>}
                        {programme.intakeName && <p><strong>Intake:</strong> {programme.intakeName}</p>}
                      </div>
                    </details>
                  </article>
                ))}
              </div>
            )}
            {errors.programmeId && <p className="mt-1 text-xs text-red-600">{errors.programmeId.message}</p>}
          </section>
        )}

        {step === 2 && (
          <section>
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Certified school results</h2>
            <p className="text-sm text-gray-500 mb-4">Upload the learner's latest certified school report/results. PDF, JPG, or PNG only (maximum 10 MB).</p>
            {resultsDocument ? (
              <div className="flex items-center justify-between rounded-lg border border-gray-200 p-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900">{resultsDocument.name}</p>
                  <p className="text-xs text-gray-500">{(resultsDocument.size / 1024 / 1024).toFixed(2)} MB</p>
                </div>
                <div className="flex gap-2">
                  <label className="btn-secondary cursor-pointer text-sm">
                    Replace
                    <input type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(event) => void handleResultsFile(event.target.files?.[0])} />
                  </label>
                  <button type="button" className="btn-secondary text-sm" onClick={() => setResultsDocument(null)}>Remove</button>
                </div>
              </div>
            ) : (
              <label className="flex min-h-32 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-gray-300 p-6 text-center">
                <span className="text-sm font-medium text-[#0f2942]">Choose certified results document</span>
                <input type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(event) => void handleResultsFile(event.target.files?.[0])} />
              </label>
            )}
          </section>
        )}

        {step === 3 && (
          <section>
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Review Registration</h2>
            <p className="text-sm text-gray-500 mb-4">Confirm these details before submitting. Payment and registration statuses are tracked separately.</p>

            <div className="space-y-5">
              <section>
                <h3 className="font-semibold text-gray-900 mb-2">Account and registration information</h3>
                <dl className="grid gap-2 rounded-lg bg-gray-50 p-4 text-sm sm:grid-cols-2">
                  <div><dt className="text-gray-500">Account holder</dt><dd className="font-medium">{user?.fullName ?? '—'}</dd></div>
                  <div><dt className="text-gray-500">Email</dt><dd className="font-medium">{user?.email ?? '—'}</dd></div>
                  <div><dt className="text-gray-500">Account holder role</dt><dd className="font-medium">{user ? userRoleLabel(user.role, user.accountType) : '—'}</dd></div>
                  <div><dt className="text-gray-500">Registration date</dt><dd className="font-medium">{formatDate(new Date().toISOString())}</dd></div>
                </dl>
              </section>

              <section>
                <h3 className="font-semibold text-gray-900 mb-2">Learner information</h3>
                <dl className="grid gap-2 rounded-lg border border-gray-200 p-4 text-sm sm:grid-cols-2">
                  <div><dt className="text-gray-500">Full name</dt><dd className="font-medium">{selectedLearner?.fullName ?? '—'}</dd></div>
                  <div><dt className="text-gray-500">Date of birth</dt><dd className="font-medium">{formatDate(selectedLearner?.dateOfBirth)}</dd></div>
                  <div><dt className="text-gray-500">School</dt><dd className="font-medium">{selectedLearner?.schoolName || '—'}</dd></div>
                  <div><dt className="text-gray-500">Grade</dt><dd className="font-medium">{selectedLearner?.grade?.name || '—'}</dd></div>
                  {selectedLearner?.contactNumber && <div><dt className="text-gray-500">Contact number</dt><dd className="font-medium">{selectedLearner.contactNumber}</dd></div>}
                  {selectedLearner?.residentialAddress && <div><dt className="text-gray-500">Residential address</dt><dd className="font-medium">{selectedLearner.residentialAddress}</dd></div>}
                </dl>
              </section>

              <section>
                <h3 className="font-semibold text-gray-900 mb-2">Parent/guardian information</h3>
                <dl className="grid gap-2 rounded-lg border border-gray-200 p-4 text-sm sm:grid-cols-2">
                  <div><dt className="text-gray-500">Full name</dt><dd className="font-medium">{selectedLearner?.parentName || (selectedLearner?.relationship === 'self' ? user?.fullName : null) || '—'}</dd></div>
                  <div><dt className="text-gray-500">Relationship</dt><dd className="font-medium capitalize">{selectedLearner?.relationship === 'self' ? 'Parent/Guardian' : selectedLearner?.relationship === 'other' ? selectedLearner.relationshipOther || 'Other' : selectedLearner?.relationship || '—'}</dd></div>
                  <div><dt className="text-gray-500">Email</dt><dd className="font-medium">{selectedLearner?.parentEmail || (selectedLearner?.relationship === 'self' ? user?.email : null) || '—'}</dd></div>
                  <div><dt className="text-gray-500">Primary contact</dt><dd className="font-medium">{selectedLearner?.parentPhone || (selectedLearner?.relationship === 'self' ? selectedLearner.contactNumber : null) || '—'}</dd></div>
                  <div><dt className="text-gray-500">WhatsApp number</dt><dd className="font-medium">{selectedLearner?.parentAlternativePhone || '—'}</dd></div>
                  {selectedLearner?.parentAddress && <div><dt className="text-gray-500">Residential address</dt><dd className="font-medium">{selectedLearner.parentAddress}</dd></div>}
                </dl>
              </section>

              <section>
                <h3 className="font-semibold text-gray-900 mb-2">Selected programme</h3>
                <dl className="divide-y divide-gray-100 rounded-lg border border-gray-200 px-4">
                  <div className="py-3 flex justify-between gap-4 text-sm"><dt className="text-gray-500">Programme</dt><dd className="font-medium text-right">{selectedProgramme?.name ?? '—'}</dd></div>
                  <div className="py-3 text-sm text-gray-600">{selectedProgramme?.description?.trim() || 'Programme information has not yet been provided. Please contact Funda for details.'}</div>
                  <div className="py-3 flex justify-between gap-4 text-sm font-semibold">
                    <dt>Monthly programme fee</dt>
                    <dd>{selectedProgramme ? `${formatCurrency(selectedProgramme.fee)} / ${selectedProgramme.billingFrequency.toLowerCase()}` : '—'}</dd>
                  </div>
                  {registrationFee > 0 && (
                    <div className="py-3 flex justify-between gap-4 text-sm bg-blue-50">
                      <dt className="text-gray-700 font-medium">Non-refundable registration fee (one-time)</dt>
                      <dd className="font-semibold text-[#0f2942]">{formatCurrency(registrationFee)}</dd>
                    </div>
                  )}
                  {registrationFee > 0 && (
                    <p className="pb-3 text-xs text-gray-500">
                      This fee is separate from the monthly programme/package fee, which is paid after registration is verified and a package is selected.
                    </p>
                  )}
                  {selectedProgramme?.boardingRequired && (
                    <div className="py-3 flex justify-between gap-4 text-sm">
                      <dt className="text-gray-500">Accommodation</dt>
                      <dd className="font-medium">{selectedLearner?.gender === 'Female' ? "Girls' Boarding (compulsory)" : "Boys' Boarding (compulsory)"}</dd>
                    </div>
                  )}
                  {resultsDocument && (
                    <div className="py-3 flex justify-between gap-4 text-sm">
                      <dt className="text-gray-500">Certified results</dt>
                      <dd className="font-medium text-right">{resultsDocument.name} · {(resultsDocument.size / 1024 / 1024).toFixed(2)} MB</dd>
                    </div>
                  )}
                  <div className="py-3 flex justify-between gap-4 text-sm"><dt className="text-gray-500">Registration date</dt><dd className="font-medium">{formatDate(new Date().toISOString())}</dd></div>
                </dl>
              </section>
            </div>

            <label className="mt-5 flex items-start gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5" />
              I confirm these learner, parent/guardian and programme details are correct.
            </label>
          </section>
        )}

        <div className="sticky bottom-0 -mx-5 flex justify-between gap-3 border-t border-gray-100 bg-white px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:static sm:-mx-0 sm:px-0">
          <button type="button" className="btn-secondary" onClick={() => step === 0 ? navigate('/my-registrations') : setStep((current) => current - 1)}>
            {step === 0 ? 'Cancel' : step === 3 ? 'Back to Edit Registration' : 'Back'}
          </button>
          {step < steps.length - 1 ? (
            <button type="button" disabled={learners.length === 0 || (step === 1 && programmes.length === 0) || (step === 1 && selectedProgramme?.boardingRequired && !['Male', 'Female'].includes(selectedLearner?.gender ?? ''))} onClick={continueStep} className="btn-primary">
              Continue <ArrowRight className="ml-1 w-4 h-4" />
            </button>
          ) : (
            <button type="submit" disabled={isSubmitting || !confirmed} className="btn-primary">
              {isSubmitting ? <Spinner size="sm" className="text-white" /> : <><CheckCircle className="mr-1 w-4 h-4" /> Confirm and Submit Registration</>}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
