import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail } from 'lucide-react';
import toast from 'react-hot-toast';
import { forgotPassword } from '../../api/auth';
import { getErrorMessage } from '../../api/client';
import Spinner from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import BrandLogo from '../../components/brand/BrandLogo';

const schema = z.object({
  email: z.string().email('Enter a valid email address.'),
});
type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  async function onSubmit(values: FormValues) {
    try {
      await forgotPassword(values.email);
      setSent(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-white flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-8">
          <Link to="/">
            <BrandLogo className="h-20 w-auto" />
          </Link>
        </div>

        <div className="card p-8">
          {sent ? (
            <div className="text-center">
              <div className="w-14 h-14 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                <Mail className="w-7 h-7 text-green-600" />
              </div>
              <h1 className="text-xl font-bold text-gray-900 mb-2">Check your email</h1>
              <p className="text-sm text-gray-600 mb-6">
                If an account with that email exists, we've sent a password reset link. Check your inbox and spam folder.
              </p>
              <Link to="/login" className="btn-primary w-full inline-block text-center">
                Back to log in
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-bold text-gray-900 mb-1">Forgot your password?</h1>
              <p className="text-sm text-gray-500 mb-6">
                Enter the email address on your account and we'll send a reset link.
              </p>

              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
                <div>
                  <label className="label" htmlFor="forgot-email">Email address <span className="text-red-500">*</span></label>
                  <input
                    id="forgot-email"
                    type="email"
                    autoComplete="email"
                    className={`input ${errors.email ? 'border-red-400' : ''}`}
                    placeholder="you@example.com"
                    {...register('email')}
                  />
                  {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
                </div>

                <button type="submit" disabled={isSubmitting} className="btn-primary w-full">
                  {isSubmitting ? <Spinner size="sm" className="text-white" /> : 'Send reset link'}
                </button>
              </form>

              <p className="text-center text-sm text-gray-500 mt-5">
                Remembered it?{' '}
                <Link to="/login" className="text-[#0f2942] hover:underline font-medium">Log in</Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
