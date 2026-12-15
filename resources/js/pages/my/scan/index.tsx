import { Tab, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react';
import { Head, router, usePage } from '@inertiajs/react';
import { Html5Qrcode } from 'html5-qrcode';
import {
    Camera,
    CheckCircle2,
    AlertCircle,
    LogIn,
    LogOut,
    QrCode,
    RefreshCw,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
    CardDescription,
} from '@/components/ui/card';

type ScanProps = {
    event?: { title: string; date: string; time: string; location: string };
    qr_value?: string;
    member_qr: string | null;
};

const getCameraErrorMessage = (error: unknown): string => {
    const errorName = error instanceof DOMException ? error.name : '';

    if (!window.isSecureContext) {
        return 'Kamera hanya dapat digunakan melalui HTTPS. Buka aplikasi menggunakan https:// atau gunakan localhost saat pengembangan.';
    }

    if (
        errorName === 'NotAllowedError' ||
        errorName === 'PermissionDeniedError'
    ) {
        return 'Izin kamera ditolak. Izinkan kamera untuk situs ini pada pengaturan browser, lalu muat ulang halaman.';
    }

    if (errorName === 'NotFoundError' || errorName === 'DevicesNotFoundError') {
        return 'Kamera tidak ditemukan. Pastikan kamera terpasang dan tidak sedang digunakan aplikasi lain.';
    }

    if (errorName === 'NotReadableError' || errorName === 'TrackStartError') {
        return 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi tersebut, lalu coba lagi.';
    }

    return 'Kamera tidak dapat diakses. Periksa izin kamera browser dan pastikan halaman dibuka melalui HTTPS.';
};

export default function MyScan({ event, qr_value, member_qr }: ScanProps) {
    const { auth, flash } = usePage<{
        flash?: { success?: string; info?: string; error?: string };
    }>().props;
    const cameraQueue = useRef(Promise.resolve());
    const autoSubmitDoneRef = useRef(false);
    const [isScanning, setIsScanning] = useState(false);
    const [dismissedFlash, setDismissedFlash] = useState<typeof flash>();
    const [cameraError, setScanError] = useState<string | null>(null);
    const feedback = flash === dismissedFlash ? undefined : flash;
    const scanResult = feedback?.success
        ? 'success'
        : feedback?.info
          ? 'info'
          : null;
    const scanError = cameraError ?? feedback?.error;
    const [processing, setProcessing] = useState(false);
    const [scanType, setScanType] = useState<'check_in' | 'check_out'>(
        'check_in',
    );
    const scanTypeRef = useRef<'check_in' | 'check_out'>('check_in');

    useEffect(() => {
        scanTypeRef.current = scanType;
    }, [scanType]);

    useEffect(() => {
        if (flash?.success) {
            toast.success(flash.success);
        }

        if (flash?.error) {
            toast.error(flash.error);
        }

        if (flash?.info) {
            toast.info(flash.info);
        }
    }, [flash]);

    // Handle direct QR code processing when qr_value is provided (from clicked QR code)
    useEffect(() => {
        if (!qr_value || autoSubmitDoneRef.current) {
            return;
        }

        autoSubmitDoneRef.current = true;
        router.post(
            qr_value,
            { scan_type: scanTypeRef.current },
            {
                showProgress: false,
                onStart: () => setProcessing(true),
                onFinish: () => setProcessing(false),
            },
        );
    }, [qr_value]);

    /**
     * Ambil ID event dari isi QR. QR event resmi berbentuk
     * `<origin>/attendance/{id}/scan` dan bisa juga membawa `?event_id={id}`.
     * Pola dibuat toleran agar QR dari host/path berbeda tetap terbaca.
     */
    const parseEventIdFromQr = useCallback((text: string): number | null => {
        const raw = text.trim();

        if (!raw) {
            return null;
        }

        const toEventId = (value: string | null | undefined) => {
            const id = Number(value);

            return Number.isInteger(id) && id > 0 ? id : null;
        };

        try {
            const url = new URL(raw);
            const fromQuery = toEventId(
                url.searchParams.get('event_id') ??
                    url.searchParams.get('eventId'),
            );

            if (fromQuery) {
                return fromQuery;
            }

            const fromPath = url.pathname.match(/\/attendance\/(\d+)(?:\/|$)/);

            if (fromPath) {
                return toEventId(fromPath[1]);
            }
        } catch {
            // Bukan URL: coba cocokkan pola teks di bawah.
        }

        const fromText = raw.match(/\/attendance\/(\d+)(?:\/|$)/);

        return fromText ? toEventId(fromText[1]) : null;
    }, []);

    const processQrCode = useCallback(
        (text: string) => {
            const eventId = parseEventIdFromQr(text);

            if (!eventId) {
                setScanError(
                    'QR tidak dikenali. Pastikan Anda memindai QR event (bukan kartu anggota), lalu coba lagi.',
                );

                return;
            }

            setProcessing(true);
            router.post(
                `/attendance/${eventId}/scan-event`,
                { scan_type: scanTypeRef.current },
                {
                    showProgress: false,
                    onFinish: () => setProcessing(false),
                },
            );
        },
        [parseEventIdFromQr],
    );

    const startScanner = () => {
        setScanError(null);
        setDismissedFlash(flash);
        setIsScanning(true);
    };

    useEffect(() => {
        if (!isScanning) {
            return;
        }

        let cancelled = false;
        let scanner: Html5Qrcode | undefined;
        const open = async () => {
            if (cancelled) {
                return;
            }

            try {
                if (
                    !window.isSecureContext ||
                    !navigator.mediaDevices?.getUserMedia
                ) {
                    throw new Error('Camera unavailable');
                }

                scanner = new Html5Qrcode('reader');
                const config = { fps: 10, qrbox: { width: 250, height: 250 } };
                let decoded = false;
                const onScan = (text: string) => {
                    if (cancelled || decoded) {
                        return;
                    }

                    decoded = true;
                    setIsScanning(false);
                    processQrCode(text);
                };

                try {
                    await scanner.start(
                        { facingMode: 'environment' },
                        config,
                        onScan,
                        undefined,
                    );
                } catch (error) {
                    if (
                        cancelled ||
                        (error instanceof DOMException &&
                            error.name === 'NotAllowedError')
                    ) {
                        throw error;
                    }

                    await scanner.start(
                        { facingMode: 'user' },
                        config,
                        onScan,
                        undefined,
                    );
                }
            } catch (error) {
                if (!cancelled) {
                    setIsScanning(false);
                    setScanError(getCameraErrorMessage(error));
                }
            }
        };

        cameraQueue.current = cameraQueue.current.then(open);

        return () => {
            cancelled = true;
            // Wait for a pending permission request before releasing its camera.
            cameraQueue.current = cameraQueue.current
                .then(async () => {
                    if (scanner?.isScanning) {
                        await scanner.stop();
                    }

                    if (document.getElementById('reader')) {
                        scanner?.clear();
                    }
                })
                .catch(() => {});
        };
    }, [isScanning, processQrCode]);

    // Jika user belum link member_id
    if (!auth.user.member_id) {
        return (
            <>
                <Head title="Scan Kehadiran" />
                <div className="flex min-h-screen flex-col items-center justify-center bg-muted/20 p-6">
                    <Card className="w-full max-w-md">
                        <CardHeader className="pb-2 text-center">
                            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                                <AlertCircle className="h-6 w-6" />
                            </div>
                            <CardTitle>Akun Belum Terhubung</CardTitle>
                            <CardDescription>
                                Anda harus menghubungkan akun Anda dengan data
                                jemaat sebelum dapat melakukan absensi mandiri.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="flex justify-center pt-6">
                            <p className="text-sm text-muted-foreground">
                                Hubungi admin untuk menghubungkan akun.
                            </p>
                        </CardContent>
                    </Card>
                </div>
            </>
        );
    }

    return (
        <>
            <Head title="Scan Kehadiran Event" />

            <div className="flex min-h-screen flex-col bg-muted/20 pb-20">
                {/* Mobile Header */}
                <header className="rounded-b-3xl bg-primary p-6 text-primary-foreground shadow-sm">
                    <h1 className="text-2xl font-bold">Absensi Mandiri</h1>
                    <p className="mt-1 opacity-90">Halo, {auth.user.name}</p>
                </header>

                <main className="mx-auto w-full max-w-lg px-4 py-6 sm:px-6">
                    <TabGroup
                        defaultIndex={0}
                        onChange={() => setIsScanning(false)}
                    >
                        <TabList
                            aria-label="Metode absensi"
                            className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border bg-muted p-1"
                        >
                            {[
                                { label: 'Scan kamera', icon: Camera },
                                { label: 'Tampilkan QR saya', icon: QrCode },
                            ].map(({ label, icon: Icon }) => (
                                <Tab
                                    key={label}
                                    className="flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold text-muted-foreground outline-none data-focus:ring-2 data-focus:ring-ring data-selected:bg-card data-selected:text-foreground data-selected:shadow-sm"
                                >
                                    <Icon
                                        aria-hidden="true"
                                        className="size-4 shrink-0"
                                    />
                                    {label}
                                </Tab>
                            ))}
                        </TabList>
                        <TabPanels>
                            <TabPanel unmount={false}>
                                <div className="mb-4 flex w-full max-w-md items-center gap-2 rounded-xl border bg-card p-1">
                                    <Button
                                        type="button"
                                        variant={
                                            scanType === 'check_in'
                                                ? 'default'
                                                : 'ghost'
                                        }
                                        className="flex-1 gap-2"
                                        onClick={() => setScanType('check_in')}
                                        disabled={processing || isScanning}
                                    >
                                        <LogIn className="h-4 w-4" />
                                        Check-in
                                    </Button>
                                    <Button
                                        type="button"
                                        variant={
                                            scanType === 'check_out'
                                                ? 'default'
                                                : 'ghost'
                                        }
                                        className="flex-1 gap-2"
                                        onClick={() => setScanType('check_out')}
                                        disabled={processing || isScanning}
                                    >
                                        <LogOut className="h-4 w-4" />
                                        Check-out
                                    </Button>
                                </div>
                                <Card className="mt-4 w-full max-w-md overflow-hidden border-0 shadow-lg">
                                    <CardHeader className="border-b bg-card text-center">
                                        <CardTitle>
                                            {event
                                                ? `Absensi: ${event.title}`
                                                : 'Scan QR Event'}
                                        </CardTitle>
                                        <CardDescription>
                                            {event
                                                ? `Event: ${event.date ? new Date(event.date).toLocaleDateString('id-ID') : ''} ${event.time} - ${event.location}`
                                                : 'Arahkan kamera ke layar yang menampilkan QR Code event.'}
                                        </CardDescription>
                                    </CardHeader>

                                    <CardContent className="p-0">
                                        {/* State: Processing */}
                                        {processing && (
                                            <div className="flex h-80 flex-col items-center justify-center bg-muted/30">
                                                <RefreshCw className="mb-4 h-10 w-10 animate-spin text-primary" />
                                                <p className="font-medium text-muted-foreground">
                                                    Memproses absensi...
                                                </p>
                                            </div>
                                        )}

                                        {/* State: Success / Info */}
                                        {!processing &&
                                            (scanResult === 'success' ||
                                                scanResult === 'info') && (
                                                <div className="flex h-80 flex-col items-center justify-center bg-emerald-50/50 p-6 text-center">
                                                    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                                                        <CheckCircle2 className="h-8 w-8" />
                                                    </div>
                                                    <h3 className="mb-2 text-lg font-bold text-emerald-800">
                                                        {scanResult ===
                                                        'success'
                                                            ? 'Absensi Berhasil!'
                                                            : 'Sudah Tercatat'}
                                                    </h3>
                                                    <p className="mb-6 text-sm text-emerald-600/80">
                                                        {flash?.success ||
                                                            flash?.info}
                                                    </p>
                                                    <Button
                                                        onClick={startScanner}
                                                        variant="outline"
                                                        className="w-full"
                                                    >
                                                        Scan Lagi
                                                    </Button>
                                                </div>
                                            )}

                                        {/* State: Error */}
                                        {!processing && scanError && (
                                            <div className="flex h-80 flex-col items-center justify-center bg-destructive/5 p-6 text-center">
                                                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                                                    <AlertCircle className="h-8 w-8" />
                                                </div>
                                                <h3 className="mb-2 text-lg font-bold text-destructive">
                                                    Gagal Scan
                                                </h3>
                                                <p className="mb-6 text-sm text-destructive/80">
                                                    {scanError}
                                                </p>
                                                <Button
                                                    onClick={startScanner}
                                                    variant="outline"
                                                    className="w-full border-destructive text-destructive hover:bg-destructive/10"
                                                >
                                                    Coba Lagi
                                                </Button>
                                            </div>
                                        )}

                                        {/* State: Ready / Scanning */}
                                        {!processing &&
                                            !scanResult &&
                                            !scanError && (
                                                <div className="flex flex-col">
                                                    {/*
                                        Elemen reader SELALU ada di DOM dengan dimensi nyata.
                                        html5-qrcode butuh elemen visible dengan ukuran > 0.
                                    */}
                                                    <div
                                                        id="reader"
                                                        className="w-full overflow-hidden bg-black"
                                                        style={{
                                                            height: isScanning
                                                                ? '320px'
                                                                : '1px',
                                                            opacity: isScanning
                                                                ? 1
                                                                : 0,
                                                            position: isScanning
                                                                ? 'relative'
                                                                : 'absolute',
                                                        }}
                                                    />

                                                    {!isScanning && (
                                                        <div className="flex h-80 flex-col items-center justify-center bg-muted/10 p-6">
                                                            <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-primary/10">
                                                                <Camera className="h-10 w-10 text-primary" />
                                                            </div>
                                                            <Button
                                                                size="lg"
                                                                onClick={
                                                                    startScanner
                                                                }
                                                                className="h-14 w-full rounded-xl text-lg"
                                                            >
                                                                Buka Kamera
                                                            </Button>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                    </CardContent>
                                </Card>
                            </TabPanel>
                            <TabPanel>
                                <section
                                    id="qr-jemaat"
                                    aria-labelledby="qr-jemaat-title"
                                    className="relative isolate mx-auto w-full max-w-md scroll-mt-4 overflow-hidden rounded-3xl bg-[#191922] p-6 text-white shadow-lg sm:p-8"
                                >
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,#984c2c80,transparent_58%),radial-gradient(ellipse_at_bottom_left,#32646166,transparent_55%)]"
                                    />
                                    <div className="flex items-center gap-3">
                                        <span className="grid size-11 place-items-center rounded-xl border border-white/20 bg-white/10 text-orange-200">
                                            <QrCode className="size-5" />
                                        </span>
                                        <div>
                                            <h2
                                                id="qr-jemaat-title"
                                                className="text-xl font-semibold tracking-tight"
                                            >
                                                QR Jemaat Saya
                                            </h2>
                                            <p className="text-sm text-stone-300">
                                                Kartu absensi digital
                                            </p>
                                        </div>
                                    </div>
                                    {member_qr ? (
                                        <>
                                            <div className="mx-auto my-6 w-full max-w-64 overflow-hidden rounded-2xl bg-white p-2 shadow-xl">
                                                <QRCodeSVG
                                                    value={member_qr}
                                                    title="QR identitas jemaat untuk dipindai petugas"
                                                    level="M"
                                                    marginSize={4}
                                                    size={256}
                                                    className="block h-auto w-full"
                                                />
                                            </div>
                                            <div className="border-t border-white/15 pt-4 text-center">
                                                <p className="text-lg font-semibold break-words">
                                                    {auth.user.name}
                                                </p>
                                                <p className="mt-1 font-mono text-sm tracking-wide text-orange-200">
                                                    {member_qr}
                                                </p>
                                                <p className="mt-3 text-sm text-stone-300">
                                                    Tunjukkan QR ini kepada
                                                    petugas untuk check-in atau
                                                    check-out.
                                                </p>
                                            </div>
                                        </>
                                    ) : (
                                        <p className="mt-6 rounded-xl border border-white/15 bg-white/5 p-4 text-sm text-stone-200">
                                            QR belum tersedia. Muat ulang
                                            halaman atau hubungi admin untuk
                                            memeriksa ID jemaat dan nomor
                                            anggota Anda.
                                        </p>
                                    )}
                                </section>
                            </TabPanel>
                        </TabPanels>
                    </TabGroup>
                </main>
            </div>
        </>
    );
}

// Override default layout (no sidebar)
MyScan.layout = (page: ReactNode) => page;
