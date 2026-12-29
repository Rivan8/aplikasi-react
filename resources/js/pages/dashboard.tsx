import { Head, Link, router, usePage } from '@inertiajs/react';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import {
    AlertCircle,
    ArrowRight,
    CalendarDays,
    CheckCircle2,
    ChevronRight,
    ClipboardList,
    Clock,
    History,
    MapPin,
    QrCode,
    Radio,
    RotateCcw,
    Search,
    ShieldCheck,
    Sparkles,
    Trash2,
    Users,
    X,
    XCircle,
    ChevronDown,
    Youtube,
    ExternalLink,
    Play,
    FileText,
    Video,
    Info,
    Bell,
    MessageSquare,
} from 'lucide-react';
import { Activity, Music, Timer } from 'lucide-react';
import { useMemo, useState } from 'react';
import ScheduledBy from '@/components/scheduled-by';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { dashboard } from '@/routes';

interface DashboardStats {
    active_events: number;
    events_this_week: number;
    today_check_ins: number;
    attendance_rate: number;
    volunteer_scheduled: number;
    open_roles: number;
    service_readiness: number;
}

interface Song {
    id: number;
    title: string;
    artist: string;
    key: string;
    bpm: string;
    lyrics?: string;
    video_url?: string;
    song_flow?: string;
    time_signature?: string;
}

interface RundownItem {
    id: number;
    title: string;
    duration_seconds: number;
    sort_order: number;
    song: Song | null;
}

interface RundownSegment {
    id: number;
    title: string;
    duration_seconds: number;
    sort_order: number;
    items: RundownItem[];
}

interface UpcomingService {
    id: number;
    title: string;
    category: string;
    date: string;
    time: string;
    location: string;
    expected: number;
    checkedIn: number;
    volunteers: number;
    openRoles: number;
    rundown_segments: RundownSegment[];
}

interface ReadinessItem {
    label: string;
    filled: number;
    total: number;
}

interface LiveCheckIn {
    name: string;
    event: string;
    time: string;
    status: 'Present' | 'Late' | string;
}

interface DashboardData {
    stats: DashboardStats;
    upcoming_services: UpcomingService[];
    readiness_items: ReadinessItem[];
    live_check_ins: LiveCheckIn[];
    user_assignments?: UserAssignment[];
    user_messages?: UserMessage[];
    admin_assignments?: AdminAssignment[];
    external_members?: ExternalMember[];
    featured_article?: FeaturedArticle | null;
    articles?: FeaturedArticle[];
}

interface FeaturedArticle {
    id: number;
    title: string;
    excerpt: string | null;
    image_path: string | null;
}

interface AdminAssignment {
    id: number;
    role_category: string;
    role_name: string;
    scheduled_by_name?: string | null;
    response_status: 'pending' | 'accepted' | 'declined' | string;
    response_reason?: string | null;
    member_id: string;
    member_name: string;
    event: {
        id: number;
        title: string;
        date: string;
    };
}

interface ExternalMember {
    id: string;
    name: string;
}

interface UserAssignment {
    id: number;
    role_category: string;
    role_name: string;
    scheduled_by_name?: string | null;
    response_status: 'pending' | 'accepted' | 'declined' | string;
    response_reason?: string | null;
    event: {
        id?: number | null;
        title: string;
        category?: string | null;
        date?: string | null;
        time?: string | null;
        location?: string | null;
        address?: string | null;
    };
    team: ScheduledTeamMember[];
}

interface ScheduledTeamMember {
    id: number;
    name: string;
    role_category: string;
    role_name: string;
    scheduled_by_name?: string | null;
    response_status: 'pending' | 'accepted' | 'declined' | string;
}

interface UserMessage {
    id: number;
    title: string;
    body: string;
    sender_name?: string | null;
    created_at?: string | null;
    is_read: boolean;
    event: {
        id?: number | null;
        title: string;
        date?: string | null;
        time?: string | null;
    };
}

const emptyStats: DashboardStats = {
    active_events: 0,
    events_this_week: 0,
    today_check_ins: 0,
    attendance_rate: 0,
    volunteer_scheduled: 0,
    open_roles: 0,
    service_readiness: 0,
};

function buildPlanningTasks(stats: DashboardStats) {
    return [
        {
            title: 'Lengkapi role volunteer',
            detail:
                stats.open_roles > 0
                    ? `${stats.open_roles} role masih kosong di event mendatang.`
                    : 'Semua role event mendatang sudah terisi.',
            icon: stats.open_roles > 0 ? AlertCircle : CheckCircle2,
            tone: stats.open_roles > 0 ? 'text-amber-600' : 'text-emerald-600',
        },
        {
            title: 'Review kategori event',
            detail: 'Pastikan template role sudah sesuai departemen pelayanan.',
            icon: ClipboardList,
            tone: 'text-sky-600',
        },
        {
            title: 'Siapkan QR check-in',
            detail:
                stats.active_events > 0
                    ? 'QR event aktif siap digunakan untuk absensi jemaat.'
                    : 'Buat event baru sebelum membagikan QR check-in.',
            icon: QrCode,
            tone: 'text-emerald-600',
        },
    ];
}

const quickActions = [
    { title: 'Buat Event', href: '/events', icon: CalendarDays },
    { title: 'Scan QR', href: '/scan-qr', icon: QrCode },
    { title: 'Riwayat', href: '/attendance-history', icon: History },
    { title: 'Member', href: '/anggota', icon: Users },
];

function ProgressBar({ value }: { value: number }) {
    return (
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }}
            />
        </div>
    );
}

function formatEventDate(date: string) {
    if (!date || Number.isNaN(Date.parse(date))) {
        return '-';
    }

    return new Date(date).toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    });
}

function getResponseBadge(status: string) {
    if (status === 'accepted') {
        return {
            label: 'Diterima',
            className:
                'rounded-md border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300',
        };
    }

    if (status === 'declined') {
        return {
            label: 'Ditolak',
            className:
                'rounded-md border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300',
        };
    }

    return {
        label: 'Menunggu',
        className:
            'rounded-md border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300',
    };
}

