import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { resetPassword } from '@/features/auth/api/auth-api';
import { getApiErrorMessage } from '@/lib/errors/api-error';

const schema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .regex(/[A-Z]/, 'Password must include an uppercase letter.')
      .regex(/[0-9]/, 'Password must include a number.'),
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

type FormValues = z.infer<typeof schema>;

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
  });

  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit(async (values) => {
        if (!token) {
          setError('root', { message: 'A reset token is required.' });
          return;
        }

        try {
          await resetPassword({
            token,
            password: values.password,
          });

          navigate('/login', { replace: true });
        } catch (error) {
          setError('root', {
            message: getApiErrorMessage(error, 'Password reset failed.'),
          });
        }
      })}
    >
      <div>
        <h2 className="section-title">Reset password</h2>
        <p className="section-copy">
          Create a new password using the reset token from your email or debug response.
        </p>
      </div>

      <label className="form-row">
        <span>New password</span>
        <Input type="password" placeholder="Pass1234" {...register('password')} />
        {errors.password ? <span className="error-text">{errors.password.message}</span> : null}
      </label>

      <label className="form-row">
        <span>Confirm password</span>
        <Input type="password" placeholder="Pass1234" {...register('confirmPassword')} />
        {errors.confirmPassword ? (
          <span className="error-text">{errors.confirmPassword.message}</span>
        ) : null}
      </label>

      {errors.root?.message ? <div className="error-text">{errors.root.message}</div> : null}

      <Button type="submit" fullWidth disabled={isSubmitting}>
        {isSubmitting ? <Spinner /> : 'Update password'}
      </Button>

      <div className="inline-actions">
        <Link className="helper-text" to="/login">
          Back to login
        </Link>
      </div>
    </form>
  );
}
