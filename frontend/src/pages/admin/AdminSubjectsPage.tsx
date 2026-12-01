import { FormEvent, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, BookOpen } from 'lucide-react';
import { createSubject, getSubjects, updateSubject } from '../../api/programmes';
import type { Subject } from '../../types';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import { getErrorMessage } from '../../api/client';

export default function AdminSubjectsPage() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const response = await getSubjects();
      setSubjects(response.data ?? []);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function addSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setSaving(true);
    try {
      await createSubject({
        name: String(values.get('name') ?? ''),
        code: String(values.get('code') ?? ''),
        description: String(values.get('description') ?? ''),
        fee: String(values.get('fee') ?? '') || undefined,
      });
      form.reset();
      toast.success('Subject created. Assign it to programmes from the Programmes page.');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function saveSubject(subject: Subject, form: HTMLFormElement) {
    const values = new FormData(form);
    setSaving(true);
    try {
      await updateSubject(subject.id, {
        name: String(values.get('name') ?? ''),
        code: String(values.get('code') ?? '') || null,
        description: String(values.get('description') ?? '') || null,
        fee: String(values.get('fee') ?? '') || null,
      });
      toast.success('Subject updated.');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(subject: Subject) {
    try {
      await updateSubject(subject.id, { isActive: !subject.isActive });
      toast.success(subject.isActive ? 'Subject deactivated.' : 'Subject activated.');
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  if (loading) return <PageSpinner />;

  return (
    <div>
      <PageHeader title="Subjects" description="Manage the subject catalogue, descriptions and optional subject fees." />
      {error && <Alert variant="error" className="mb-4">{error}</Alert>}
      <form onSubmit={addSubject} className="card p-5 mb-6 space-y-4">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2"><Plus className="w-4 h-4" /> Add subject</h2>
        <div className="grid md:grid-cols-2 gap-4">
          <label><span className="label">Subject name *</span><input name="name" className="input" minLength={2} maxLength={120} required /></label>
          <label><span className="label">Subject code</span><input name="code" className="input" maxLength={32} /></label>
          <label><span className="label">Subject fee (optional)</span><input name="fee" className="input" type="number" step="0.01" min="0" /></label>
          <label><span className="label">Description</span><input name="description" className="input" maxLength={1000} /></label>
        </div>
        <div className="flex justify-end"><button className="btn-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Add subject'}</button></div>
      </form>

      {subjects.length === 0 ? (
        <EmptyState icon={BookOpen} title="No subjects yet" description="Create a subject to add it to programme offerings." />
      ) : (
        <div className="grid lg:grid-cols-2 gap-4">
          {subjects.map((subject) => (
            <article key={subject.id} className={`card p-5 ${subject.isActive ? '' : 'opacity-70'}`}>
              <form onSubmit={(event) => { event.preventDefault(); void saveSubject(subject, event.currentTarget); }} className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <label><span className="label">Name</span><input name="name" className="input" defaultValue={subject.name} required minLength={2} maxLength={120} /></label>
                  <label><span className="label">Code</span><input name="code" className="input" defaultValue={subject.code ?? ''} maxLength={32} /></label>
                  <label><span className="label">Fee (optional)</span><input name="fee" className="input" type="number" step="0.01" min="0" defaultValue={subject.fee ?? ''} /></label>
                  <label><span className="label">Description</span><input name="description" className="input" defaultValue={subject.description ?? ''} maxLength={1000} /></label>
                </div>
                <div className="flex items-center justify-between">
                  <span className={subject.isActive ? 'text-xs text-green-700' : 'text-xs text-gray-500'}>{subject.isActive ? 'Active' : 'Inactive'}</span>
                  <div className="flex gap-2">
                    <button className="btn-secondary text-sm" disabled={saving} type="submit">Save</button>
                    <button className={subject.isActive ? 'btn-danger text-sm' : 'btn-secondary text-sm'} type="button" onClick={() => toggleActive(subject)}>
                      {subject.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
              </form>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
