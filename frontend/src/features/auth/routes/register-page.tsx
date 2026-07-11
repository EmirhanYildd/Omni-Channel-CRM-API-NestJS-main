import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { register as registerUser } from '@/features/auth/api/auth-api';
import { useAuth } from '@/lib/auth/auth-context';
import { getApiErrorMessage } from '@/lib/errors/api-error';

const schema = z
  .object({
    firstName: z.string().min(1, 'First name is required.'),
    lastName: z.string().min(1, 'Last name is required.'),
    email: z.string().email('Enter a valid email address.'),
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

export function RegisterPage() {
  const navigate = useNavigate();
  const { setSession, refreshSession } = useAuth();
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
        try {
          const session = await registerUser({
            firstName: values.firstName,
            lastName: values.lastName,
            email: values.email,
            password: values.password,
          });

          setSession(session);
          await refreshSession();
          navigate('/onboarding/company', { replace: true });
        } catch (error) {
          setError('root', {
            message: getApiErrorMessage(
              error,
              'Registration failed. The email address may already be in use.',
            ),
          });
        }
      })}
    >
      <div>
        <h2 className="section-title">Create account</h2>
        <p className="section-copy">
          Start with a user account, then continue with company onboarding.
        </p>
      </div>

      <div className="form-grid">
        <label className="form-row">
          <span>First name</span>
          <Input placeholder="Berka" {...register('firstName')} />
          {errors.firstName ? (
            <span className="error-text">{errors.firstName.message}</span>
          ) : null}
        </label>

        <label className="form-row">
          <span>Last name</span>
          <Input placeholder="Yilmaz" {...register('lastName')} />
          {errors.lastName ? (
            <span className="error-text">{errors.lastName.message}</span>
          ) : null}
        </label>
      </div>

      <label className="form-row">
        <span>Email</span>
        <Input type="email" placeholder="you@company.com" {...register('email')} />
        {errors.email ? <span className="error-text">{errors.email.message}</span> : null}
      </label>

      <label className="form-row">
        <span>Password</span>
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
        {isSubmitting ? <Spinner /> : 'Create account'}
      </Button>

      <div className="inline-actions">
        <Link className="helper-text" to="/login">
          Already have an account?
        </Link>
      </div>
    </form>
  );
}
