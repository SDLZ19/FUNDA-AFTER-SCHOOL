import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { getAuthSession, login } from '../../api/auth';
import { useAuthStore } from '../../store/authStore';
import { getErrorMessage } from '../../api/client';
import type { LoginResponse } from '../../types';
import GoogleSignInButton from '../../components/auth/GoogleSignInButton';
import Spinner from '../../components/ui/Spinner';
import BrandLogo from '../../components/brand/BrandLogo';

const schema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});
type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const { setAuth, setSession, clearAuth } = useAuthStore();
  const [showPass, setShowPass] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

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
      const res = await login(values);
      if (res.success && res.data) {
        setAuth(res.data.user, res.data.token);
        const session = await getAuthSession();
        if (!session.data) throw new Error('Could not load your account permissions.');
        setSession(session.data);
        toast.success(`Welcome back, ${res.data.user.fullName}!`);
        const auth = useAuthStore.getState();
        navigate(auth.can('dashboard:read:all') ? '/admin' : auth.user?.accountType === 'LEARNER' ? '/my-profile' : '/my-learners', { replace: true });
      }
    } catch (err) {
      clearAuth();
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <div className="min-h-screen bg-[#0f2942] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex justify-center mb-8">
          <Link to="/">
            <BrandLogo className="h-20 w-auto" />
          </Link>
        </div>

        <div className="card p-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Log in</h1>
          <p className="text-sm text-gray-500 mb-6">
            Don't have an account?{' '}
            <Link to="/register" className="text-[#0f2942] hover:underline font-medium">
              Register here
            </Link>
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div>
              <label className="label" htmlFor="email">Email address <span className="text-red-500">*</span></label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                className={`input ${errors.email ? 'border-red-400' : ''}`}
                placeholder="you@example.com"
                {...register('email')}
              />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="label mb-0" htmlFor="password">Password <span className="text-red-500">*</span></label>
                <Link to="/forgot-password" className="text-xs text-[#0f2942] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  className={`input pr-10 ${errors.password ? 'border-red-400' : ''}`}
                  placeholder="••••••••"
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
              {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>}
            </div>

            <button type="submit" disabled={isSubmitting} className="btn-primary w-full mt-2">
              {isSubmitting ? <Spinner size="sm" className="text-white" /> : 'Log in'}
            </button>
          </form>

          <GoogleSignInButton text="signin_with" onAuthenticated={handleGoogleAuthenticated} />
        </div>
      </div>
    </div>
  );
}
