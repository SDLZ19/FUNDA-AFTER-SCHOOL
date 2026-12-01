import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Download, FilePlus2, FileText, Video } from 'lucide-react';
import toast from 'react-hot-toast';
import { getCourseware, downloadCourseware, removeCourseware, updateCourseware, uploadCourseware, type LearnerCourseware } from '../../api/courseware';
import { getProgrammes, getSubjects } from '../../api/programmes';
import { useAuthStore } from '../../store/authStore';
import type { Programme, Subject } from '../../types';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import { formatDate, formatFileSize } from '../../utils/format';
import { getErrorMessage } from '../../api/client';

export default function CoursewarePage() {
  const { user } = useAuthStore();
  const can = useAuthStore((state) => state.can);
  const isAdmin = can('courseware:manage');
  const [resources, setResources] = useState<LearnerCourseware[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [selectedProgrammeId, setSelectedProgrammeId] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const availableSubjects = useMemo(() => {
    const programme = programmes.find((item) => item.id === selectedProgrammeId);
    const allowedIds = new Set(programme?.subjects.map(({ subject }) => subject.id) ?? []);
    return subjects.filter((subject) => allowedIds.has(subject.id) && subject.isActive);
  }, [programmes, selectedProgrammeId, subjects]);

  async function load() {
    setLoading(true);
    try {
      const [coursewareResponse, programmesResponse, subjectsResponse] = await Promise.all([
        getCourseware(),
        isAdmin ? getProgrammes() : Promise.resolve(null),
        isAdmin ? getSubjects() : Promise.resolve(null),
      ]);
      setResources(coursewareResponse.data ?? []);
      if (programmesResponse?.data) setProgrammes(programmesResponse.data);
      if (subjectsResponse?.data) setSubjects(subjectsResponse.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [isAdmin]);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    if (!file) {
      toast.error('Choose a courseware file.');
      return;
    }
    setSaving(true);
    try {
      await uploadCourseware({
        title: String(data.get('title') ?? ''),
        description: String(data.get('description') ?? ''),
        programmeId: String(data.get('programmeId') ?? ''),
        subjectId: String(data.get('subjectId') ?? ''),
        file,
      });
      toast.success('Courseware uploaded.');
      form.reset();
      setFile(null);
      setSelectedProgrammeId('');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDownload(resource: LearnerCourseware) {
    try {
      const blob = await downloadCourseware(resource.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = resource.originalName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function handleToggle(resource: LearnerCourseware) {
    try {
      if (resource.isActive) {
        await removeCourseware(resource.id);
        toast.success('Courseware removed from learner access.');
      } else {
        await updateCourseware(resource.id, { isActive: true });
        toast.success('Courseware activated.');
      }
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function handleRename(resource: LearnerCourseware, form: HTMLFormElement) {
    const data = new FormData(form);
    try {
      await updateCourseware(resource.id, {
        title: String(data.get('title') ?? ''),
        description: String(data.get('description') ?? ''),
      });
      toast.success('Courseware details updated.');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  if (loading) return <PageSpinner />;

  return (
    <div>
      <PageHeader
        title={isAdmin ? 'Courseware Management' : 'My Courseware'}
        description={isAdmin ? 'Upload and manage learning materials assigned to a programme and subject.' : 'Learning materials for subjects in your confirmed registrations.'}
        dark={!isAdmin}
      />
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}

      {isAdmin && (
        <form onSubmit={handleUpload} className="card p-5 mb-6 space-y-4">
          <h2 className="font-semibold text-gray-900 flex items-center gap-2"><FilePlus2 className="w-4 h-4" /> Upload courseware</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <label><span className="label">Title *</span><input name="title" className="input" minLength={2} maxLength={200} required /></label>
            <label><span className="label">Programme *</span>
              <select name="programmeId" className="input" required value={selectedProgrammeId} onChange={(event) => setSelectedProgrammeId(event.target.value)}>
                <option value="">Select a programme</option>
                {programmes.filter((programme) => programme.status === 'ACTIVE').map((programme) => <option key={programme.id} value={programme.id}>{programme.name}</option>)}
              </select>
            </label>
            <label><span className="label">Subject *</span>
              <select name="subjectId" className="input" required disabled={!selectedProgrammeId}>
                <option value="">Select a subject</option>
                {availableSubjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </select>
            </label>
            <label><span className="label">File * (PDF, JPG, PNG or MP4; maximum 50 MB)</span><input type="file" className="input" accept=".pdf,.jpg,.jpeg,.png,.mp4" required onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>
            <label className="md:col-span-2"><span className="label">Description</span><textarea name="description" className="input" rows={2} maxLength={2000} /></label>
          </div>
          <div className="flex justify-end"><button className="btn-primary" type="submit" disabled={saving}>{saving ? 'Uploading…' : 'Upload courseware'}</button></div>
        </form>
      )}

      {resources.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={isAdmin ? 'No courseware uploaded' : 'No courseware available'}
          description={isAdmin ? 'Upload a resource and associate it with an active programme and subject.' : 'Courseware becomes available after payment for a registration is confirmed.'}
          dark={!isAdmin}
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {resources.map((resource) => (
            <article key={resource.id} className={`card p-5 ${!resource.isActive ? 'opacity-70' : ''}`}>
              <div className="flex items-start gap-3">
                {resource.type === 'VIDEO' ? <Video className="w-5 h-5 text-[#0f2942] mt-0.5" /> : <FileText className="w-5 h-5 text-[#0f2942] mt-0.5" />}
                <div className="min-w-0 flex-1">
                  {isAdmin ? (
                    <form onSubmit={(event) => { event.preventDefault(); void handleRename(resource, event.currentTarget); }} className="space-y-2">
                      <input name="title" className="input font-semibold" defaultValue={resource.title} required minLength={2} maxLength={200} />
                      <textarea name="description" className="input text-sm" defaultValue={resource.description ?? ''} rows={2} maxLength={2000} />
                      <button className="btn-secondary text-xs" type="submit">Save details</button>
                    </form>
                  ) : (
                    <>
                      <h2 className="font-semibold text-gray-900">{resource.title}</h2>
                      {resource.description && <p className="text-sm text-gray-600 mt-1">{resource.description}</p>}
                    </>
                  )}
                  <p className="text-xs text-gray-500 mt-3">{resource.programme.name} · {resource.subject.name}</p>
                  <p className="text-xs text-gray-400 mt-1">{resource.originalName} · {formatFileSize(resource.fileSizeBytes)} · {formatDate(resource.createdAt)}</p>
                  {!isAdmin && resource.eligibleRegistrations?.length ? (
                    <p className="text-xs text-gray-500 mt-1">For {resource.eligibleRegistrations.map((item) => item.learner.fullName).join(', ')}</p>
                  ) : null}
                </div>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                {resource.isActive && <button className="btn-primary text-sm" onClick={() => handleDownload(resource)}><Download className="w-4 h-4 mr-1" /> Download</button>}
                {isAdmin && <button className={resource.isActive ? 'btn-danger text-sm' : 'btn-secondary text-sm'} onClick={() => handleToggle(resource)}>{resource.isActive ? 'Remove' : 'Reactivate'}</button>}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