function AdminMyScheduleCard({
    assignments,
    messages,
}: {
    assignments: UserAssignment[];
    messages: UserMessage[];
}) {
    const [activeTab, setActiveTab] = useState<'schedules' | 'messages'>('schedules');
    const [decliningAssignment, setDecliningAssignment] = useState<UserAssignment | null>(null);
    const [declineReason, setDeclineReason] = useState('');
    const [processingId, setProcessingId] = useState<number | null>(null);
    const pendingAssignments = assignments.filter((assignment) => assignment.response_status === 'pending').length;
    const unreadMessages = messages.filter((message) => !message.is_read).length;

    const formatShortDate = (date: string) => {
        if (!date || Number.isNaN(Date.parse(date))) {
            return '-';
        }

        return new Date(date).toLocaleDateString('id-ID', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric',
        });
    };

    const markMessageRead = (message: UserMessage) => {
        if (!message.is_read) {
            router.post(`/event-messages/${message.id}/read`, {}, { preserveScroll: true });
        }
    };

    const respondToAssignment = (assignment: UserAssignment, action: 'accept' | 'decline') => {
        setProcessingId(assignment.id);
        router.post(`/dashboard/volunteer-assignments/${assignment.id}/${action}`, action === 'decline' ? { reason: declineReason } : {}, {
            preserveScroll: true,
            onSuccess: () => {
                if (action === 'decline') {
                    setDecliningAssignment(null);
                    setDeclineReason('');
                }
            },
            onFinish: () => setProcessingId(null),
        });
    };

    return (
        <>
            <Card className="border-border/60 bg-card shadow-sm">
                <CardHeader className="border-b px-6 py-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <CardTitle className="text-lg">Jadwal Pelayanan Saya</CardTitle>
                            <p className="mt-1 text-xs text-muted-foreground">Penugasan pelayanan dan pesan event untuk akun Anda.</p>
                        </div>
                        <div className="flex rounded-xl bg-muted/70 p-1">
                            <button type="button" onClick={() => setActiveTab('schedules')} className={cn('rounded-lg px-3 py-2 text-xs font-semibold', activeTab === 'schedules' ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground')}>
                                Jadwal {pendingAssignments > 0 && <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">{pendingAssignments}</span>}
                            </button>
                            <button type="button" onClick={() => setActiveTab('messages')} className={cn('rounded-lg px-3 py-2 text-xs font-semibold', activeTab === 'messages' ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground')}>
                                Pesan {unreadMessages > 0 && <span className="ml-1 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{unreadMessages}</span>}
                            </button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-5">
                    {activeTab === 'messages' ? (
                        <div className="space-y-3">
                            {messages.length === 0 ? (
                                <div className="rounded-2xl border border-dashed p-7 text-center text-sm text-muted-foreground">Belum ada pesan untuk Anda.</div>
                            ) : (
                                messages.map((message) => (
                                    <button key={message.id} type="button" onClick={() => markMessageRead(message)} className={cn('w-full rounded-2xl border p-4 text-left transition hover:border-primary/30', message.is_read ? 'border-border/50 bg-background/60' : 'border-primary/25 bg-primary/5')}>
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-bold">{message.title}</p>
                                                <p className="mt-1 text-xs font-medium text-primary">{message.event.title}</p>
                                                <p className="mt-1 text-[11px] font-medium text-muted-foreground">Dari {message.sender_name || 'Admin'}{message.created_at ? ` · ${new Date(message.created_at).toLocaleString('id-ID')}` : ''}</p>
                                            </div>
                                            <Badge variant={message.is_read ? 'outline' : 'default'} className="shrink-0 text-[10px]">{message.is_read ? 'Dibaca' : 'Baru'}</Badge>
                                        </div>
                                        <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{message.body}</p>
                                    </button>
                                ))
                            )}
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {assignments.length === 0 ? (
                                <div className="rounded-2xl border border-dashed p-7 text-center text-sm text-muted-foreground">Belum ada jadwal pelayanan.</div>
                            ) : (
                                assignments.map((assignment) => {
                                    const badge = getResponseBadge(assignment.response_status);

                                    return (
                                        <div key={assignment.id} className="rounded-2xl border border-border/60 bg-background/60 p-4">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <h3 className="truncate text-sm font-bold">{assignment.event.title}</h3>
                                                    <p className="mt-1 text-xs font-medium text-primary">{assignment.role_name} · {assignment.role_category}</p><ScheduledBy name={assignment.scheduled_by_name} />
                                                    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
                                                        <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{formatShortDate(assignment.event.date ?? '')}</span>
                                                        <span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{assignment.event.time ?? '-'}</span>
                                                        <span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{assignment.event.location ?? '-'}</span>
                                                    </div>
                                                    {assignment.response_status === 'declined' && assignment.response_reason && (
                                                        <p className="mt-2 text-xs italic text-rose-600">Alasan: {assignment.response_reason}</p>
                                                    )}
                                                </div>
                                                <Badge variant="outline" className={badge.className}>{badge.label}</Badge>
                                            </div>
                                            {assignment.response_status === 'pending' && (
                                                <div className="mt-4 flex gap-2">
                                                    <Button size="sm" className="flex-1 gap-1.5" disabled={processingId === assignment.id} onClick={() => respondToAssignment(assignment, 'accept')}>
                                                        <CheckCircle2 className="h-4 w-4" />Terima
                                                    </Button>
                                                    <Button size="sm" variant="outline" className="flex-1 gap-1.5 text-rose-700" disabled={processingId === assignment.id} onClick={() => setDecliningAssignment(assignment)}>
                                                        <XCircle className="h-4 w-4" />Tolak
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>
            <Dialog open={!!decliningAssignment} onOpenChange={(open) => {
                if (!open) {
                    setDecliningAssignment(null);
                    setDeclineReason('');
                }
            }}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Tolak jadwal pelayanan</DialogTitle>
                        <DialogDescription>Berikan alasan singkat agar admin dapat mengatur ulang jadwal.</DialogDescription>
                    </DialogHeader>
                    <textarea value={declineReason} onChange={(event) => setDeclineReason(event.target.value)} rows={4} placeholder="Tulis alasan penolakan..." className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => setDecliningAssignment(null)}>Batal</Button>
                        <Button type="button" variant="destructive" disabled={!declineReason.trim() || processingId === decliningAssignment?.id} onClick={() => decliningAssignment && respondToAssignment(decliningAssignment, 'decline')}>Kirim Penolakan</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
        return `${hours}j ${minutes}m`;
    }

    if (minutes > 0) {
        return `${minutes}m ${secs}d`;
    }

    return `${secs}d`;
}

function getTotalRundownDuration(segments: RundownSegment[]): number {
    return segments.reduce((total, segment) => {
        const segmentDuration = segment.items.reduce((itemTotal, item) => itemTotal + (item.duration_seconds || 0), 0);

        return total + segmentDuration;
    }, 0);
}

const SearchableSelect = ({
    value,
    onSelect,
    external_members = [],
    placeholder = 'Pilih Jemaat...',
}: {
    value: string;
    onSelect: (val: string) => void;
    external_members: ExternalMember[];
    placeholder?: string;
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [isOpen, setIsOpen] = useState(false);

    const filteredMembers = useMemo(() => {
        const list = Array.isArray(external_members) ? external_members : [];

        if (!searchTerm) {
            return list.slice(0, 50);
        }

        return list
            .filter((m) =>
                m.name?.toLowerCase().includes(searchTerm.toLowerCase()),
            )
            .slice(0, 50);
    }, [searchTerm, external_members]);

    const selectedMember = Array.isArray(external_members)
        ? external_members.find((m) => m.id === value)
        : null;

    return (
        <div className="relative w-full">
            <Button
                type="button"
                variant="outline"
                className="h-9 w-full justify-between bg-background text-xs font-normal"
                onClick={() => setIsOpen(!isOpen)}
            >
                <span className="truncate">
                    {selectedMember ? selectedMember.name : placeholder}
                </span>
                <ChevronDown className="h-3 w-3 shrink-0 opacity-50" />
            </Button>

            {isOpen && (
                <div className="absolute z-50 mt-1 w-full animate-in rounded-md border bg-popover text-popover-foreground shadow-md fade-in-0 outline-none zoom-in-95">
                    <div className="flex h-9 items-center border-b px-3">
                        <Search className="mr-2 h-3 w-3 shrink-0 opacity-50" />
                        <input
                            className="flex w-full rounded-md bg-transparent py-2 text-xs outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
                            placeholder="Cari nama..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            autoFocus
                        />
                        {searchTerm && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-4 w-4"
                                onClick={() => setSearchTerm('')}
                            >
                                <X className="h-2 w-2" />
                            </Button>
                        )}
                    </div>
                    <div className="max-h-60 overflow-y-auto p-1 text-left">
                        {filteredMembers.map((member) => (
                            <div
                                key={member.id}
                                className={`relative flex w-full cursor-default items-center rounded-sm px-2 py-1.5 text-xs outline-none select-none hover:bg-accent hover:text-accent-foreground ${value === member.id ? 'bg-accent' : ''}`}
                                onClick={() => {
                                    onSelect(member.id);
                                    setIsOpen(false);
                                }}
                            >
                                {member.name}
                            </div>
                        ))}
                        {filteredMembers.length === 0 && (
                            <div className="py-6 text-center text-xs text-muted-foreground">
                                Tidak ditemukan.
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

function LegacyUserDashboard({
    assignments,
    messages,
    upcomingServices,
}: {
    assignments: UserAssignment[];
    messages: UserMessage[];
    upcomingServices: UpcomingService[];
}) {
    const [decliningAssignment, setDecliningAssignment] =
        useState<UserAssignment | null>(null);
    const [declineReason, setDeclineReason] = useState('');
    const [processingId, setProcessingId] = useState<number | null>(null);
    const [activeUserTab, setActiveUserTab] = useState<'schedules' | 'messages'>('schedules');
    const pendingAssignments = assignments.filter(
        (assignment) => assignment.response_status === 'pending',
    ).length;
    const unreadMessages = messages.filter((message) => !message.is_read).length;
    const notificationCount = pendingAssignments + unreadMessages;

    const markMessageRead = (message: UserMessage) => {
        if (message.is_read) {
            return;
        }

        router.post(`/event-messages/${message.id}/read`, {}, {
            preserveScroll: true,
        });
    };

    const acceptAssignment = (assignment: UserAssignment) => {
        setProcessingId(assignment.id);
        router.post(
            `/dashboard/volunteer-assignments/${assignment.id}/accept`,
            {},
            {
                preserveScroll: true,
                onFinish: () => setProcessingId(null),
            },
        );
    };

    const submitDecline = () => {
        if (!decliningAssignment) {
            return;
        }

        setProcessingId(decliningAssignment.id);
        router.post(
            `/dashboard/volunteer-assignments/${decliningAssignment.id}/decline`,
            { reason: declineReason },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setDecliningAssignment(null);
                    setDeclineReason('');
                },
                onFinish: () => setProcessingId(null),
            },
        );
    };

    return (
        <>
            <Head title="Dashboard" />

            <div className="flex flex-col gap-6 p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                    <Badge
                        variant="outline"
                        className="mb-2 gap-1.5 rounded-md px-2 py-1 text-[10px] font-bold tracking-widest uppercase"
                    >
                        <CalendarDays className="h-3 w-3 text-primary" />
                        Jadwal Pelayanan Saya
                    </Badge>
                    <h1 className="text-[1.75rem] font-bold tracking-tight text-foreground">
                        Dashboard
                    </h1>
                    <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                        Lihat jadwal pelayananmu, respons penugasan, dan siapa
                        saja tim yang melayani di event yang sama.
                    </p>
                    </div>
                    <div className="flex w-fit items-center gap-3 rounded-xl border border-primary/15 bg-primary/5 px-4 py-3">
                        <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <Bell className="h-5 w-5" />
                            {notificationCount > 0 && (
                                <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                                    {notificationCount > 99 ? '99+' : notificationCount}
                                </span>
                            )}
                        </div>
                        <div>
                            <p className="text-xs font-bold text-foreground">Notifikasi</p>
                            <p className="text-[11px] text-muted-foreground">
                                {notificationCount > 0
                                    ? `${pendingAssignments} penjadwalan, ${unreadMessages} pesan belum dibaca`
                                    : 'Tidak ada notifikasi baru'}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4 text-left">
                        <Link href="/event-calendar">
                            <CalendarDays className="h-5 w-5 shrink-0 text-primary" />
                            <span><strong className="block text-sm">Event Mendatang</strong><small className="text-xs text-muted-foreground">Lihat semua kegiatan</small></span>
                        </Link>
                    </Button>
                    <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4 text-left">
                        <Link href="/my/attendance-history">
                            <History className="h-5 w-5 shrink-0 text-primary" />
                            <span><strong className="block text-sm">Riwayat Absensi</strong><small className="text-xs text-muted-foreground">Cek kehadiran saya</small></span>
                        </Link>
                    </Button>
                    <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4 text-left">
                        <Link href="/my/scan">
                            <QrCode className="h-5 w-5 shrink-0 text-primary" />
                            <span><strong className="block text-sm">Absensi Mandiri</strong><small className="text-xs text-muted-foreground">Scan QR event</small></span>
                        </Link>
                    </Button>
                    <Button asChild variant="outline" className="h-auto justify-start gap-3 p-4 text-left">
                        <Link href="/settings/profile">
                            <Users className="h-5 w-5 shrink-0 text-primary" />
                            <span><strong className="block text-sm">Profil Saya</strong><small className="text-xs text-muted-foreground">Kelola akun</small></span>
                        </Link>
                    </Button>
                </div>

                <section className="space-y-4">
                    <div className="flex items-center justify-between gap-4">
                        <div>
                            <h2 className="text-lg font-bold text-foreground">Event Mendatang</h2>
                            <p className="text-sm text-muted-foreground">Kegiatan yang dapat Anda ikuti atau layani.</p>
                        </div>
                        <Button asChild variant="ghost" size="sm" className="shrink-0 gap-1">
                            <Link href="/event-calendar">Lihat kalender <ChevronRight className="h-4 w-4" /></Link>
                        </Button>
                    </div>
                    {upcomingServices.length === 0 ? (
                        <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">Belum ada event mendatang.</CardContent></Card>
                    ) : (
                        <div className="grid gap-4 md:grid-cols-3">
                            {upcomingServices.map((event) => (
                                <Card key={event.id} className="border-border/60 bg-card shadow-sm">
                                    <CardContent className="space-y-3 p-5">
                                        <Badge variant="secondary" className="rounded-md">{event.category}</Badge>
                                        <h3 className="line-clamp-2 font-semibold text-foreground">{event.title}</h3>
                                        <div className="space-y-1.5 text-xs text-muted-foreground">
                                            <p className="flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5" />{formatEventDate(event.date)}</p>
                                            <p className="flex items-center gap-2"><Clock className="h-3.5 w-3.5" />{event.time}</p>
                                            <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5" />{event.location}</p>
                                        </div>
                                        <Button asChild size="sm" variant="outline" className="w-full">
                                            <Link href="/event-calendar">Lihat di kalender</Link>
                                        </Button>
                                    </CardContent>
                                </Card>
                            ))}
                        </div>
                    )}
                </section>

                <div className="flex w-full gap-1 overflow-x-auto rounded-xl border border-border/50 bg-card/70 p-1 sm:w-fit">
                    <button
                        type="button"
                        onClick={() => setActiveUserTab('schedules')}
                        className={cn('flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold', activeUserTab === 'schedules' ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground')}
                    >
                        <CalendarDays className="h-4 w-4" />
                        Jadwal Saya
                        {pendingAssignments > 0 && <Badge variant="secondary" className="h-5 min-w-5 px-1 text-[10px]">{pendingAssignments}</Badge>}
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveUserTab('messages')}
                        className={cn('flex shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold', activeUserTab === 'messages' ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground')}
                    >
                        <MessageSquare className="h-4 w-4" />
                        Pesan
                        {unreadMessages > 0 && <Badge variant="secondary" className="h-5 min-w-5 px-1 text-[10px]">{unreadMessages}</Badge>}
                    </button>
                </div>

                {activeUserTab === 'messages' ? (
                    <div className="grid gap-4">
                        {messages.length === 0 ? (
                            <Card className="border bg-card shadow-sm">
                                <CardContent className="flex min-h-[280px] flex-col items-center justify-center p-8 text-center">
                                    <MessageSquare className="h-12 w-12 text-muted-foreground/30" />
                                    <h2 className="mt-4 text-lg font-semibold text-foreground">Belum ada pesan</h2>
                                    <p className="mt-2 text-sm text-muted-foreground">Pesan dari admin untuk event pelayananmu akan muncul di sini.</p>
                                </CardContent>
                            </Card>
                        ) : (
                            messages.map((message) => (
                                <Card
                                    key={message.id}
                                    onClick={() => markMessageRead(message)}
                                    className={cn(
                                        'cursor-pointer border bg-card shadow-sm transition-colors',
                                        message.is_read ? 'opacity-70' : 'border-primary/40 bg-primary/5',
                                    )}
                                >
                                    <CardHeader className="border-b px-6 py-5">
                                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                            <div>
                                                <CardTitle className="text-lg">{message.title}</CardTitle>
                                                <p className="mt-1 text-xs font-semibold text-primary">{message.event.title}</p>
                                            </div>
                                            <Badge variant={message.is_read ? 'outline' : 'default'} className="w-fit text-[10px]">
                                                {message.is_read ? 'Sudah dibaca' : 'Belum dibaca'}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            {message.created_at ? new Date(message.created_at).toLocaleDateString('id-ID') : '-'}
                                        </p>
                                    </CardHeader>
                                    <CardContent className="p-6">
                                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{message.body}</p>
                                    </CardContent>
                                </Card>
                            ))
                        )}
                    </div>
                ) : assignments.length === 0 ? (
                    <Card className="border bg-card shadow-sm">
                        <CardContent className="flex min-h-[360px] flex-col items-center justify-center p-8 text-center">
                            <CalendarDays className="h-12 w-12 text-muted-foreground/40" />
                            <h2 className="mt-4 text-lg font-semibold text-foreground">
                                Belum ada jadwal pelayanan
                            </h2>
                            <p className="mt-2 max-w-md text-sm text-muted-foreground">
                                Jika kamu dijadwalkan menjadi volunteer di event
                                mendatang, detailnya akan muncul di dashboard
                                ini.
                            </p>
                            <Button asChild className="mt-6 gap-2">
                                <Link href="/my/scan">
                                    <QrCode className="h-4 w-4" />
                                    Absensi Mandiri
                                </Link>
                            </Button>
                        </CardContent>
                    </Card>
                ) : (
                    <div className="grid gap-6">
                        {assignments.map((assignment) => {
                            const badge = getResponseBadge(
                                assignment.response_status,
                            );

                            return (
                                <Collapsible key={assignment.id}>
                                    <Card className="overflow-hidden border bg-card shadow-sm">
                                        <CardHeader className="border-b px-6 py-5">
                                            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                                                <div className="flex flex-1 items-start gap-3">
                                                    <CollapsibleTrigger asChild>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="mt-1 h-8 w-8 shrink-0"
                                                        >
                                                            <ChevronDown className="h-4 w-4 transition-transform duration-200 [[data-state=open]_&]:rotate-180" />
                                                        </Button>
                                                    </CollapsibleTrigger>

                                                    <div>
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <CardTitle className="text-xl">
                                                                {
                                                                    assignment
                                                                        .event
                                                                        .title
                                                                }
                                                            </CardTitle>
                                                            <Badge
                                                                variant="outline"
                                                                className={
                                                                    badge.className
                                                                }
                                                            >
                                                                {badge.label}
                                                            </Badge>
                                                        </div>
                                                        <p className="mt-1 text-sm font-medium text-primary">
                                                            {assignment.role_name}{' '}
                                                            <span className="text-muted-foreground/60">
                                                                di
                                                            </span>{' '}
                                                            {assignment.role_category}
                                                        </p>
                                                        <ScheduledBy name={assignment.scheduled_by_name} />
                                                        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                                                            <span className="flex items-center gap-1.5">
                                                                <CalendarDays className="h-4 w-4" />
                                                                {formatEventDate(
                                                                    assignment
                                                                        .event
                                                                        .date ??
                                                                    '',
                                                                )}
                                                            </span>
                                                            <span className="flex items-center gap-1.5">
                                                                <Clock className="h-4 w-4" />
                                                                {assignment
                                                                    .event
                                                                    .time ??
                                                                    '-'}
                                                            </span>
                                                            <span className="flex items-center gap-1.5">
                                                                <MapPin className="h-4 w-4" />
                                                                {assignment
                                                                    .event
                                                                    .location ??
                                                                    '-'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </div>

                                                {assignment.response_status !==
                                                    'accepted' &&
                                                    assignment.response_status !==
                                                    'declined' && (
                                                        <div className="flex flex-wrap gap-2 lg:mt-1">
                                                            <Button
                                                                className="h-9 gap-2 px-4"
                                                                disabled={
                                                                    processingId ===
                                                                    assignment.id
                                                                }
                                                                onClick={() =>
                                                                    acceptAssignment(
                                                                        assignment,
                                                                    )
                                                                }
                                                            >
                                                                <CheckCircle2 className="h-4 w-4" />
                                                                Terima
                                                            </Button>
                                                            <Button
                                                                variant="outline"
                                                                className="h-9 gap-2 border-rose-200 px-4 text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/30"
                                                                disabled={
                                                                    processingId ===
                                                                    assignment.id
                                                                }
                                                                onClick={() =>
                                                                    setDecliningAssignment(
                                                                        assignment,
                                                                    )
                                                                }
                                                            >
                                                                <XCircle className="h-4 w-4" />
                                                                Tolak
                                                            </Button>
                                                        </div>
                                                    )}
                                            </div>
                                        </CardHeader>

                                        <CollapsibleContent>
                                            <CardContent className="grid gap-6 p-6 xl:grid-cols-[320px_1fr]">
                                                <div className="rounded-lg border bg-muted/20 p-4">
                                                    <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
                                                        Penugasan Kamu
                                                    </p>
                                                    <p className="mt-3 text-lg font-semibold text-foreground">
                                                        {assignment.role_name}
                                                    </p>
                                                    <p className="text-sm text-muted-foreground">
                                                        {
                                                            assignment.role_category
                                                        }
                                                    </p>
                                                        <ScheduledBy name={assignment.scheduled_by_name} />

                                                    {assignment.response_status ===
                                                        'declined' &&
                                                        assignment.response_reason && (
                                                            <div className="mt-4 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                                                                <p className="font-semibold">
                                                                    Alasan
                                                                    penolakan
                                                                </p>
                                                                <p className="mt-1">
                                                                    {
                                                                        assignment.response_reason
                                                                    }
                                                                </p>
                                                            </div>
                                                        )}
                                                </div>

                                                <div>
                                                    <div className="mb-3 flex items-center justify-between gap-4">
                                                        <div>
                                                            <h3 className="font-semibold text-foreground">
                                                                Tim yang
                                                                Dijadwalkan
                                                            </h3>
                                                            <p className="text-sm text-muted-foreground">
                                                                Semua volunteer
                                                                di event ini.
                                                            </p>
                                                        </div>
                                                        <Badge
                                                            variant="secondary"
                                                            className="rounded-md"
                                                        >
                                                            {
                                                                assignment.team
                                                                    .length
                                                            }{' '}
                                                            orang
                                                        </Badge>
                                                    </div>

                                                    <div className="overflow-hidden rounded-lg border">
                                                        <div className="divide-y divide-border/60">
                                                            {assignment.team.map(
                                                                (member) => {
                                                                    const memberBadge =
                                                                        getResponseBadge(
                                                                            member.response_status,
                                                                        );

                                                                    return (
                                                                        <div
                                                                            key={
                                                                                member.id
                                                                            }
                                                                            className="grid gap-3 p-4 sm:grid-cols-[1fr_180px_110px] sm:items-center"
                                                                        >
                                                                            <div className="flex items-center gap-3">
                                                                                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                                                                                    {member.name
                                                                                        .slice(
                                                                                            0,
                                                                                            2,
                                                                                        )
                                                                                        .toUpperCase()}
                                                                                </div>
                                                                                <div>
                                                                                    <p className="text-sm font-semibold text-foreground">
                                                                                        {
                                                                                            member.name
                                                                                        }
                                                                                    </p>
                                                                                    <p className="text-xs text-muted-foreground">
                                                                                        {
                                                                                            member.role_category
                                                                                        }
                                                                                    </p>
                                                                                </div>
                                                                            </div>
                                                                            <p className="text-sm font-medium text-foreground">
                                                                                {
                                                                                    member.role_name
                                                                                }
                                                                            </p>
                                                        <ScheduledBy name={member.scheduled_by_name} />
                                                                            <Badge
                                                                                variant="outline"
                                                                                className={
                                                                                    memberBadge.className
                                                                                }
                                                                            >
                                                                                {
                                                                                    memberBadge.label
                                                                                }
                                                                            </Badge>
                                                                        </div>
                                                                    );
                                                                },
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </CardContent>
                                        </CollapsibleContent>
                                    </Card>
                                </Collapsible>
                            );
                        })}
                    </div>
                )}
            </div>

            <Dialog
                open={!!decliningAssignment}
                onOpenChange={(open) => {
                    if (!open) {
                        setDecliningAssignment(null);
                        setDeclineReason('');
                    }
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Tolak Jadwal Pelayanan</DialogTitle>
                        <DialogDescription>
                            Berikan alasan singkat agar admin bisa mengatur
                            ulang tim pelayanan.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                        <label
                            htmlFor="decline-reason"
                            className="text-sm font-medium text-foreground"
                        >
                            Alasan
                        </label>
                        <textarea
                            id="decline-reason"
                            value={declineReason}
                            onChange={(event) =>
                                setDeclineReason(event.target.value)
                            }
                            rows={5}
                            className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                            placeholder="Contoh: Saya sedang bertugas di luar kota pada tanggal tersebut."
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                                setDecliningAssignment(null);
                                setDeclineReason('');
                            }}
                        >
                            Batal
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={
                                !declineReason.trim() ||
                                (decliningAssignment
                                    ? processingId === decliningAssignment.id
                                    : false)
                            }
                            onClick={submitDecline}
                        >
                            Kirim Penolakan
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

function UserDashboard({
    assignments,
    messages,
    upcomingServices,
    articles,
}: {
    assignments: UserAssignment[];
    messages: UserMessage[];
    upcomingServices: UpcomingService[];
    articles?: FeaturedArticle[];
}) {
    const [activeTab, setActiveTab] = useState<'schedules' | 'messages'>('schedules');
    const [decliningAssignment, setDecliningAssignment] = useState<UserAssignment | null>(null);
    const [declineReason, setDeclineReason] = useState('');
    const [processingId, setProcessingId] = useState<number | null>(null);
    const pendingAssignments = assignments.filter((assignment) => assignment.response_status === 'pending').length;
    const unreadMessages = messages.filter((message) => !message.is_read).length;
    const { auth } = usePage().props as { auth?: { user?: { name?: string; member_id?: string | number | null; avatar?: string | null } } };
    const userName = auth?.user?.name?.split(' ')[0] || 'Jemaat';
    const avatarUrl = auth?.user?.avatar;

    const formatUserDate = (date: string) => {
        if (!date || Number.isNaN(Date.parse(date))) {
return '-';
}

        return new Date(date).toLocaleDateString('id-ID', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
        });
    };

    const markMessageRead = (message: UserMessage) => {
        if (!message.is_read) {
            router.post(`/event-messages/${message.id}/read`, {}, { preserveScroll: true });
        }
    };

    const respondToAssignment = (assignment: UserAssignment, action: 'accept' | 'decline') => {
        setProcessingId(assignment.id);
        router.post(`/dashboard/volunteer-assignments/${assignment.id}/${action}`, action === 'decline' ? { reason: declineReason } : {}, {
            preserveScroll: true,
            onSuccess: () => {
                if (action === 'decline') {
                    setDecliningAssignment(null);
                    setDeclineReason('');
                }
            },
            onFinish: () => setProcessingId(null),
        });
    };

    return (
        <>
            <Head title="Beranda" />
            <div className="min-h-screen bg-[linear-gradient(180deg,#f0f7f5_0%,#f7f7f5_34%,#f4f2ef_100%)] px-4 py-4 sm:px-6 sm:py-7 lg:px-10 lg:py-10 dark:bg-[linear-gradient(180deg,#102524_0%,#141416_34%,#141416_100%)]">
                <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 sm:gap-7">
                    <section className="relative overflow-hidden rounded-[28px] bg-[#103d3b] px-5 py-6 text-white shadow-xl shadow-[#103d3b]/15 sm:px-8 sm:py-8">
                        <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full border-[18px] border-teal-300/10" />
                        <div className="pointer-events-none absolute -bottom-20 right-24 h-40 w-40 rounded-full border-[12px] border-amber-200/10" />
                        <div className="relative flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-semibold tracking-[0.18em] text-teal-200 uppercase">Beranda Jemaat</p>
                                <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Halo, {userName}</h1>
                                <p className="mt-2 max-w-md text-sm leading-relaxed text-teal-50/75">Temukan kegiatan, cek jadwal pelayanan, dan pastikan kehadiranmu tercatat.</p>
                            </div>
                            <Link href="/settings/profile" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-lg font-bold text-white transition hover:bg-white/20" aria-label="Buka profil">
                                <Avatar className="h-10 w-10 rounded-xl">
                                    <AvatarImage src={avatarUrl ?? undefined} alt={`Foto ${userName}`} className="object-cover" />
                                    <AvatarFallback className="rounded-xl bg-teal-300 text-[#103d3b]">{userName.slice(0, 1).toUpperCase()}</AvatarFallback>
                                </Avatar>
                            </Link>
                        </div>
                        <Button asChild className="relative mt-6 h-12 w-full justify-between rounded-2xl bg-teal-300 px-4 font-bold text-[#103d3b] shadow-lg shadow-black/10 hover:bg-teal-200 sm:w-auto sm:min-w-56">
                            <Link href="/my/scan"><span className="flex items-center gap-2"><QrCode className="h-5 w-5" />Absensi Mandiri</span><ChevronRight className="h-4 w-4" /></Link>
                        </Button>
                    </section>

                    <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {[
                            { label: 'Event', detail: `${upcomingServices.length} mendatang`, href: '/event-calendar', icon: CalendarDays, tone: 'text-sky-700 bg-sky-50 dark:bg-sky-950/30 dark:text-sky-300' },
                            { label: 'Jadwal', detail: `${assignments.length} penugasan`, href: '#jadwal', icon: ClipboardList, tone: 'text-amber-700 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-300' },
                            { label: 'Riwayat', detail: 'Kehadiran saya', href: '/my/attendance-history', icon: History, tone: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/30 dark:text-emerald-300' },
                            { label: 'Pesan', detail: unreadMessages ? `${unreadMessages} belum dibaca` : 'Semua terbaca', href: '#pesan', icon: MessageSquare, tone: 'text-rose-700 bg-rose-50 dark:bg-rose-950/30 dark:text-rose-300' },
                        ].map((action) => {
                            const Icon = action.icon;

                            return <Link key={action.label} href={action.href} onClick={() => action.href === '#pesan' && setActiveTab('messages')} className="group rounded-2xl border border-black/5 bg-white/80 p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-white/10 dark:bg-card/80 sm:p-4"><span className={`flex h-9 w-9 items-center justify-center rounded-xl ${action.tone}`}><Icon className="h-4 w-4" /></span><strong className="mt-3 block text-sm text-foreground">{action.label}</strong><span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{action.detail}</span></Link>;
                        })}
                    </section>

                    <section className="space-y-3"><div className="flex items-end justify-between gap-4"><div><p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">Ruang inspirasi</p><h2 className="mt-1 text-xl font-bold tracking-tight">Artikel terbaru</h2></div><Button asChild variant="ghost" size="sm" className="gap-1 text-primary"><Link href="/articles">Lihat semua<ChevronRight className="h-4 w-4" /></Link></Button></div>{articles && articles.length > 0 ? <div className="flex snap-x gap-3 overflow-x-auto pb-3 sm:gap-4 lg:grid lg:grid-cols-4 lg:overflow-visible lg:pb-0">{articles.map((article) => <Link key={article.id} href={`/articles/${article.id}`} className="group relative min-h-[220px] min-w-[82%] snap-start overflow-hidden rounded-3xl bg-slate-950 text-white shadow-lg shadow-slate-950/10 sm:min-w-[45%] lg:min-w-0">{article.image_path && <img src={article.image_path} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />}<div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(2,6,23,0.05)_15%,rgba(2,6,23,0.9)_100%)]" /><div className="relative flex min-h-[220px] flex-col justify-end p-5"><p className="text-[10px] font-bold tracking-[0.16em] text-teal-200 uppercase">Artikel</p><h3 className="mt-2 line-clamp-2 text-lg font-black tracking-tight">{article.title}</h3><p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-200">{article.excerpt || 'Baca artikel selengkapnya.'}</p><span className="mt-4 flex items-center gap-1 text-xs font-bold text-white">Baca artikel <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" /></span></div></Link>)}</div> : <Link href="/articles" className="flex min-h-[160px] items-center justify-center rounded-3xl border border-dashed bg-white/70 p-6 text-sm text-muted-foreground shadow-sm dark:bg-card/70">Belum ada artikel yang diterbitkan. Buka ruang artikel.</Link>}</section>

                    <section className="space-y-3">
                        <div className="flex items-end justify-between gap-4"><div><p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">Agenda</p><h2 className="mt-1 text-xl font-bold tracking-tight">Event mendatang</h2></div><Button asChild variant="ghost" size="sm" className="gap-1 text-primary"><Link href="/event-calendar">Lihat kalender<ChevronRight className="h-4 w-4" /></Link></Button></div>
                        {upcomingServices.length === 0 ? <Card><CardContent className="p-5 text-sm text-muted-foreground">Belum ada event mendatang.</CardContent></Card> : <div className="flex snap-x gap-3 overflow-x-auto pb-2 sm:grid sm:grid-cols-3 sm:overflow-visible">{upcomingServices.map((event) => <Card key={event.id} className="min-w-[82%] snap-start border-0 bg-white/90 shadow-sm dark:bg-card sm:min-w-0"><CardContent className="p-4"><div className="flex items-start justify-between gap-3"><div><Badge variant="secondary" className="rounded-md text-[10px]">{event.category}</Badge><h3 className="mt-3 line-clamp-2 font-semibold">{event.title}</h3></div><span className="rounded-xl bg-primary/10 p-2 text-primary"><CalendarDays className="h-4 w-4" /></span></div><div className="mt-4 space-y-2 text-xs text-muted-foreground"><p className="flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5" />{formatUserDate(event.date)}</p><p className="flex items-center gap-2"><Clock className="h-3.5 w-3.5" />{event.time}</p><p className="flex items-center gap-2 truncate"><MapPin className="h-3.5 w-3.5 shrink-0" />{event.location}</p></div></CardContent></Card>)}</div>}
                    </section>

                    <section id="jadwal" className="scroll-mt-4 rounded-3xl border border-black/5 bg-white/75 p-4 shadow-sm dark:border-white/10 dark:bg-card/70 sm:p-6">
                        <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Aktivitas saya</h2><p className="mt-1 text-xs text-muted-foreground">Jadwal pelayanan dan komunikasi event.</p></div><div className="flex rounded-xl bg-muted/70 p-1"><button type="button" onClick={() => setActiveTab('schedules')} className={cn('rounded-lg px-3 py-2 text-xs font-semibold', activeTab === 'schedules' ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground')}>Jadwal {pendingAssignments > 0 && <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-700">{pendingAssignments}</span>}</button><button type="button" onClick={() => setActiveTab('messages')} className={cn('rounded-lg px-3 py-2 text-xs font-semibold', activeTab === 'messages' ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground')}>Pesan {unreadMessages > 0 && <span className="ml-1 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] text-rose-700">{unreadMessages}</span>}</button></div></div>
                        {activeTab === 'messages' ? <div id="pesan" className="mt-5 space-y-3 scroll-mt-4">{messages.length === 0 ? <div className="rounded-2xl border border-dashed p-7 text-center text-sm text-muted-foreground"><MessageSquare className="mx-auto mb-2 h-7 w-7 opacity-40" />Belum ada pesan untukmu.</div> : messages.map((message) => <button type="button" key={message.id} onClick={() => markMessageRead(message)} className={cn('w-full rounded-2xl border p-4 text-left transition hover:border-primary/30', message.is_read ? 'border-border/50 bg-background/60' : 'border-primary/25 bg-primary/5')}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-bold">{message.title}</p><p className="mt-1 text-xs font-medium text-primary">{message.event.title}</p><p className="mt-1 text-[11px] font-medium text-muted-foreground">Dari {message.sender_name || 'Admin'}{message.created_at ? ` · ${new Date(message.created_at).toLocaleString('id-ID')}` : ''}</p></div><Badge variant={message.is_read ? 'outline' : 'default'} className="shrink-0 text-[10px]">{message.is_read ? 'Dibaca' : 'Baru'}</Badge></div><p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{message.body}</p></button>)}</div> : <div className="mt-5 space-y-3">{assignments.length === 0 ? <div className="rounded-2xl border border-dashed p-7 text-center text-sm text-muted-foreground"><CalendarDays className="mx-auto mb-2 h-7 w-7 opacity-40" />Belum ada jadwal pelayanan.</div> : assignments.map((assignment) => {
 const badge = getResponseBadge(assignment.response_status);

 return <div key={assignment.id} className="rounded-2xl border border-border/60 bg-background/60 p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="truncate text-sm font-bold">{assignment.event.title}</h3><p className="mt-1 text-xs font-medium text-primary">{assignment.role_name} · {assignment.role_category}</p><ScheduledBy name={assignment.scheduled_by_name} /><div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{formatUserDate(assignment.event.date ?? '')}</span><span className="flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" />{assignment.event.time ?? '-'}</span><span className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{assignment.event.location ?? '-'}</span></div></div><Badge variant="outline" className={badge.className}>{badge.label}</Badge></div>{assignment.response_status === 'pending' && <div className="mt-4 flex gap-2"><Button size="sm" className="flex-1 gap-1.5" disabled={processingId === assignment.id} onClick={() => respondToAssignment(assignment, 'accept')}><CheckCircle2 className="h-4 w-4" />Terima</Button><Button size="sm" variant="outline" className="flex-1 gap-1.5 text-rose-700" disabled={processingId === assignment.id} onClick={() => setDecliningAssignment(assignment)}><XCircle className="h-4 w-4" />Tolak</Button></div>}</div>; 
})}</div>}
                    </section>
                </div>
            </div>
            <Dialog open={!!decliningAssignment} onOpenChange={(open) => {
 if (!open) {
 setDecliningAssignment(null); setDeclineReason(''); 
} 
}}><DialogContent><DialogHeader><DialogTitle>Tolak jadwal pelayanan</DialogTitle><DialogDescription>Berikan alasan singkat agar admin dapat mengatur ulang jadwal.</DialogDescription></DialogHeader><textarea value={declineReason} onChange={(event) => setDeclineReason(event.target.value)} rows={4} placeholder="Tulis alasan penolakan..." className="w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" /><DialogFooter><Button type="button" variant="outline" onClick={() => setDecliningAssignment(null)}>Batal</Button><Button type="button" variant="destructive" disabled={!declineReason.trim() || processingId === decliningAssignment?.id} onClick={() => decliningAssignment && respondToAssignment(decliningAssignment, 'decline')}>Kirim Penolakan</Button></DialogFooter></DialogContent></Dialog>
        </>
    );
}

export default function Dashboard({
    dashboard,
}: {
    dashboard?: DashboardData;
}) {
    const { auth } = usePage().props as {
        auth?: { user?: { role?: string; member_id?: string | number | null } };
    };
    const userRole = auth?.user?.role ?? 'jemaat';
    const authMemberId = auth?.user?.member_id
        ? String(auth.user.member_id)
        : null;
    const stats = dashboard?.stats ?? emptyStats;
    const upcomingServices = dashboard?.upcoming_services ?? [];
    const adminAssignments = dashboard?.admin_assignments ?? [];
    const externalMembers = dashboard?.external_members ?? [];
    const readinessItems = dashboard?.readiness_items ?? [];
    const liveCheckIns = dashboard?.live_check_ins ?? [];
    const userAssignments = dashboard?.user_assignments ?? [];
    const userMessages = dashboard?.user_messages ?? [];
    const planningTasks = buildPlanningTasks(stats);
    const [processingId, setProcessingId] = useState<number | null>(null);
    const [replacingAssignment, setReplacingAssignment] = useState<AdminAssignment | null>(null);
    const [activeTab, setActiveTab] = useState<'overview' | 'schedules' | 'rundown' | 'activity'>('overview');
    const [selectedNewMember, setSelectedNewMember] = useState<string>('');
    const [selectedRundownEventId, setSelectedRundownEventId] = useState<number | null>(
        upcomingServices.length > 0 ? upcomingServices[0].id : null
    );
    const [selectedSong, setSelectedSong] = useState<Song | null>(null);

    const formatEventDate = (dateString: string) => {
        if (!dateString) {
return '';
}

        try {
            return format(new Date(dateString), 'EEEE, d MMMM yyyy', { locale: id });
        } catch (e) {
            return dateString;
        }
    };

    const formatTime = (timeString: string) => {
        if (!timeString) {
return '';
}

        return timeString.substring(0, 5);
    };

    const formatDuration = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;

        if (h > 0) {
return `${h}j ${m}m`;
}

        if (m > 0) {
return `${m}m ${s}s`;
}

        return `${s}s`;
    };

    const selectedRundownEvent = useMemo(() =>
        upcomingServices.find(e => e.id === selectedRundownEventId),
        [selectedRundownEventId, upcomingServices]);

    const handleReplaceVolunteer = () => {
        if (!replacingAssignment || !selectedNewMember) {
return;
}

        setProcessingId(replacingAssignment.id);
        router.post(`/dashboard/volunteer-assignments/${replacingAssignment.id}/replace`, {
            member_id: selectedNewMember
        }, {
            onSuccess: () => {
                setReplacingAssignment(null);
                setSelectedNewMember('');
                setProcessingId(null);
            },
            onError: () => setProcessingId(null)
        });
    };

    const serviceStats = [
        {
            title: 'Event Aktif',
            value: String(stats.active_events),
            detail: `${stats.events_this_week} berlangsung minggu ini`,
            icon: CalendarDays,
            tone: 'bg-sky-50 text-sky-700 border-sky-100 dark:bg-sky-950/30 dark:text-sky-300 dark:border-sky-900',
        },
        {
            title: 'Check-in Hari Ini',
            value: String(stats.today_check_ins),
            detail: `${stats.attendance_rate}% dari target hadir`,
            icon: QrCode,
            tone: 'bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900',
        },
        {
            title: 'Volunteer Terjadwal',
            value: String(stats.volunteer_scheduled),
            detail: `${stats.open_roles} posisi belum terisi`,
            icon: Users,
            tone: 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-900',
        },
        {
            title: 'Kesiapan Layanan',
            value: `${stats.service_readiness}%`,
            detail: 'Berdasarkan template role event',
            icon: ShieldCheck,
            tone: 'bg-violet-50 text-violet-700 border-violet-100 dark:bg-violet-950/30 dark:text-violet-300 dark:border-violet-900',
        },
    ];

    if (!['admin', 'superadmin'].includes(userRole)) {
        return (
            <UserDashboard
                assignments={userAssignments}
                messages={userMessages}
                upcomingServices={upcomingServices}
                articles={dashboard?.articles}
            />
        );
    }

    return (
        <>
            <Head title="Dashboard" />

            <div className="relative flex min-h-screen flex-col gap-7 overflow-hidden bg-[radial-gradient(circle_at_100%_0%,rgba(13,115,119,0.12),transparent_34%),linear-gradient(135deg,#f4f2ef_0%,#ffffff_48%,#eef7f5_100%)] p-5 sm:p-7 lg:p-10 dark:bg-[radial-gradient(circle_at_100%_0%,rgba(45,212,191,0.12),transparent_32%),linear-gradient(135deg,#141416_0%,#1c1c21_52%,#102525_100%)]">
                <div className="pointer-events-none absolute -top-32 -right-32 h-80 w-80 rounded-full border border-primary/10 bg-primary/[0.03]" />
                <div className="pointer-events-none absolute top-1/2 -left-48 h-96 w-96 rounded-full border border-sky-500/10 bg-sky-500/[0.025]" />

                <div className="relative flex flex-col gap-5 overflow-hidden rounded-[28px] border border-slate-800/10 bg-slate-950 px-6 py-7 text-white shadow-2xl shadow-slate-950/10 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-10">
                    <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,rgba(13,115,119,0.55),transparent_45%,rgba(56,189,248,0.16))]" />
                    <div>
                        <div className="relative mb-3 flex items-center gap-2">
                            <Badge
                                variant="outline"
                                className="gap-1.5 rounded-full border-teal-300/30 bg-teal-300/10 px-3 py-1 text-[10px] font-bold tracking-widest text-teal-200 uppercase"
                            >
                                <Radio className="h-3 w-3 text-teal-300" />
                                Pusat Kendali Pelayanan
                            </Badge>
                        </div>
                        <h1 className="relative text-3xl font-black tracking-tight text-white sm:text-4xl">
                            Dashboard
                        </h1>
                        <p className="relative mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
                            Pantau kesiapan event, penugasan volunteer, dan
                            absensi jemaat dari satu tempat.
                        </p>
                    </div>

                    <div className="relative flex flex-wrap gap-2">
                        <Button asChild variant="outline" className="gap-2 border-white/15 bg-white/10 text-white hover:bg-white/20 hover:text-white">
                            <Link href="/categories">
                                <ClipboardList className="h-4 w-4" />
                                Template Role
                            </Link>
                        </Button>
                        <Button asChild className="gap-2 bg-teal-300 text-slate-950 hover:bg-teal-200">
                            <Link href="/events">
                                <CalendarDays className="h-4 w-4" />
                                Kelola Event
                            </Link>
                        </Button>
                    </div>
                </div>


                {/* Tab Bar Redesign */}
                <div className="relative flex w-full gap-1 overflow-x-auto rounded-2xl border border-border/50 bg-card/70 p-1.5 shadow-sm backdrop-blur-md sm:w-fit">
                    {[
                        { id: 'overview', label: 'Ringkasan', icon: Activity },
                        { id: 'schedules', label: 'Jadwal & Tim', icon: CalendarDays },
                        { id: 'rundown', label: 'Rundown', icon: Timer },
                        { id: 'activity', label: 'Aktivitas', icon: History },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id as any)}
                            className={cn(
                                "flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-all duration-300 sm:px-6",
                                activeTab === tab.id
                                    ? "bg-background text-primary shadow-lg shadow-primary/5 border border-primary/10 scale-[1.02]"
                                    : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
                            )}
                        >
                            <tab.icon className={cn("h-4 w-4", activeTab === tab.id ? "text-primary" : "text-muted-foreground/60")} />
                            {tab.label}
                        </button>
                    ))}
                </div>

                {activeTab === 'overview' && (
                    <>
                        <div className="relative grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                            {serviceStats.map((stat) => {
                                const Icon = stat.icon;

                                return (
                                    <Card
                                        key={stat.title}
                                        className="group border-border/60 bg-card/85 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl hover:shadow-primary/5"
                                    >
                                        <CardContent className="p-5">
                                            <div className="flex items-start justify-between gap-4">
                                                <div>
                                                    <p className="text-sm font-medium text-muted-foreground">
                                                        {stat.title}
                                                    </p>
                                                    <p className="mt-2 text-3xl font-black tracking-tight text-foreground">
                                                        {stat.value}
                                                    </p>
                                                </div>
                                                <div
                                                    className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition-transform duration-300 group-hover:scale-110 ${stat.tone}`}
                                                >
                                                    <Icon className="h-5 w-5" />
                                                </div>
                                            </div>
                                            <p className="mt-3 text-xs font-medium text-muted-foreground">
                                                {stat.detail}
                                            </p>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </div>

                        <div className="relative grid gap-6 xl:grid-cols-[1.45fr_0.9fr]">
                            <Card className="border-border/60 bg-card/85 shadow-sm">
                                <CardHeader className="border-b px-6 py-5">
                                    <div className="flex items-center justify-between">
                                        <CardTitle className="text-lg">
                                            Kesiapan Departemen
                                        </CardTitle>
                                        <Sparkles className="h-5 w-5 text-muted-foreground" />
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-5 p-6">
                                    {readinessItems.length === 0 && (
                                        <div className="py-8 text-center">
                                            <Sparkles className="mx-auto h-10 w-10 text-muted-foreground/40" />
                                            <p className="mt-3 text-sm font-medium text-foreground">
                                                Belum ada template role
                                            </p>
                                            <p className="mt-1 text-sm text-muted-foreground">
                                                Tambahkan kategori event dan role
                                                departemen untuk melihat kesiapan.
                                            </p>
                                        </div>
                                    )}

                                    {readinessItems.map((item) => {
                                        const percent = Math.round(
                                            (item.filled / item.total) * 100,
                                        );

                                        return (
                                            <div key={item.label} className="space-y-2">
                                                <div className="flex items-center justify-between text-sm">
                                                    <span className="font-medium text-foreground">
                                                        {item.label}
                                                    </span>
                                                    <span className="text-muted-foreground">
                                                        {item.filled}/{item.total}{' '}
                                                        terisi
                                                    </span>
                                                </div>
                                                <ProgressBar value={percent} />
                                            </div>
                                        );
                                    })}
                                </CardContent>
                            </Card>

                            <div className="grid gap-6">
                                <Card className="border-border/60 bg-card/85 shadow-sm">
                                    <CardHeader className="border-b px-6 py-5">
                                        <CardTitle className="text-lg">
                                            Quick Actions
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="grid grid-cols-2 gap-3 p-5">
                                        {quickActions.map((action) => {
                                            const Icon = action.icon;

                                            return (
                                                <Button
                                                    key={action.title}
                                                    asChild
                                                    variant="outline"
                                                    className="h-20 flex-col gap-2"
                                                >
                                                    <Link href={action.href}>
                                                        <Icon className="h-5 w-5" />
                                                        <span>{action.title}</span>
                                                    </Link>
                                                </Button>
                                            );
                                        })}
                                    </CardContent>
                                </Card>

                                <Card className="border-border/60 bg-card/85 shadow-sm">
                                    <CardHeader className="border-b px-6 py-5">
                                        <CardTitle className="text-lg">
                                            Yang Perlu Dicek
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-4 p-5">
                                        {planningTasks.map((task) => {
                                            const Icon = task.icon;

                                            return (
                                                <div
                                                    key={task.title}
                                                    className="flex gap-3"
                                                >
                                                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                                                        <Icon
                                                            className={`h-4 w-4 ${task.tone}`}
                                                        />
                                                    </div>
                                                    <div>
                                                        <p className="text-sm font-semibold text-foreground">
                                                            {task.title}
                                                        </p>
                                                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                                                            {task.detail}
                                                        </p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </CardContent>
                                </Card>
                            </div>
                        </div>
                    </>
                )}

                {activeTab === 'schedules' && (
                    <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
                        <Card className="border bg-card shadow-sm">
                            <CardHeader className="border-b px-6 py-5">
                                <div className="flex items-center justify-between gap-4">
                                    <div>
                                        <CardTitle className="text-lg">
                                            Jadwal Layanan Mendatang
                                        </CardTitle>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            Event terdekat dengan target hadir dan
                                            kesiapan volunteer.
                                        </p>
                                    </div>
                                    <Button
                                        asChild
                                        variant="ghost"
                                        size="sm"
                                        className="gap-1"
                                    >
                                        <Link href="/events">
                                            Lihat semua
                                            <ChevronRight className="h-4 w-4" />
                                        </Link>
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <div className="divide-y divide-border/60">
                                    {upcomingServices.length === 0 && (
                                        <div className="p-8 text-center">
                                            <CalendarDays className="mx-auto h-10 w-10 text-muted-foreground/40" />
                                            <p className="mt-3 text-sm font-medium text-foreground">
                                                Belum ada event mendatang
                                            </p>
                                            <p className="mt-1 text-sm text-muted-foreground">
                                                Buat event baru untuk mulai menyusun
                                                jadwal layanan.
                                            </p>
                                        </div>
                                    )}

                                    {upcomingServices.map((event) => {
                                        const totalRoles =
                                            event.volunteers + event.openRoles;
                                        const volunteerPercent =
                                            totalRoles > 0
                                                ? Math.round(
                                                    (event.volunteers /
                                                        totalRoles) *
                                                    100,
                                                )
                                                : 100;

                                        return (
                                            <div
                                                key={event.id}
                                                className="grid gap-4 p-5 lg:grid-cols-[1fr_220px] lg:items-center"
                                            >
                                                <div className="space-y-3">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <h3 className="font-semibold text-foreground">
                                                            {event.title}
                                                        </h3>
                                                        <Badge
                                                            variant="secondary"
                                                            className="rounded-md"
                                                        >
                                                            {event.category}
                                                        </Badge>
                                                        {event.openRoles > 0 ? (
                                                            <Badge
                                                                variant="outline"
                                                                className="rounded-md border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300"
                                                            >
                                                                {event.openRoles}{' '}
                                                                role kosong
                                                            </Badge>
                                                        ) : (
                                                            <Badge
                                                                variant="outline"
                                                                className="rounded-md border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300"
                                                            >
                                                                Siap
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                                                        <span className="flex items-center gap-1.5">
                                                            <CalendarDays className="h-4 w-4" />
                                                            {formatEventDate(
                                                                event.date,
                                                            )}
                                                        </span>
                                                        <span className="flex items-center gap-1.5">
                                                            <Clock className="h-4 w-4" />
                                                            {event.time}
                                                        </span>
                                                        <span className="flex items-center gap-1.5">
                                                            <MapPin className="h-4 w-4" />
                                                            {event.location}
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="space-y-2">
                                                    <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                                                        <span>
                                                            Volunteer readiness
                                                        </span>
                                                        <span>
                                                            {volunteerPercent}%
                                                        </span>
                                                    </div>
                                                    <ProgressBar
                                                        value={volunteerPercent}
                                                    />
                                                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                                                        <span>
                                                            {event.volunteers}{' '}
                                                            volunteer
                                                        </span>
                                                        <span>
                                                            {event.expected} target
                                                            hadir
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border bg-card shadow-sm">
                            <CardHeader className="border-b px-6 py-5 flex flex-row items-center justify-between">
                                <CardTitle className="text-lg">
                                    Tim Volunteer Terjadwal
                                </CardTitle>
                                <Users className="h-5 w-5 text-muted-foreground" />
                            </CardHeader>
                            <CardContent className="p-0">
                                <div className="divide-y divide-border/60">
                                    {adminAssignments.length === 0 && (
                                        <div className="p-8 text-center">
                                            <Users className="mx-auto h-10 w-10 text-muted-foreground/40" />
                                            <p className="mt-3 text-sm font-medium text-foreground">
                                                Belum ada volunteer dijadwalkan
                                            </p>
                                        </div>
                                    )}
                                    {adminAssignments.map((assignment) => {
                                        const badge = getResponseBadge(assignment.response_status);

                                        return (
                                            <div key={assignment.id} className="p-4 hover:bg-muted/30 transition-colors">
                                                <div className="flex items-start justify-between gap-4">
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <span className="font-bold text-sm text-foreground truncate">
                                                                {assignment.member_name}
                                                            </span>
                                                            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${badge.className}`}>
                                                                {badge.label}
                                                            </Badge>
                                                        </div>
                                                        <div className="text-xs text-muted-foreground font-medium">
                                                            {assignment.role_category} &bull; {assignment.role_name}
                                                        </div>
                                                        <ScheduledBy name={assignment.scheduled_by_name} />
                                                        <div className="mt-1 text-[11px] text-primary/80 font-semibold truncate flex items-center gap-1.5">
                                                            <CalendarDays className="h-3 w-3" />
                                                            {assignment.event.title} ({formatEventDate(assignment.event.date)})
                                                        </div>
                                                        {assignment.response_status === 'declined' && (
                                                            <div className="mt-2 p-2 rounded bg-rose-50 border border-rose-100 text-[11px] text-rose-700">
                                                                <span className="font-bold uppercase text-[9px] block mb-0.5">Alasan Penolakan:</span>
                                                                {assignment.response_reason || 'Tidak ada alasan.'}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="shrink-0">
                                                        {(assignment.response_status === 'declined' || assignment.response_status === 'pending') && (
                                                            <Button
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-8 text-[11px] gap-1.5 border-amber-200 text-amber-700 hover:bg-amber-50"
                                                                onClick={() => {
                                                                    setReplacingAssignment(assignment);
                                                                    setSelectedNewMember('');
                                                                }}
                                                            >
                                                                <RotateCcw className="h-3 w-3" />
                                                                Ganti
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                )}

                {activeTab === 'rundown' && (
                    <div className="grid gap-6 xl:grid-cols-[350px_1fr]">
                        <Card className="border bg-card shadow-sm h-fit">
                            <CardHeader className="border-b px-6 py-5">
                                <CardTitle className="text-lg">Pilih Event</CardTitle>
                                <p className="text-xs text-muted-foreground">Lihat rundown untuk event mendatang.</p>
                            </CardHeader>
                            <CardContent className="p-3 space-y-1">
                                {upcomingServices.length === 0 ? (
                                    <div className="p-4 text-center text-sm text-muted-foreground">
                                        Tidak ada event mendatang.
                                    </div>
                                ) : (
                                    upcomingServices.map((event) => (
                                        <button
                                            key={event.id}
                                            onClick={() => setSelectedRundownEventId(event.id)}
                                            className={`w-full text-left p-3 rounded-lg transition-all border ${selectedRundownEventId === event.id
                                                    ? 'bg-primary/5 border-primary/20 ring-1 ring-primary/20'
                                                    : 'border-transparent hover:bg-muted/50'
                                                }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className={`text-sm font-semibold truncate ${selectedRundownEventId === event.id ? 'text-primary' : 'text-foreground'}`}>
                                                    {event.title}
                                                </span>
                                                <Badge variant="secondary" className="text-[10px] h-4 px-1 shrink-0">
                                                    {event.category}
                                                </Badge>
                                            </div>
                                            <div className="flex items-center gap-3 mt-1.5 text-[11px] text-muted-foreground">
                                                <span className="flex items-center gap-1">
                                                    <CalendarDays className="h-3 w-3" />
                                                    {formatEventDate(event.date)}
                                                </span>
                                                <span className="flex items-center gap-1">
                                                    <Clock className="h-3 w-3" />
                                                    {event.time}
                                                </span>
                                            </div>
                                        </button>
                                    ))
                                )}
                            </CardContent>
                        </Card>

                        {selectedRundownEvent ? (
                            <Card className="border bg-card shadow-sm overflow-hidden">
                                <CardHeader className="border-b px-6 py-5 bg-muted/10">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                        <div>
                                            <div className="flex items-center gap-2 mb-1">
                                                <CardTitle className="text-xl font-bold">Rundown: {selectedRundownEvent.title}</CardTitle>
                                                <Badge className="bg-primary/10 text-primary hover:bg-primary/20 border-none">
                                                    {selectedRundownEvent.category}
                                                </Badge>
                                            </div>
                                            <p className="text-sm text-muted-foreground flex items-center gap-3">
                                                <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> Total Durasi: {formatDuration(getTotalRundownDuration(selectedRundownEvent.rundown_segments))}</span>
                                                <span>&bull;</span>
                                                <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {selectedRundownEvent.location}</span>
                                            </p>
                                        </div>
                                        <Button asChild size="sm" variant="outline" className="gap-2">
                                            <Link href={`/events`}>
                                                <Timer className="h-4 w-4" />
                                                Edit Rundown
                                            </Link>
                                        </Button>
                                    </div>
                                </CardHeader>
                                <CardContent className="p-0">
                                    {selectedRundownEvent.rundown_segments.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                                            <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
                                                <Timer className="h-8 w-8 text-muted-foreground/40" />
                                            </div>
                                            <h3 className="text-lg font-semibold">Belum ada rundown</h3>
                                            <p className="text-sm text-muted-foreground max-w-xs mt-1">
                                                Susun jadwal acara untuk event ini melalui menu Kelola Event.
                                            </p>
                                            <Button asChild className="mt-6" variant="outline">
                                                <Link href="/events">Kelola Event Sekarang</Link>
                                            </Button>
                                        </div>
                                    ) : (
                                        <div className="divide-y border-t">
                                            {selectedRundownEvent.rundown_segments.sort((a, b) => a.sort_order - b.sort_order).map((segment) => (
                                                <div key={segment.id} className="bg-background">
                                                    <div className="px-6 py-3 bg-muted/30 border-b flex items-center justify-between">
                                                        <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                                                            <div className="h-1.5 w-1.5 rounded-full bg-primary" />
                                                            {segment.title}
                                                        </h4>
                                                        <span className="text-[10px] font-medium text-muted-foreground">
                                                            {segment.items.length} item &bull; {formatDuration(segment.items.reduce((acc, i) => acc + i.duration_seconds, 0))}
                                                        </span>
                                                    </div>
                                                    <div className="divide-y divide-border/40">
                                                        {segment.items.sort((a, b) => a.sort_order - b.sort_order).map((item) => (
                                                            <div
                                                                key={item.id}
                                                                className={cn(
                                                                    "px-6 py-4 flex items-start gap-4 transition-colors",
                                                                    item.song ? "cursor-pointer hover:bg-primary/5" : "hover:bg-muted/10"
                                                                )}
                                                                onClick={() => item.song && setSelectedSong(item.song)}
                                                            >
                                                                <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-muted/50 text-[10px] font-bold text-muted-foreground">
                                                                    {item.sort_order}
                                                                </div>
                                                                <div className="flex-1 min-w-0">
                                                                    <div className="flex items-center justify-between gap-4">
                                                                        <p className="text-sm font-semibold text-foreground truncate">
                                                                            {item.title}
                                                                        </p>
                                                                        <span className="text-xs font-medium text-muted-foreground shrink-0 flex items-center gap-1">
                                                                            <Clock className="h-3 w-3" />
                                                                            {formatDuration(item.duration_seconds)}
                                                                        </span>
                                                                    </div>
                                                                    {item.song && (
                                                                        <button
                                                                            onClick={() => setSelectedSong(item.song)}
                                                                            className="mt-2 text-left group/song inline-flex items-center gap-3 px-3 py-1.5 rounded-lg bg-muted/40 border border-border/50 hover:bg-primary/5 hover:border-primary/20 transition-all duration-200"
                                                                        >
                                                                            <Music className="h-3.5 w-3.5 text-primary/60 group-hover/song:text-primary transition-colors" />
                                                                            <div className="flex items-center gap-2">
                                                                                <span className="text-sm font-bold text-foreground group-hover/song:text-primary transition-colors">
                                                                                    {item.song.title} {item.song.song_flow && <span className="text-[10px] ml-2 text-emerald-600">({item.song.song_flow})</span>}
                                                                                </span>
                                                                                <span className="text-xs text-muted-foreground">
                                                                                    {item.song.artist}
                                                                                </span>
                                                                            </div>
                                                                            <div className="flex items-center gap-1.5 ml-1 border-l pl-3">
                                                                                <Badge className="h-5 px-1.5 text-[10px] font-bold bg-blue-600 text-white hover:bg-blue-700 border-none">
                                                                                    {item.song.key}
                                                                                </Badge>
                                                                                <span className="text-[10px] font-bold text-muted-foreground uppercase">
                                                                                    {item.song.bpm} BPM
                                                                                </span>
                                                                            </div>
                                                                            <ChevronRight className="h-3 w-3 text-muted-foreground/30 group-hover/song:text-primary/40 transition-all group-hover/song:translate-x-0.5 ml-1" />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="flex items-center justify-center h-full min-h-[400px] border-2 border-dashed rounded-xl">
                                <div className="text-center">
                                    <Timer className="h-12 w-12 text-muted-foreground/20 mx-auto" />
                                    <p className="mt-4 text-sm text-muted-foreground">Pilih event untuk melihat detail rundown</p>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'activity' && (
                    <>
                        {authMemberId && (userAssignments.length > 0 || userMessages.length > 0) && (
                            <AdminMyScheduleCard
                                assignments={userAssignments}
                                messages={userMessages}
                            />
                        )}
                        <Card className="border bg-card shadow-sm">
                            <CardHeader className="border-b px-6 py-5">
                                <div className="flex items-center justify-between">
                                    <CardTitle className="text-lg">
                                        Live Check-in
                                    </CardTitle>
                                <Button
                                    asChild
                                    variant="ghost"
                                    size="sm"
                                    className="gap-1"
                                >
                                    <Link href="/attendance-history">
                                        Riwayat Lengkap
                                        <ChevronRight className="h-4 w-4" />
                                    </Link>
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="divide-y divide-border/60">
                                {liveCheckIns.length === 0 && (
                                    <div className="p-8 text-center">
                                        <QrCode className="mx-auto h-10 w-10 text-muted-foreground/40" />
                                        <p className="mt-3 text-sm font-medium text-foreground">
                                            Belum ada check-in terbaru
                                        </p>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            Scan absensi akan muncul di sini
                                            setelah jemaat hadir.
                                        </p>
                                    </div>
                                )}

                                {liveCheckIns.map((checkIn) => (
                                    <div
                                        key={`${checkIn.name}-${checkIn.time}`}
                                        className="flex items-center justify-between gap-4 p-4 hover:bg-muted/20"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                                                {checkIn.name
                                                    .slice(0, 2)
                                                    .toUpperCase()}
                                            </div>
                                            <div>
                                                <p className="text-sm font-semibold text-foreground">
                                                    {checkIn.name}
                                                </p>
                                                <p className="text-xs text-muted-foreground">
                                                    {checkIn.event}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-xs font-medium text-muted-foreground">
                                                {checkIn.time}
                                            </span>
                                            <Badge
                                                variant="outline"
                                                className={
                                                    checkIn.status === 'Present'
                                                        ? 'rounded-md border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                                                        : 'rounded-md border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300'
                                                }
                                            >
                                                {checkIn.status ===
                                                    'Present' ? (
                                                    <CheckCircle2 className="mr-1 h-3 w-3" />
                                                ) : (
                                                    <Clock className="mr-1 h-3 w-3" />
                                                )}
                                                {checkIn.status === 'Present'
                                                    ? 'Hadir'
                                                    : 'Terlambat'}
                                            </Badge>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                    </>
                )}
            </div>

            {/* Replace Volunteer Modal */}
            <Dialog open={!!replacingAssignment} onOpenChange={(open) => !open && setReplacingAssignment(null)}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>Ganti Volunteer</DialogTitle>
                        <DialogDescription>
                            Pilih jemaat pengganti untuk peran <strong>{replacingAssignment?.role_name}</strong> di event <strong>{replacingAssignment?.event.title}</strong>.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="py-4 space-y-4">
                        <div className="space-y-2">
                            <label className="text-xs font-bold uppercase text-muted-foreground">Pilih Jemaat Baru</label>
                            <SearchableSelect
                                value={selectedNewMember}
                                onSelect={setSelectedNewMember}
                                external_members={externalMembers}
                            />
                        </div>

                        {replacingAssignment?.response_status === 'declined' && (
                            <div className="p-3 rounded-lg bg-rose-50 border border-rose-100">
                                <span className="text-[10px] font-bold uppercase text-rose-700 block mb-1">Alasan Penolakan Sebelumnya:</span>
                                <p className="text-xs text-rose-600 italic">"{replacingAssignment.response_reason}"</p>
                            </div>
                        )}
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setReplacingAssignment(null)}>Batal</Button>
                        <Button
                            disabled={!selectedNewMember || processingId === replacingAssignment?.id}
                            onClick={handleReplaceVolunteer}
                        >
                            Konfirmasi Ganti
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Song Detail Sidebar */}
            <Sheet open={!!selectedSong} onOpenChange={(open) => !open && setSelectedSong(null)}>
                <SheetContent className="sm:max-w-2xl overflow-y-auto p-0 border-l border-border/40 shadow-2xl">
                    {selectedSong && (
                        <div className="flex flex-col h-full">
                            <div className="bg-emerald-600 p-8 text-white relative overflow-hidden">
                                <div className="absolute top-0 right-0 p-8 opacity-10">
                                    <Music className="h-32 w-32 rotate-12" />
                                </div>
                                <div className="relative z-10">
                                    <Badge className="mb-3 bg-white/20 text-white border-white/30 hover:bg-white/30">
                                        Song Detail
                                    </Badge>
                                    <h2 className="text-2xl font-bold tracking-tight leading-tight">
                                        {selectedSong.title}
                                        {(selectedSong.bpm || selectedSong.time_signature) && (
                                            <span className="font-normal text-emerald-200 text-base ml-2">
                                                [Lyrics{selectedSong.bpm ? `, ${selectedSong.bpm} bpm` : ''}{selectedSong.time_signature ? `, ${selectedSong.time_signature}` : ''}]
                                            </span>
                                        )}
                                    </h2>
                                    {selectedSong.artist && (
                                        <p className="text-emerald-100 text-sm mt-1">[{selectedSong.artist}]</p>
                                    )}
                                    {selectedSong.song_flow && (
                                        <p className="text-white font-semibold text-sm mt-2">{selectedSong.song_flow}</p>
                                    )}

                                    <div className="flex gap-4 mt-5">
                                        <div className="bg-white/10 rounded-xl px-4 py-2 border border-white/20 backdrop-blur-sm">
                                            <p className="text-xs text-emerald-200 uppercase font-bold tracking-wider">Nada Dasar</p>
                                            <p className="text-xl font-bold">{selectedSong.key || '-'}</p>
                                        </div>
                                        <div className="bg-white/10 rounded-xl px-4 py-2 border border-white/20 backdrop-blur-sm">
                                            <p className="text-xs text-emerald-200 uppercase font-bold tracking-wider">Tempo</p>
                                            <p className="text-xl font-bold">{selectedSong.bpm || '-'} BPM</p>
                                        </div>
                                        {selectedSong.time_signature && (
                                            <div className="bg-white/10 rounded-xl px-4 py-2 border border-white/20 backdrop-blur-sm">
                                                <p className="text-xs text-emerald-200 uppercase font-bold tracking-wider">Birama</p>
                                                <p className="text-xl font-bold">{selectedSong.time_signature}</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="p-8 space-y-8 flex-1">
                                {/* Video Section */}
                                {selectedSong.video_url && (
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <div className="p-2 bg-rose-50 rounded-lg text-rose-600">
                                                    <Video className="h-5 w-5" />
                                                </div>
                                                <h3 className="font-bold text-slate-900">Video & Referensi</h3>
                                            </div>
                                            <Button variant="outline" size="sm" asChild className="gap-2 h-8">
                                                <a href={selectedSong.video_url} target="_blank" rel="noopener noreferrer">
                                                    <ExternalLink className="h-3.5 w-3.5" />
                                                    Buka di Youtube
                                                </a>
                                            </Button>
                                        </div>

                                        <div className="aspect-video rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center relative overflow-hidden group">
                                            <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity z-10">
                                                <a
                                                    href={selectedSong.video_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="w-16 h-16 bg-rose-600 rounded-full flex items-center justify-center text-white shadow-xl transform group-hover:scale-110 transition-transform"
                                                >
                                                    <Play className="h-8 w-8 fill-current ml-1" />
                                                </a>
                                            </div>
                                            <div className="text-center">
                                                <Youtube className="h-12 w-12 text-rose-500/40 mx-auto mb-2" />
                                                <p className="text-sm font-medium text-slate-400 italic">Pratinjau Video Tersedia</p>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Lyrics Section */}
                                <div className="space-y-4">
                                    <div className="flex items-center gap-2">
                                        <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600">
                                            <FileText className="h-5 w-5" />
                                        </div>
                                        <h3 className="font-bold text-slate-900">Lirik Lagu</h3>
                                    </div>

                                    <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 relative group">
                                        <div className="prose prose-sm max-w-none">
                                            {selectedSong.lyrics ? (
                                                <pre className="font-sans text-base leading-relaxed text-slate-700 whitespace-pre-wrap">
                                                    {selectedSong.lyrics}
                                                </pre>
                                            ) : (
                                                <div className="py-12 text-center">
                                                    <Music className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                                                    <p className="text-slate-400 italic">Lirik belum tersedia untuk lagu ini.</p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </SheetContent>
            </Sheet>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [
        {
            title: 'Dashboard',
            href: dashboard(),
        },
    ],
};
