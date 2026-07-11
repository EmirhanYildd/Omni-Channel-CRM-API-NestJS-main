import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { login } from '@/features/auth/api/auth-api';
import { useAuth } from '@/lib/auth/auth-context';
import { getApiErrorMessage } from '@/lib/errors/api-error';

const schema = z.object({
  email: z.string().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const navigate = useNavigate();
  const { setSession, refreshSession } = useAuth();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  return (
    <form
      className="form-stack"
      onSubmit={handleSubmit(async (values) => {
        try {
          const session = await login(values);
          setSession(session);
          await refreshSession();

          if (session.onboarding.requiresCompanySetup || !session.company) {
            navigate('/onboarding/company', { replace: true });
            return;
          }

          if (
            session.onboarding.requiresPasswordChange ||
            session.onboarding.requiresProfileCompletion
          ) {
            navigate('/profile', { replace: true });
            return;
          }

          navigate('/dashboard', { replace: true });
        } catch (error) {
          setError('root', {
            message: getApiErrorMessage(
              error,
              'Login failed. Check your email address and password.',
            ),
          });
        }
      })}
    >
      <div className="stack-tight">
        <h2 className="section-title auth-form-title">Sign in</h2>
        <p className="section-copy">
          Enter your credentials to access your workspace dashboard.
        </p>
      </div>

      <label className="form-row">
        <span>Email</span>
        <Input type="email" placeholder="john@company.com" {...register('email')} />
        {errors.email ? <span className="error-text">{errors.email.message}</span> : null}
      </label>

      <label className="form-row">
        <div className="auth-link-row">
          <span>Password</span>
          <Link className="helper-link" to="/forgot-password">
            Forgot password?
          </Link>
        </div>
        <Input type="password" placeholder="Enter your password" {...register('password')} />
        {errors.password ? (
          <span className="error-text">{errors.password.message}</span>
        ) : null}
      </label>

      {errors.root?.message ? <div className="error-text">{errors.root.message}</div> : null}

      <Button type="submit" fullWidth disabled={isSubmitting}>
        {isSubmitting ? <Spinner /> : 'Sign In'}
      </Button>

      <p className="auth-footer-copy">
        Don&apos;t have an account?{' '}
        <Link className="helper-link" to="/register">
          Register
        </Link>
      </p>
    </form>
  );
}
