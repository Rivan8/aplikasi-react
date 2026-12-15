import { Form, Head, Link } from '@inertiajs/react';
import { ArrowRight, CircleCheck, CircleX } from 'lucide-react';
import { useEffect, useState } from 'react';
import AppLogoIcon from '@/components/app-logo-icon';
import InputError from '@/components/input-error';
import OrbitalArtwork from '@/components/orbital-artwork';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { home } from '@/routes';
import { store } from '@/routes/login';
import { request } from '@/routes/password';

type Props = {
    status?: string;
    canResetPassword: boolean;
};

const fieldClass =
    'h-12 rounded-xl border-input bg-background px-4 text-base shadow-none focus-visible:border-orange-500 focus-visible:ring-orange-500/20';

function LoginIdentityInput() {
    const [value, setValue] = useState('');
    const [result, setResult] = useState<{
        identity: string;
        exists: boolean | null;
    } | null>(null);
    const identity = value.trim();

    useEffect(() => {
        if (
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity) &&
            !/^\+?[0-9][0-9 ()-]{4,28}[0-9]$/.test(identity)
        ) {
            return;
        }

        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            try {
                const response = await fetch('/api/login/check-identity', {
                    method: 'POST',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ login: identity }),
                    signal: controller.signal,
                });
                const data = response.ok ? (await response.json()).data : null;

                if (!controller.signal.aborted) {
                    setResult({
                        identity,
                        exists:
                            typeof data?.exists === 'boolean'
                                ? data.exists
                                : null,
                    });
                }
            } catch {
                if (!controller.signal.aborted) {
                    setResult({ identity, exists: null });
                }
            }
        }, 700);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [identity]);

    const current = result?.identity === identity ? result : null;
    const message = current
        ? current.exists === null
            ? 'Pengecekan belum tersedia. Anda tetap dapat mencoba masuk.'
            : current.exists
              ? 'Akun ditemukan.'
              : 'Email atau nomor HP belum ditemukan.'
        : '';

    return (
        <>
            <div className="relative">
                <Input
                    id="login"
                    type="text"
                    name="login"
                    required
                    tabIndex={1}
                    autoComplete="username"
                    placeholder="nama@email.com atau 0812..."
                    className={`${fieldClass} pr-11`}
                    value={value}
                    onChange={(event) => {
                        setValue(event.target.value);

                        if (event.target.value.trim() !== identity) {
                            setResult(null);
                        }
                    }}
                    aria-describedby="login-identity-status"
                />
                {current && current.exists !== null && (
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-3 flex items-center"
                    >
                        {current.exists ? (
                            <CircleCheck className="size-5 text-emerald-600 max-lg:text-emerald-300" />
                        ) : (
                            <CircleX className="size-5 text-destructive" />
                        )}
                    </span>
                )}
            </div>
            <p
                id="login-identity-status"
                role="status"
                className="text-xs text-muted-foreground empty:hidden"
            >
                {message}
            </p>
        </>
    );
}

