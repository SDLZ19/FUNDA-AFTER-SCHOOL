import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ClipboardList } from 'lucide-react';
import { getLearners, getLearnerSubjects } from '../../api/learners';
import type { Learner } from '../../types';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import { getErrorMessage } from '../../api/client';

type LearnerSubject = {
  subject: { id: string; name: string; description?: string | null };
  programme: { id: string; name: string };
  registrationId: string;
  referenceNumber: string;
  registrationStatus: string;
  learner: { id: string; fullName: string };
};

export default function SubjectsPage() {
  const [subjects, setSubjects] = useState<LearnerSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getLearners()
      .then(async (response) => {
        const learners = (response.data ?? []) as Learner[];
        const lists = await Promise.all(learners.map((learner) => getLearnerSubjects(learner.id)));
        setSubjects(lists.flatMap((list) => list.data ?? []));
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageSpinner />;

  return (
    <div>
      <PageHeader title="My Subjects" description="Subjects from confirmed registrations only." dark />
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      {subjects.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No confirmed subjects yet"
          description="Pay and verify your registration fee to choose subjects. After choosing a package and confirming its payment, subjects will appear here."
          dark
          action={<Link to="/my-registrations" className="btn-secondary"><ClipboardList className="w-4 h-4 mr-1" /> View registrations</Link>}
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {subjects.map((item, index) => (
            <article key={`${item.registrationId}:${item.subject.id}:${index}`} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-gray-900">{item.subject.name}</h2>
                  {item.subject.description && <p className="text-sm text-gray-500 mt-1">{item.subject.description}</p>}
                </div>
                <span className="badge-accepted">Confirmed</span>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-gray-500">Learner</dt><dd>{item.learner.fullName}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-gray-500">Programme</dt><dd className="text-right">{item.programme.name}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-gray-500">Registration</dt><dd className="font-mono text-xs">{item.referenceNumber}</dd></div>
              </dl>
              <Link to={`/my-registrations/${item.registrationId}`} className="inline-block mt-4 text-sm text-[#0f2942] hover:underline">
                View registration →
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
