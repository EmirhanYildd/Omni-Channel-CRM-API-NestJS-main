import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { forgotPassword } from '@/features/auth/api/auth-api';
import { getApiErrorMessage } from '@/lib/errors/api-error';

const schema = z.object({
  email: z.string().email('Enter a valid email address.'),
});

type FormValues = z.infer<typeof schema>;

export function ForgotPasswordPage() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
    reset,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: '',
    },
  });

  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit(async (values) => {
        try {
          const result = await forgotPassword(values);
          reset();

          setError('root', {
            message: result.debugResetToken
              ? `Reset token generated: ${result.debugResetToken}`
              : result.message,
          });
        } catch (error) {
          setError('root', {
            message: getApiErrorMessage(
              error,
              'Password reset request failed.',
            ),
          });
        }
      })}
    >
      <div>
        <h2 className="section-title">Forgot password</h2>
        <p className="section-copy">
          Submit your email address to trigger the reset flow. In non-production
          environments the backend may return a debug token directly.
        </p>
      </div>

      <label className="form-row">
        <span>Email</span>
        <Input type="email" placeholder="you@company.com" {...register('email')} />
        {errors.email ? <span className="error-text">{errors.email.message}</span> : null}
      </label>

      {errors.root?.message ? <div className="helper-text">{errors.root.message}</div> : null}

      <Button type="submit" fullWidth disabled={isSubmitting}>
        {isSubmitting ? <Spinner /> : 'Send reset link'}
      </Button>

      <div className="inline-actions">
        <Link className="helper-text" to="/login">
          Back to login
        </Link>
      </div>
    </form>
  );
}