export default function Login({ status, canResetPassword }: Props) {
    return (
        <>
            <Head title="Masuk" />
            <main className="min-h-svh bg-[#121114] p-2 max-lg:bg-[radial-gradient(ellipse_at_0%_56%,#734324_0%,transparent_51%),radial-gradient(ellipse_at_100%_88%,#214d52_0%,transparent_48%)] sm:p-4 lg:grid lg:grid-cols-[1.12fr_1fr] lg:gap-3">
                <section className="relative isolate flex min-h-48 flex-col justify-between overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(ellipse_at_70%_30%,#32201c,#101114_66%)] px-6 py-5 text-white sm:min-h-60 sm:p-8 lg:min-h-full lg:p-10 xl:p-14">
                    <Link
                        href={home()}
                        aria-label="Beranda ESC Planning Center"
                        className="relative flex w-fit items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-orange-300"
                    >
                        <span className="grid size-9 place-items-center rounded-xl bg-white p-1.5">
                            <AppLogoIcon
                                alt=""
                                className="size-full object-contain"
                            />
                        </span>
                        <span className="text-sm font-semibold tracking-tight">
                            Elshaddai Church
                        </span>
                    </Link>
                    <div className="relative -my-2 h-40 sm:h-52 lg:my-0 lg:h-[clamp(17rem,45vh,34rem)]">
                        <OrbitalArtwork />
                    </div>
                    <div className="relative max-w-lg">
                        <h2 className="text-4xl leading-[0.96] font-semibold tracking-[-0.065em] [view-transition-name:esc-title] sm:text-5xl lg:text-7xl xl:text-8xl">
                            ESC Planning{' '}
                            <span className="text-orange-300 lg:block">
                                Center.
                            </span>
                        </h2>
                        <p className="mt-5 hidden max-w-sm text-sm leading-relaxed text-stone-300 lg:block">
                            Ruang kerja untuk jadwal pelayanan, koordinasi tim,
                            dan kehadiran jemaat.
                        </p>
                    </div>
                </section>
                <section
                    aria-labelledby="login-heading"
                    className="mt-2 flex items-center justify-center rounded-3xl px-5 py-8 text-stone-50 [view-transition-name:esc-login-form] max-lg:border max-lg:border-white/20 max-lg:bg-slate-950/35 max-lg:bg-linear-to-br max-lg:from-white/10 max-lg:via-white/[0.035] max-lg:to-transparent max-lg:[color-scheme:dark] max-lg:shadow-[inset_0_1px_0_#ffffff24,0_18px_48px_#00000030] max-lg:backdrop-blur-xl max-lg:[--color-background:#100f184d] max-lg:[--color-destructive:#fda4af] max-lg:[--color-foreground:#fafaf9] max-lg:[--color-input:#ffffff48] max-lg:[--color-muted-foreground:#d6d3d1] sm:px-10 sm:py-12 lg:mt-0 lg:bg-card lg:text-card-foreground"
                >
                    <div className="w-full max-w-[25rem] motion-safe:animate-in motion-safe:duration-700 motion-safe:fade-in motion-safe:slide-in-from-bottom-3">
                        <div className="mb-8">
                            <h1
                                id="login-heading"
                                className="text-4xl font-semibold tracking-[-0.055em] lg:text-5xl"
                            >
                                Selamat datang
                            </h1>
                            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                                Masuk dengan email atau nomor HP Anda.
                            </p>
                        </div>
                        {status && (
                            <div className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-400">
                                {status}
                            </div>
                        )}

                        {/* Login form */}
                        <Form
                            {...store.form()}
                            resetOnSuccess={['password']}
                            className="flex flex-col gap-5"
                        >
                            {({ processing, errors }) => (
                                <>
                                    <div className="space-y-5">
                                        <div className="space-y-2">
                                            <Label htmlFor="login">
                                                Email atau nomor HP
                                            </Label>
                                            <LoginIdentityInput />
                                            <InputError
                                                message={
                                                    errors.login || errors.email
                                                }
                                            />
                                        </div>

                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <Label htmlFor="password">
                                                    Kata sandi
                                                </Label>
                                                {canResetPassword && (
                                                    <TextLink
                                                        href={request()}
                                                        className="text-xs"
                                                        tabIndex={5}
                                                    >
                                                        Lupa kata sandi?
                                                    </TextLink>
                                                )}
                                            </div>
                                            <PasswordInput
                                                id="password"
                                                name="password"
                                                required
                                                tabIndex={2}
                                                autoComplete="current-password"
                                                placeholder="Masukkan kata sandi"
                                                className={fieldClass}
                                            />
                                            <InputError
                                                message={errors.password}
                                            />
                                        </div>

                                        <div className="flex items-center space-x-3">
                                            <Checkbox
                                                id="remember"
                                                name="remember"
                                                tabIndex={3}
                                            />
                                            <Label
                                                htmlFor="remember"
                                                className="text-sm font-normal text-muted-foreground"
                                            >
                                                Ingat saya
                                            </Label>
                                        </div>

                                        <Button
                                            type="submit"
                                            className="group h-12 w-full rounded-xl bg-orange-600 text-sm font-semibold text-white shadow-sm hover:bg-orange-700"
                                            tabIndex={4}
                                            disabled={processing}
                                            data-test="login-button"
                                        >
                                            {processing && <Spinner />}
                                            {processing
                                                ? 'Sedang masuk…'
                                                : 'Masuk'}
                                            {!processing && (
                                                <ArrowRight className="size-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
                                            )}
                                        </Button>
                                    </div>
                                </>
                            )}
                        </Form>

                        {/* Footer note */}
                        <p className="mt-8 text-center text-xs text-muted-foreground">
                            Hubungi admin jika Anda memerlukan akun baru.
                        </p>
                    </div>
                </section>
            </main>
        </>
    );
}
