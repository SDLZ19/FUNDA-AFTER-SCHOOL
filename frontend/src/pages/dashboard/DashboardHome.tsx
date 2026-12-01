import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Users, CreditCard, ArrowRight, AlertCircle, BookOpen } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { getLearners } from '../../api/learners';
import { getRegistrations } from '../../api/registrations';
import { getCourseware } from '../../api/courseware';
import { getAuthSession } from '../../api/auth';
import type { Learner, Registration } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import StatCard from '../../components/ui/StatCard';
import { RegistrationBadge, PaymentBadge } from '../../components/ui/StatusBadge';
import { formatDate, formatCurrency } from '../../utils/format';

function currentPayment(registration: Registration) {
  return registration.payments?.find((payment) => payment.type === 'REGISTRATION_FEE');
}

export default function DashboardHome() {
  const { user, onboarding, setSession } = useAuthStore();
  const [learners, setLearners] = useState<Learner[]>([]);
  const [regs, setRegs] = useState<Registration[]>([]);
  const [coursewareCount, setCoursewareCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      getLearners(),
      getRegistrations({ limit: 100 }),
      getCourseware(),
      getAuthSession(),
    ]).then(([l, r, c, session]) => {
      if (l.data) setLearners(l.data as Learner[]);
      if (r.data) setRegs(r.data.registrations);
      if (c.data) setCoursewareCount(c.data.length);
      if (session.data) setSession(session.data);
    }).catch((error: unknown) => {
      console.error('Could not load learner dashboard data:', error);
    }).finally(() => setLoading(false));
  }, []);

  if (loading) return <PageSpinner />;

  const registrationFeeDue = regs.filter((registration) => registration.status === 'REGISTRATION_FEE_PENDING');
  const awaitingVerification = regs.filter((registration) => registration.status === 'REGISTRATION_FEE_SUBMITTED');
  const confirmedRegistrations = regs.filter((registration) => registration.status === 'CONFIRMED');
  const rejectedRegistrations = regs.filter((registration) => registration.status === 'REJECTED');
  const paymentActivity = regs.filter((registration) => registration.status !== 'CANCELLED').flatMap((registration) =>
    (registration.payments ?? []).flatMap((payment) =>
      (payment.proofs ?? []).map((proof) => ({ registration, payment, proof }))))
    .sort((left, right) => new Date(right.proof.createdAt).getTime() - new Date(left.proof.createdAt).getTime())
    .slice(0, 5);
  const nextRegistration = regs.find((registration) => registration.status !== 'CONFIRMED' && registration.status !== 'CANCELLED');
  const nextStep = !onboarding?.hasProfile
    ? { title: 'Add a learner profile', description: 'Create a profile before starting a programme registration.', to: '/my-learners' }
    : !onboarding.hasRegistration
      ? { title: 'Register for a programme', description: 'Choose a programme for one of your learner profiles.', to: '/my-registrations/new' }
      : nextRegistration?.status === 'REGISTRATION_FEE_PENDING'
        ? { title: 'Pay registration fee', description: 'Upload proof and wait for an administrator to verify the fee.', to: `/my-registrations/${nextRegistration.id}` }
        : nextRegistration?.status === 'REGISTRATION_FEE_SUBMITTED'
          ? { title: 'Registration fee under review', description: 'Your fee is being reviewed. Check your registration status for updates.', to: `/my-registrations/${nextRegistration.id}` }
          : { title: 'Track your registration', description: 'Check your registration status for updates.', to: '/my-registrations' };

  return (
    <div>
      {/* Welcome */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">
          Welcome back, {user?.fullName?.split(' ')[0]}!
        </h1>
        <p className="text-sm text-blue-100 mt-0.5">
          Here's an overview of your registrations and learners.
        </p>
      </div>

      {/* Alert: action needed */}
      {confirmedRegistrations.length > 0 && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-6 text-sm text-green-800">
          Your registration has been confirmed. You will be added to the WhatsApp Group for further communication.
        </div>
      )}
      {rejectedRegistrations.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 text-sm text-red-800">
          {rejectedRegistrations.map((registration) => (
            <p key={registration.id}>
              Registration rejected. {registration.rejectionReason ? `Reason: ${registration.rejectionReason}. ` : ''}Contact the programme office for assistance.
            </p>
          ))}
        </div>
      )}
      {(registrationFeeDue.length > 0 || awaitingVerification.length > 0) && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 flex gap-3 mb-6">
          <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-yellow-800">
              {awaitingVerification.length > 0 && registrationFeeDue.length === 0
                ? 'Waiting for payment verification'
                : 'Action required'}
            </p>
            <p className="text-sm text-yellow-700">
              {registrationFeeDue.length > 0
                ? `${registrationFeeDue.length} registration${registrationFeeDue.length === 1 ? '' : 's'} ${registrationFeeDue.length === 1 ? 'requires' : 'require'} a registration fee payment.`
                : `${awaitingVerification.length} registration fee${awaitingVerification.length === 1 ? '' : 's'} ${awaitingVerification.length === 1 ? 'is' : 'are'} awaiting admin verification.`}
            </p>
          </div>
          <Link to="/my-registrations" className="text-sm font-medium text-yellow-700 hover:underline whitespace-nowrap">
            View →
          </Link>
        </div>
      )}

      <div className="card flex flex-col gap-3 p-5 mb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-gray-900">Next step</p>
          <p className="mt-1 text-base font-semibold text-[#0f2942]">{nextStep.title}</p>
          <p className="text-sm text-gray-600">{nextStep.description}</p>
        </div>
        <Link to={nextStep.to} className="btn-primary whitespace-nowrap">
          Continue
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        <StatCard label="Learners" value={learners.length} icon={Users} color="indigo" />
        <StatCard label="Registrations" value={regs.length} icon={ClipboardList} color="blue" />
        <StatCard label="Confirmed" value={confirmedRegistrations.length} icon={ClipboardList} color="green" />
        <StatCard
          label="Registration Fee Pending"
          value={registrationFeeDue.length}
          icon={CreditCard}
          color={registrationFeeDue.length > 0 ? 'yellow' : 'green'}
        />
        <StatCard label="Courseware Items" value={coursewareCount} icon={BookOpen} color="blue" />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Recent registrations */}
        <div className="card">
          <div className="flex items-center justify-between p-5 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">Recent Registrations</h2>
            <Link to="/my-registrations" className="text-xs text-[#0f2942] hover:underline flex items-center gap-1">
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {regs.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-gray-500 mb-3">No registrations yet.</p>
              <Link to="/my-registrations/new" className="btn-primary text-xs">
                Register
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {regs.slice(0, 5).map((reg) => {
                const payment = currentPayment(reg);
                return (
                  <li key={reg.id}>
                    <Link
                      to={`/my-registrations/${reg.id}`}
                      className="flex items-center justify-between px-5 py-3 hover:bg-gray-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">
                          {reg.learner?.fullName}
                        </p>
                        <p className="text-xs text-gray-500 truncate">{reg.programmeNameSnapshot ?? reg.programme?.name}</p>
                        <p className="text-xs text-gray-400 font-mono">{reg.referenceNumber}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1 ml-3 flex-shrink-0">
                        <RegistrationBadge status={reg.status} />
                        {payment && <PaymentBadge status={payment.status} />}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="flex items-center justify-between p-5 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">Payment Activity</h2>
            <Link to="/my-registrations" className="text-xs text-[#0f2942] hover:underline">View registrations</Link>
          </div>
          {paymentActivity.length === 0 ? (
            <p className="p-6 text-sm text-gray-500">No payment submissions yet.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {paymentActivity.map(({ registration, proof }) => (
                <li key={proof.id} className="px-5 py-3">
                  <Link to={`/my-registrations/${registration.id}`} className="block hover:underline">
                    <p className="text-sm font-medium text-gray-900">{registration.learner.fullName} · {registration.referenceNumber}</p>
                    <p className="text-xs text-gray-500">{formatCurrency(proof.amountClaimed)} · {formatDate(proof.createdAt, 'd MMM yyyy, HH:mm')} · {proof.status.replace(/_/g, ' ')}</p>
                    {proof.rejectionReason && <p className="text-xs text-red-600 mt-1">{proof.rejectionReason}</p>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between p-5 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">My Learning</h2>
            <Link to="/my-courseware" className="text-xs text-[#0f2942] hover:underline">Open courseware</Link>
          </div>
          {confirmedRegistrations.length === 0 ? (
            <p className="p-6 text-sm text-gray-500">Confirmed programmes will appear here after registration is approved.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {confirmedRegistrations.slice(0, 5).map((registration) => (
                <li key={registration.id} className="px-5 py-3">
                  <Link to={`/my-registrations/${registration.id}`} className="block">
                    <p className="text-sm font-medium text-gray-900">{registration.learner.fullName} · {registration.programmeNameSnapshot ?? registration.programme.name}</p>
                    <p className="text-xs text-gray-500">Registration confirmed</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Learners */}
        <div className="card">
          <div className="flex items-center justify-between p-5 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">My Learners</h2>
            <Link to="/my-learners" className="text-xs text-[#0f2942] hover:underline flex items-center gap-1">
              View all <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {learners.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-gray-500 mb-3">No learner profiles added yet.</p>
              <Link to="/my-learners" className="btn-primary text-xs">Add a learner</Link>
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {learners.map((l) => (
                <li key={l.id}>
                  <Link
                    to={`/my-learners/${l.id}`}
                    className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                      <span className="text-[#0f2942] font-semibold text-sm">
                        {l.fullName.charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{l.fullName}</p>
                      <p className="text-xs text-gray-500">
                        {l.grade?.name ?? 'No grade set'} · {l.schoolName ?? 'School not set'}
                      </p>
                    </div>
                    <span className="ml-auto text-xs text-gray-400">{formatDate(l.createdAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

      </div>
    </div>
  );
}
