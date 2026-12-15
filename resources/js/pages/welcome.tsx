import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowUpRight,
    CalendarRange,
    QrCode,
    UsersRound,
} from 'lucide-react';
import AppLogoIcon from '@/components/app-logo-icon';
import OrbitalArtwork from '@/components/orbital-artwork';
import { dashboard, login } from '@/routes';

const features = [
    {
        icon: CalendarRange,
        title: 'Perencanaan event',
        text: 'Siapkan jadwal, susun rundown, dan tentukan posisi pelayanan untuk setiap departemen.',
    },
    {
        icon: UsersRound,
        title: 'Koordinasi volunteer',
        text: 'Bagikan penugasan dan pantau respons tim sebelum hari pelayanan tiba.',
    },
    {
        icon: QrCode,
        title: 'Absensi QR',
        text: 'Pindai kartu jemaat atau QR event untuk mencatat kehadiran dan meninjau riwayatnya.',
    },
];

export default function Welcome() {
    const { auth } = usePage().props;
    const destination = auth.user ? dashboard() : login();

    return (
        <>
            <Head title="ESC Planning Center" />
            <div className="min-h-svh bg-[#101113] text-[#f8f4ed]">
                <header className="mx-auto flex max-w-[88rem] items-center justify-between gap-4 px-5 py-5 sm:px-10 lg:px-16">
                    <Link
                        href="/"
                        aria-label="Beranda Elshaddai Church"
                        className="flex items-center gap-3 text-sm font-bold tracking-tight"
                    >
                        <span className="grid size-9 place-items-center rounded-xl bg-white p-1.5">
                            <AppLogoIcon alt="" />
                        </span>
                        Elshaddai Church
                    </Link>
                    <nav className="flex items-center gap-8 text-sm font-medium">
                        <a
                            href="#features"
                            className="hidden text-stone-300 hover:text-white sm:block"
                        >
                            Fitur
                        </a>
                        <Link
                            href={destination}
                            viewTransition={!auth.user}
                            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/25 px-4 hover:bg-white/10"
                        >
                            {auth.user ? 'Dashboard' : 'Masuk'}{' '}
                            <ArrowUpRight className="size-4" />
                        </Link>
                    </nav>
                </header>
                <main>
                    <section className="relative isolate mx-auto grid max-w-[88rem] overflow-hidden border-y border-white/10 bg-[radial-gradient(ellipse_at_76%_52%,#44281c66,transparent_52%)] px-5 py-8 sm:px-10 lg:min-h-[34rem] lg:grid-cols-[1fr_1.05fr] lg:items-center lg:px-16 lg:py-14">
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(#ffffff22_1px,transparent_1px)] [mask-image:linear-gradient(110deg,transparent_20%,black)] bg-size-[24px_24px]"
                        />
                        <div className="relative z-10">
                            <h1 className="text-[clamp(3.6rem,8vw,7.8rem)] leading-[0.89] font-semibold tracking-[-0.08em] [view-transition-name:esc-title]">
                                ESC Planning
                                <br />
                                <span className="text-[#ffac76]">Center.</span>
                            </h1>
                            <p className="mt-6 max-w-md text-base leading-relaxed text-stone-300 sm:text-lg">
                                Rencanakan ibadah, jadwalkan tim pelayanan, dan
                                catat kehadiran jemaat dalam satu tempat.
                            </p>
                            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
                                <Link
                                    href={destination}
                                    viewTransition={!auth.user}
                                    className="group inline-flex min-h-12 items-center gap-4 rounded-full bg-[#ffac76] px-6 font-semibold text-stone-950 hover:bg-orange-200"
                                >
                                    {auth.user
                                        ? 'Buka dashboard'
                                        : 'Masuk ke aplikasi'}{' '}
                                    <ArrowUpRight className="size-5 motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5" />
                                </Link>
                                <a
                                    href="#features"
                                    className="inline-flex min-h-11 items-center gap-2 text-sm text-stone-200"
                                >
                                    Lihat fitur <ArrowDown className="size-4" />
                                </a>
                            </div>
                        </div>
                        <div className="relative h-64 sm:h-80 lg:h-[clamp(25rem,39vw,36rem)]">
                            <OrbitalArtwork />
                        </div>
                    </section>
                    <section
                        id="features"
                        aria-labelledby="features-heading"
                        className="mx-auto max-w-[88rem] px-5 py-10 sm:px-10 lg:px-16 lg:py-14"
                    >
                        <h2
                            id="features-heading"
                            className="mb-7 text-2xl font-semibold tracking-tight sm:text-3xl"
                        >
                            Alur pelayanan
                        </h2>
                        <div className="grid gap-6 sm:grid-cols-3 sm:gap-8">
                            {features.map(({ icon: Icon, title, text }) => (
                                <article
                                    key={title}
                                    className="border-t border-white/20 pt-5"
                                >
                                    <Icon
                                        aria-hidden="true"
                                        className="mb-4 size-6 text-[#ffac76]"
                                    />
                                    <h3 className="text-lg font-medium">
                                        {title}
                                    </h3>
                                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-stone-400">
                                        {text}
                                    </p>
                                </article>
                            ))}
                        </div>
                    </section>
                </main>
            </div>
        </>
    );
}
