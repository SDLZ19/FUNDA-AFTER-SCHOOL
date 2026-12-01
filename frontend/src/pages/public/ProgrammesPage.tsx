import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, BookOpen, Calendar, Users, ArrowRight, Tag } from 'lucide-react';
import { getProgrammes } from '../../api/programmes';
import type { Programme } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import { formatCurrency, formatDate, programmeTypeLabel } from '../../utils/format';

export default function ProgrammesPage() {
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getProgrammes()
      .then((res) => { if (res.data) setProgrammes(res.data as Programme[]); })
      .catch(() => setError('Could not load programmes. Please try again later.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageSpinner />;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      {/* Header */}
      <div className="text-center mb-12">
        <h1 className="text-4xl font-bold text-gray-900 mb-3" style={{ fontFamily: 'Poppins, sans-serif' }}>
          Our Programmes
        </h1>
        <p className="text-gray-500 max-w-2xl mx-auto text-lg">
          Choose the programme that fits your academic needs. All programmes are configured and
          verified by Funda administrators.
        </p>
      </div>

      {error && <Alert variant="error" className="mb-6">{error}</Alert>}

      {programmes.length === 0 && !error && (
        <div className="text-center py-16">
          <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
            <BookOpen className="w-8 h-8 text-gray-400" />
          </div>
          <h3 className="text-lg font-semibold text-gray-700 mb-2">No programmes available yet</h3>
          <p className="text-gray-500 mb-6">
            Check back soon or contact us for more information.
          </p>
          <Link to="/register" className="btn-primary">Register your interest</Link>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {programmes.map((prog) => {
          const isSubject = prog.type === 'SUBJECT_UPGRADING';
          const Icon = isSubject ? GraduationCap : BookOpen;
          const colorClass = isSubject
            ? 'bg-[#0f2942] text-white'
            : 'bg-green-600 text-white';
          const borderClass = isSubject
            ? 'border-indigo-100'
            : 'border-green-100';
          const bgClass = isSubject ? 'bg-indigo-50' : 'bg-green-50';

          return (
            <div key={prog.id} className={`rounded-2xl border ${borderClass} ${bgClass} p-8`}>
              {/* Type badge */}
              <div className="flex items-start justify-between mb-5">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${colorClass}`}>
                  <Icon className="w-6 h-6" />
                </div>
                <span className={`text-xs font-semibold px-3 py-1 rounded-full ${
                  isSubject ? 'bg-blue-100 text-[#0f2942]' : 'bg-green-100 text-green-700'
                }`}>
                  {programmeTypeLabel(prog.type)}
                </span>
              </div>

              <h2 className="text-xl font-bold text-gray-900 mb-2" style={{ fontFamily: 'Poppins, sans-serif' }}>
                {prog.name}
              </h2>

              {prog.description && (
                <p className="text-gray-600 text-sm mb-5">{prog.description}</p>
              )}

              {/* Details grid */}
              <div className="grid grid-cols-2 gap-3 mb-5">
                {prog.registrationFee && (
                  <div className="bg-white rounded-lg px-3 py-2 border-2 border-[#0f2942]">
                    <p className="text-xs text-gray-500 mb-0.5 flex items-center gap-1">
                      <Tag className="w-3 h-3" /> Registration fee (one-time)
                    </p>
                    <p className="text-sm font-bold text-[#0f2942]">{formatCurrency(prog.registrationFee)}</p>
                    <p className="text-xs text-gray-500 mt-0.5">Non-refundable</p>
                  </div>
                )}
                {prog.fee && (
                  <div className="bg-white rounded-lg px-3 py-2">
                    <p className="text-xs text-gray-500 mb-0.5 flex items-center gap-1">
                      <Tag className="w-3 h-3" /> Monthly programme fee
                    </p>
                    <p className="text-sm font-semibold text-gray-900">{formatCurrency(prog.fee)} / month</p>
                  </div>
                )}
                {prog.intakeName && (
                  <div className="bg-white rounded-lg px-3 py-2">
                    <p className="text-xs text-gray-500 mb-0.5 flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Intake
                    </p>
                    <p className="text-sm font-semibold text-gray-900">{prog.intakeName}</p>
                  </div>
                )}
                {prog.startDate && (
                  <div className="bg-white rounded-lg px-3 py-2">
                    <p className="text-xs text-gray-500 mb-0.5 flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Start Date
                    </p>
                    <p className="text-sm font-semibold text-gray-900">{formatDate(prog.startDate)}</p>
                  </div>
                )}
                {prog.maxLearners && (
                  <div className="bg-white rounded-lg px-3 py-2">
                    <p className="text-xs text-gray-500 mb-0.5 flex items-center gap-1">
                      <Users className="w-3 h-3" /> Max Learners
                    </p>
                    <p className="text-sm font-semibold text-gray-900">{prog.maxLearners}</p>
                  </div>
                )}
              </div>

              {/* Grades */}
              {prog.grades?.length > 0 && (
                <div className="mb-3">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Grades</p>
                  <div className="flex flex-wrap gap-1.5">
                    {prog.grades.map(({ grade }) => (
                      <span key={grade.id} className="text-xs bg-white border border-gray-200 rounded-full px-2.5 py-0.5 text-gray-700">
                        {grade.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Subjects */}
              {prog.subjects?.length > 0 && (
                <div className="mb-5">
                  <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Subjects</p>
                  <div className="flex flex-wrap gap-1.5">
                    {prog.subjects.map(({ subject }) => (
                      <span key={subject.id} className="text-xs bg-white border border-gray-200 rounded-full px-2.5 py-0.5 text-gray-700">
                        {subject.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <Link to="/register" className={`inline-flex items-center gap-2 font-semibold text-sm px-5 py-2.5 rounded-lg transition-colors ${
                isSubject
                  ? 'bg-[#0f2942] text-white hover:bg-indigo-700'
                  : 'bg-green-600 text-white hover:bg-green-700'
              }`}>
                Register for this programme <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          );
        })}
      </div>

      {/* Bottom CTA */}
      <div className="mt-14 text-center bg-gray-50 rounded-2xl p-10">
        <h3 className="text-2xl font-bold text-gray-900 mb-3" style={{ fontFamily: 'Poppins, sans-serif' }}>
          Not sure which programme is right?
        </h3>
        <p className="text-gray-500 mb-6 max-w-lg mx-auto">
          Register an account and browse available options. You can always contact us for guidance.
        </p>
        <Link to="/register" className="btn-primary text-base px-8 py-3">
          Create a free account
        </Link>
      </div>
    </div>
  );
}
