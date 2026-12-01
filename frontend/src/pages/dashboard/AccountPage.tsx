import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { User, Lock, Mail, Phone, Calendar, Shield } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';
import { updateProfile, changePassword } from '../../api/users';
import { getMe } from '../../api/auth';
import Spinner from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import { FormInput } from '../../components/ui/FormField';
import { formatDate, accountStatusLabel } from '../../utils/format';
import { getErrorMessage } from '../../api/client';
import type { User as UserType } from '../../types';

const profileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters.'),
  residentialAddress: z.string().max(500, 'Address is too long.').optional(),
  dateOfBirth: z.string().optional(),
  mobileNumber: z
    .string()
    .optional()
    .refine((v) => !v || /^[0-9+\s\-().]{7,20}$/.test(v), 'Enter a valid mobile number.'),
});
type ProfileFormValues = z.infer<typeof profileSchema>;

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmNewPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmNewPassword, {
    message: 'Passwords do not match.',
    path: ['confirmNewPassword'],
  });
type PasswordFormValues = z.infer<typeof passwordSchema>;

export default function AccountPage() {
  const { user: authUser, updateAuthUser, can } = useAuthStore();
  const [user, setUser] = useState<UserType | null>(null);
  const [loading, setLoading] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);

  const {
    register: registerProfile,
    handleSubmit: handleSubmitProfile,
    reset: resetProfile,
    formState: { errors: profileErrors, isSubmitting: isSubmittingProfile },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: authUser?.fullName, mobileNumber: '' },
  });

  const {
    register: registerPassword,
    handleSubmit: handleSubmitPassword,
    reset: resetPassword,
    formState: { errors: passwordErrors, isSubmitting: isSubmittingPassword },
  } = useForm<PasswordFormValues>({ resolver: zodResolver(passwordSchema) });

  useEffect(() => {
    let active = true;
    setLoading(true);
    getMe()
      .then((res) => {
        if (!active || !res.data) return;
        setUser(res.data);
        resetProfile({
          fullName: res.data.fullName,
          mobileNumber: res.data.mobileNumber ?? '',
          residentialAddress: res.data.residentialAddress ?? '',
          dateOfBirth: res.data.dateOfBirth?.split('T')[0] ?? '',
        });
      })
      .catch((error) => toast.error(getErrorMessage(error)))
      .finally(() => setLoading(false));
    return () => { active = false; };
  }, []);

  async function onProfileSubmit(values: ProfileFormValues) {
    try {
      const res = await updateProfile({
        ...values,
        dateOfBirth: values.dateOfBirth || undefined,
      });
      if (res.data) {
        setUser(res.data);
        resetProfile({
          fullName: res.data.fullName,
          mobileNumber: res.data.mobileNumber ?? '',
          residentialAddress: res.data.residentialAddress ?? '',
          dateOfBirth: res.data.dateOfBirth?.split('T')[0] ?? '',
        });
        if (authUser) updateAuthUser({ ...authUser, fullName: res.data.fullName });
        toast.success('Profile updated.');
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function onPasswordSubmit(values: PasswordFormValues) {
    try {
      await changePassword(values);
      toast.success('Password changed successfully.');
      setPasswordModalOpen(false);
      resetPassword();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="My Account" description="Manage your account details and security." dark />
      {loading && <div className="card p-5 mb-4"><Spinner size="sm" /> Loading account details…</div>}

      {/* Profile card */}
      <div className="card p-6 mb-6">
        <div className="flex items-center gap-4 mb-5">
          <div className="w-16 h-16 rounded-full bg-blue-100 flex items-center justify-center">
            <span className="text-[#0f2942] font-bold text-2xl">
              {authUser?.fullName?.charAt(0).toUpperCase()}
            </span>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{authUser?.fullName}</h2>
            <p className="text-sm text-gray-500">{authUser?.email}</p>
            {can('dashboard:read:all') && (
              <div className="flex items-center gap-1 mt-1">
                <Shield className="w-3.5 h-3.5 text-[#0f2942]" />
                <span className="text-xs font-semibold text-[#0f2942]">Administrator</span>
              </div>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmitProfile(onProfileSubmit)} className="space-y-4">
          <FormInput
            label="Full name"
            required
            placeholder="Your full name"
            error={profileErrors.fullName?.message}
            {...registerProfile('fullName')}
          />

          <FormInput
            label="Mobile number"
            type="tel"
            placeholder="+27 82 000 0000"
            error={profileErrors.mobileNumber?.message}
            {...registerProfile('mobileNumber')}
          />
          <FormInput
            label="Residential address"
            placeholder="Your residential address"
            error={profileErrors.residentialAddress?.message}
            {...registerProfile('residentialAddress')}
          />
          <FormInput
            label="Date of birth"
            type="date"
            error={profileErrors.dateOfBirth?.message}
            {...registerProfile('dateOfBirth')}
          />

          <div className="flex justify-end">
            <button type="submit" disabled={isSubmittingProfile} className="btn-primary">
              {isSubmittingProfile ? <Spinner size="sm" className="text-white" /> : 'Save changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Account info */}
      {user && (
        <div className="card p-6 mb-6">
          <h3 className="font-semibold text-gray-900 mb-4">Account Information</h3>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-gray-500">
                <Mail className="w-4 h-4" /> Email address
              </dt>
              <dd className="font-medium text-gray-900">{user.email}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-gray-500">
                <Phone className="w-4 h-4" /> Mobile
              </dt>
              <dd className="font-medium text-gray-900">{user.mobileNumber ?? 'Not set'}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-gray-500">
                <User className="w-4 h-4" /> Role
              </dt>
              <dd className="font-medium text-gray-900 capitalize">{user.role.toLowerCase()}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-gray-500">
                <Shield className="w-4 h-4" /> Account status
              </dt>
              <dd className="font-medium text-gray-900">{accountStatusLabel(user.accountStatus)}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-2 text-gray-500">
                <Calendar className="w-4 h-4" /> Member since
              </dt>
              <dd className="font-medium text-gray-900">{formatDate(user.createdAt)}</dd>
            </div>
          </dl>
        </div>
      )}

      {/* Security */}
      <div className="card p-6">
        <h3 className="font-semibold text-gray-900 mb-2">Security</h3>
        <p className="text-sm text-gray-500 mb-4">Keep your account secure with a strong password.</p>
        <button className="btn-secondary" onClick={() => setPasswordModalOpen(true)}>
          <Lock className="w-4 h-4 mr-1" /> Change password
        </button>
      </div>

      {/* Change password modal */}
      <Modal
        open={passwordModalOpen}
        onClose={() => { setPasswordModalOpen(false); resetPassword(); }}
        title="Change Password"
        size="md"
      >
        <form onSubmit={handleSubmitPassword(onPasswordSubmit)} className="space-y-4">
          <FormInput
            label="Current password"
            type="password"
            required
            placeholder="••••••••"
            error={passwordErrors.currentPassword?.message}
            {...registerPassword('currentPassword')}
          />

          <FormInput
            label="New password"
            type="password"
            required
            placeholder="Choose a strong password"
            error={passwordErrors.newPassword?.message}
            hint="At least 8 characters, one uppercase, one number"
            {...registerPassword('newPassword')}
          />

          <FormInput
            label="Confirm new password"
            type="password"
            required
            placeholder="Repeat your new password"
            error={passwordErrors.confirmNewPassword?.message}
            {...registerPassword('confirmNewPassword')}
          />

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => { setPasswordModalOpen(false); resetPassword(); }}
            >
              Cancel
            </button>
            <button type="submit" disabled={isSubmittingPassword} className="btn-primary">
              {isSubmittingPassword ? <Spinner size="sm" className="text-white" /> : 'Change password'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
