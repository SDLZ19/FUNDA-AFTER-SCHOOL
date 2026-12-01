import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Edit2, BookMarked, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { getAdminProgrammes, createProgramme, updateProgramme, getGrades, getSubjects } from '../../api/programmes';
import type { Programme, Grade, Subject } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import Spinner from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { FormInput, FormSelect, FormTextarea } from '../../components/ui/FormField';
import { formatCurrency, formatDate, programmeTypeLabel } from '../../utils/format';
import { getErrorMessage } from '../../api/client';

const schema = z.object({
  name: z.string().min(2, 'Programme name is required.'),
  description: z.string().optional(),
  type: z.enum(['SUBJECT_UPGRADING', 'BOARDING', 'AFTER_SCHOOL'], { message: 'Select a programme type.' }),
  fee: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid fee.'),
  registrationFee: z.string().optional(),
  intakeName: z.string().optional(),
  academicYear: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  paymentDeadline: z.string().optional(),
  maxLearners: z.string().optional(),
  duration: z.string().optional(),
  eligibilityRequirements: z.string().optional(),
  gradeIds: z.array(z.string()).optional(),
  subjectIds: z.array(z.string()).optional(),
});
type FormValues = z.infer<typeof schema>;

export default function AdminProgrammesPage() {
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editProgramme, setEditProgramme] = useState<Programme | null>(null);

  const { register, handleSubmit, control, reset, formState: { errors, isSubmitting } } =
    useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { gradeIds: [], subjectIds: [] } });

  function load() {
    setLoading(true);
    Promise.all([getAdminProgrammes(), getGrades(), getSubjects()])
      .then(([p, g, s]) => {
        if (p.data) setProgrammes(p.data as Programme[]);
        if (g.data) setGrades(g.data as Grade[]);
        if (s.data) setSubjects(s.data as Subject[]);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  function openCreate() {
    setEditProgramme(null);
    reset({ type: 'SUBJECT_UPGRADING', gradeIds: [], subjectIds: [] });
    setModalOpen(true);
  }

  function openEdit(prog: Programme) {
    setEditProgramme(prog);
    reset({
      name: prog.name,
      description: prog.description ?? '',
      type: prog.type,
      fee: prog.fee,
      registrationFee: prog.registrationFee ?? '',
      intakeName: prog.intakeName ?? '',
      academicYear: prog.academicYear ?? '',
      startDate: prog.startDate?.split('T')[0] ?? '',
      endDate: prog.endDate?.split('T')[0] ?? '',
      paymentDeadline: prog.paymentDeadline?.split('T')[0] ?? '',
      maxLearners: prog.maxLearners?.toString() ?? '',
      duration: prog.duration ?? '',
      eligibilityRequirements: prog.eligibilityRequirements ?? '',
      gradeIds: prog.grades?.map((g) => g.grade.id) ?? [],
      subjectIds: prog.subjects?.map((s) => s.subject.id) ?? [],
    });
    setModalOpen(true);
  }

  async function onSubmit(values: FormValues) {
    try {
      if (editProgramme) {
        await updateProgramme(editProgramme.id, { ...values, maxLearners: values.maxLearners ? parseInt(values.maxLearners) : undefined });
        toast.success('Programme updated.');
      } else {
        await createProgramme({ ...values, maxLearners: values.maxLearners ? parseInt(values.maxLearners) : undefined });
        toast.success('Programme created.');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function toggleStatus(prog: Programme) {
    try {
      await updateProgramme(prog.id, { status: prog.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' });
      toast.success(`Programme ${prog.status === 'ACTIVE' ? 'deactivated' : 'activated'}.`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  if (loading) return <PageSpinner />;

  return (
    <div>
      <PageHeader
        title="Programmes"
        description="Manage available programmes and their configurations."
        action={
          <button className="btn-primary" onClick={openCreate}>
            <Plus className="w-4 h-4 mr-1" /> Add Programme
          </button>
        }
      />

      {programmes.length === 0 ? (
        <EmptyState
          icon={BookMarked}
          title="No programmes created yet"
          description="Add a programme to allow learners to register."
          action={<button className="btn-primary" onClick={openCreate}><Plus className="w-4 h-4 mr-1" /> Add programme</button>}
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {programmes.map((prog) => {
            const isActive = prog.status === 'ACTIVE';
            return (
              <div key={prog.id} className={`card p-5 ${!isActive ? 'opacity-60' : ''}`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                      prog.type === 'SUBJECT_UPGRADING' ? 'bg-blue-100 text-[#0f2942]' : 'bg-green-100 text-green-700'
                    }`}>
                      {programmeTypeLabel(prog.type)}
                    </span>
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                      isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                    }`}>
                      {isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <button className="btn-secondary text-xs py-1" onClick={() => openEdit(prog)}>
                    <Edit2 className="w-3 h-3 mr-1" /> Edit
                  </button>
                </div>

                <h3 className="font-semibold text-gray-900 mb-1">{prog.name}</h3>
                {prog.description && <p className="text-sm text-gray-600 mb-3">{prog.description}</p>}

                <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                  <div><span className="text-gray-500">Monthly fee:</span> <strong className="text-gray-900">{formatCurrency(prog.fee)}</strong></div>
                  {prog.intakeName && <div><span className="text-gray-500">Intake:</span> <strong className="text-gray-900">{prog.intakeName}</strong></div>}
                  {prog.startDate && <div><span className="text-gray-500">Start:</span> <strong className="text-gray-900">{formatDate(prog.startDate)}</strong></div>}
                  {prog.maxLearners && <div><span className="text-gray-500">Max:</span> <strong className="text-gray-900">{prog.maxLearners}</strong></div>}
                </div>

                {prog.grades && prog.grades.length > 0 && (
                  <div className="mb-2">
                    <p className="text-xs text-gray-500 mb-1">Grades</p>
                    <div className="flex flex-wrap gap-1">
                      {prog.grades.map(({ grade }) => (
                        <span key={grade.id} className="text-xs bg-gray-100 text-gray-700 rounded px-2 py-0.5">{grade.name}</span>
                      ))}
                    </div>
                  </div>
                )}

                {prog.subjects && prog.subjects.length > 0 && (
                  <div className="mb-3">
                    <p className="text-xs text-gray-500 mb-1">Subjects</p>
                    <div className="flex flex-wrap gap-1">
                      {prog.subjects.slice(0, 4).map(({ subject }) => (
                        <span key={subject.id} className="text-xs bg-gray-100 text-gray-700 rounded px-2 py-0.5">{subject.name}</span>
                      ))}
                      {prog.subjects.length > 4 && <span className="text-xs text-gray-500">+{prog.subjects.length - 4} more</span>}
                    </div>
                  </div>
                )}

                <button
                  className={`text-xs font-medium ${isActive ? 'text-red-600 hover:underline' : 'text-green-600 hover:underline'}`}
                  onClick={() => toggleStatus(prog)}
                >
                  {isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editProgramme ? 'Edit Programme' : 'Add Programme'} size="lg">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <FormInput label="Programme name" required error={errors.name?.message} {...register('name')} />
            <FormSelect label="Type" required error={errors.type?.message} {...register('type')}>
              <option value="SUBJECT_UPGRADING">Upgrading Programme</option>
              <option value="BOARDING">Boarding Programme</option>
              <option value="AFTER_SCHOOL">After-School</option>
            </FormSelect>
          </div>

          <FormTextarea label="Description" error={errors.description?.message} {...register('description')} />

          <div className="grid sm:grid-cols-2 gap-4">
            <FormInput label="Monthly programme fee (ZAR)" required type="number" step="0.01" error={errors.fee?.message} {...register('fee')} />
            <FormInput label="Programme-specific registration fee override (optional, ZAR)" type="number" step="0.01" error={errors.registrationFee?.message} {...register('registrationFee')} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <FormInput label="Intake name" placeholder="e.g. 2027 Term 1" error={errors.intakeName?.message} {...register('intakeName')} />
            <FormInput label="Academic year" placeholder="e.g. 2026" error={errors.academicYear?.message} {...register('academicYear')} />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <FormInput label="Duration" placeholder="Set the confirmed programme duration" error={errors.duration?.message} {...register('duration')} />
            <FormInput label="Eligibility requirements" placeholder="Set any eligibility requirements" error={errors.eligibilityRequirements?.message} {...register('eligibilityRequirements')} />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <FormInput label="Start date" type="date" error={errors.startDate?.message} {...register('startDate')} />
            <FormInput label="End date" type="date" error={errors.endDate?.message} {...register('endDate')} />
            <FormInput label="Payment deadline" type="date" error={errors.paymentDeadline?.message} {...register('paymentDeadline')} />
          </div>

          <FormInput label="Max learners" type="number" min="1" placeholder="Leave blank for unlimited" error={errors.maxLearners?.message} {...register('maxLearners')} />

          {/* Grades */}
          <div>
            <label className="label">Grades</label>
            <Controller
              name="gradeIds"
              control={control}
              render={({ field }) => (
                <div className="grid grid-cols-3 gap-2">
                  {grades.map((grade) => {
                    const checked = field.value?.includes(grade.id);
                    return (
                      <label key={grade.id} className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer text-sm transition-colors
                        ${checked ? 'border-[#0f2942] bg-blue-50 text-[#0f2942]' : 'border-gray-200 hover:bg-gray-50'}`}>
                        <input type="checkbox" className="h-4 w-4 rounded text-[#0f2942]" checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked ? [...(field.value ?? []), grade.id] : (field.value ?? []).filter((id) => id !== grade.id);
                            field.onChange(next);
                          }} />
                        <CheckCircle className={`w-3 h-3 ${checked ? 'text-[#0f2942]' : 'text-transparent'}`} />
                        {grade.name}
                      </label>
                    );
                  })}
                </div>
              )}
            />
          </div>

          {/* Subjects */}
          <div>
            <label className="label">Subjects</label>
            <Controller
              name="subjectIds"
              control={control}
              render={({ field }) => (
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-2">
                  {subjects.map((subject) => {
                    const checked = field.value?.includes(subject.id);
                    return (
                      <label key={subject.id} className={`flex items-center gap-2 p-2 rounded text-xs cursor-pointer transition-colors
                        ${checked ? 'bg-blue-50 text-[#0f2942]' : 'hover:bg-gray-50'}`}>
                        <input type="checkbox" className="h-3.5 w-3.5 rounded text-[#0f2942]" checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked ? [...(field.value ?? []), subject.id] : (field.value ?? []).filter((id) => id !== subject.id);
                            field.onChange(next);
                          }} />
                        {subject.name}
                      </label>
                    );
                  })}
                </div>
              )}
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary">
              {isSubmitting ? <Spinner size="sm" className="text-white" /> : editProgramme ? 'Save changes' : 'Create programme'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
