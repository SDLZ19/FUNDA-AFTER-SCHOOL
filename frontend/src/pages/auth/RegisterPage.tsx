import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { getAuthSession, register as registerUser } from '../../api/auth';
import { useAuthStore } from '../../store/authStore';
import { getErrorMessage } from '../../api/client';
import type { LoginResponse } from '../../types';
import GoogleSignInButton from '../../components/auth/GoogleSignInButton';
import Spinner from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import BrandLogo from '../../components/brand/BrandLogo';

const schema = z
  .object({
    fullName: z.string().min(2, 'Full name must be at least 2 characters.'),
    email: z.string().email('Enter a valid email address.'),
    accountType: z.enum(['PARENT_GUARDIAN', 'LEARNER']),
    mobileNumber: z
      .string()
      .optional()
      .refine((v) => !v || /^[0-9+\s\-().]{7,20}$/.test(v), 'Enter a valid mobile number.'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Include at least one uppercase letter.')
      .regex(/[0-9]/, 'Include at least one number.'),
    confirmPassword: z.string(),
    consentGiven: z.boolean().refine((v) => v, 'You must accept the privacy notice and terms.'),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

type FormValues = z.infer<typeof schema>;

export default function RegisterPage() {
  const navigate = useNavigate();
  const { setAuth, setSession, clearAuth } = useAuthStore();
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { consentGiven: false, accountType: 'PARENT_GUARDIAN' },
  });

  const password = watch('password', '');
  const accountType = watch('accountType');
  const passwordChecks = [
    { label: 'At least 8 characters', ok: password.length >= 8 },
    { label: 'One uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'One number', ok: /[0-9]/.test(password) },
  ];

  const handleGoogleAuthenticated = useCallback(async (response: LoginResponse) => {
    try {
      setAuth(response.user, response.token);
      const session = await getAuthSession();
      if (!session.data) throw new Error('Could not load your account permissions.');
      setSession(session.data);
      toast.success(`Welcome, ${response.user.fullName}!`);
      const auth = useAuthStore.getState();
      navigate(auth.can('dashboard:read:all') ? '/admin' : auth.user?.accountType === 'LEARNER' ? '/my-profile' : '/my-learners', { replace: true });
    } catch (error) {
      clearAuth();
      throw error;
    }
  }, [clearAuth, navigate, setAuth, setSession]);

  async function onSubmit(values: FormValues) {
    try {
      const res = await registerUser({
        fullName: values.fullName,
        email: values.email,
        accountType: values.accountType,
        mobileNumber: values.mobileNumber || undefined,
        password: values.password,
        confirmPassword: values.confirmPassword,
        consentGiven: values.consentGiven,
      });
      if (res.success && res.data) {
        setAuth(res.data.user, res.data.token);
        const session = await getAuthSession();
        if (!session.data) throw new Error('Could not load your account permissions.');
        setSession(session.data);
        toast.success('Account created! Welcome to Funda.');
        const auth = useAuthStore.getState();
        navigate(auth.can('dashboard:read:all') ? '/admin' : auth.user?.accountType === 'LEARNER' ? '/my-profile' : '/my-learners', { replace: true });
      }
    } catch (err) {
      clearAuth();
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <div className="min-h-screen bg-[#0f2942] flex items-center justify-center p-4 py-10">
      <div className="w-full max-w-lg">
        {/* Logo */}
        <div className="flex justify-center mb-8">
          <Link to="/">
            <BrandLogo className="h-20 w-auto" />
          </Link>
        </div>

        <div className="card p-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Create your account</h1>
          <p className="text-sm text-gray-500 mb-6">
            Already have an account?{' '}
            <Link to="/login" className="text-[#0f2942] hover:underline font-medium">
              Log in
            </Link>
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {/* Full name */}
            <div>
              <label className="label" htmlFor="fullName">Full name <span className="text-red-500">*</span></label>
              <input
                id="fullName"
                type="text"
                autoComplete="name"
                className={`input ${errors.fullName ? 'border-red-400' : ''}`}
                placeholder="Your full name"
                {...register('fullName')}
              />
              {errors.fullName && <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>}
            </div>

            <fieldset>
              <legend className="label">I am registering as <span className="text-red-500">*</span></legend>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-2 rounded-lg border border-gray-200 p-3 cursor-pointer">
                  <input type="radio" value="PARENT_GUARDIAN" className="mt-1" {...register('accountType')} />
                  <span>
                    <span className="block text-sm font-medium text-gray-900">Parent or guardian</span>
                    <span className="block text-xs text-gray-500 mt-1">I manage learner profiles for a child.</span>
                  </span>
                </label>
                <label className="flex items-start gap-2 rounded-lg border border-gray-200 p-3 cursor-pointer">
                  <input type="radio" value="LEARNER" className="mt-1" {...register('accountType')} />
                  <span>
                    <span className="block text-sm font-medium text-gray-900">Learner</span>
                    <span className="block text-xs text-gray-500 mt-1">I am creating a profile for myself.</span>
                  </span>
                </label>
              </div>
              {errors.accountType && <p className="mt-1 text-xs text-red-600">{errors.accountType.message}</p>}
            </fieldset>

            {/* Email */}
            <div>
              <label className="label" htmlFor="reg-email">Email address <span className="text-red-500">*</span></label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                className={`input ${errors.email ? 'border-red-400' : ''}`}
                placeholder="you@example.com"
                {...register('email')}
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>

            {/* Mobile */}
            <div>
              <label className="label" htmlFor="mobile">Mobile number <span className="text-gray-500 font-normal">(optional)</span></label>
              <input
                id="mobile"
                type="tel"
                autoComplete="tel"
                className={`input ${errors.mobileNumber ? 'border-red-400' : ''}`}
                placeholder="+27 82 000 0000"
                {...register('mobileNumber')}
              />
              {errors.mobileNumber && <p className="mt-1 text-xs text-red-600">{errors.mobileNumber.message}</p>}
            </div>

            {/* Password */}
            <div>
              <label className="label" htmlFor="reg-password">Password <span className="text-red-500">*</span></label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  className={`input pr-10 ${errors.password ? 'border-red-400' : ''}`}
                  placeholder="Choose a strong password"
                  {...register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {/* Password strength checks */}
              {password.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {passwordChecks.map(({ label, ok }) => (
                    <li key={label} className={`flex items-center gap-1.5 text-xs ${ok ? 'text-green-600' : 'text-gray-400'}`}>
                      <CheckCircle className={`w-3.5 h-3.5 ${ok ? 'text-green-500' : 'text-gray-300'}`} />
                      {label}
                    </li>
                  ))}
                </ul>
              )}
              {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
            </div>

            {/* Confirm password */}
            <div>
              <label className="label" htmlFor="confirmPassword">Confirm password <span className="text-red-500">*</span></label>
              <div className="relative">
                <input
                  id="confirmPassword"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  className={`input pr-10 ${errors.confirmPassword ? 'border-red-400' : ''}`}
                  placeholder="Repeat your password"
                  {...register('confirmPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label={showConfirm ? 'Hide' : 'Show'}
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.confirmPassword && <p className="mt-1 text-xs text-red-600">{errors.confirmPassword.message}</p>}
            </div>

            {/* Consent */}
            <div>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#0f2942] focus:ring-[#0f2942]"
                  {...register('consentGiven')}
                />
                <span className="text-sm text-gray-700">
                  I accept the{' '}
                  <span className="text-[#0f2942] underline cursor-pointer">privacy notice</span>{' '}
                  and{' '}
                  <span className="text-[#0f2942] underline cursor-pointer">programme terms</span>.{' '}
                  <span className="text-red-500">*</span>
                </span>
              </label>
              {errors.consentGiven && (
                <p className="mt-1 text-xs text-red-600">{errors.consentGiven.message}</p>
              )}
            </div>

            <Alert variant="info">
              After registering you can add one or more learner profiles and select a programme.
            </Alert>

            <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
              {isSubmitting ? <Spinner size="sm" className="text-white" /> : 'Create account'}
            </button>
          </form>

          <GoogleSignInButton
            text="signup_with"
            accountType={accountType}
            onAuthenticated={handleGoogleAuthenticated}
          />
        </div>
      </div>
    </div>
  );
}
