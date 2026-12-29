import { Head, Link, router } from '@inertiajs/react';
import { CalendarDays, Ellipsis, MapPin, Radio } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import ScheduledBy from '@/components/scheduled-by';
import ScheduleResponse from '@/components/schedule-response';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';

import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
} from '@/components/ui/dropdown-menu';

interface EventSession {
    id: number;
    title: string;
    date: string;
    start_time?: string | null;
    end_time?: string | null;
}

interface UserEvent {
    expires_on: string;
    id: number;
    title: string;
    date: string;
    time: string;
    location: string;
    address?: string | null;
    category: string;
    attendance_type?: string;
    my_volunteer_assignments?: VolunteerAssignment[];
    sessions?: EventSession[];
    rundown_segments?: RundownSegment[];
    live_session?: LiveSession | null;
}

interface VolunteerAssignment {
    id: number;
    role_category: string;
    role_name: string;
        scheduled_by_name?: string | null;
    response_status: 'pending' | 'accepted' | 'declined' | 'rejected' | string;
    response_reason?: string | null;
}

interface RundownItem {
    id: number;
    title: string;
    duration_seconds: number;
    song?: Song | null;
}

interface RundownSegment {
    id: number;
    title: string;
    duration_seconds: number;
    items: RundownItem[];
}

interface Song {
    id: number;
    title: string;
    artist?: string | null;
    song_flow?: string | null;
    bpm?: string | null;
    keys?: string | null;
    time_signature?: string | null;
    lyrics?: string | null;
    video_url?: string | null;
    arrangement_name?: string | null;
}

interface LiveSession {
    status: string;
    current_segment_index: number;
    current_item_index: number;
    item_started_at?: string | null;
}

const jakartaDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

const eventDate = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
});

const formatCountdown = (totalSeconds: number) => {
    const safeSeconds = Math.max(0, totalSeconds);
    const minutes = Math.floor(safeSeconds / 60);
    const seconds = safeSeconds % 60;

    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

export default function MyEvents({ events }: { events: UserEvent[] }) {
    const [rundownEventId, setRundownEventId] = useState<number | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const today = jakartaDate.format(now);
    const visibleEvents = events.filter((event) => event.expires_on > today);
    const selectedRundownEvent = visibleEvents.find(
        (event) => event.id === rundownEventId,
    );
    const activeRundownId = selectedRundownEvent?.id;
    const firstPastIndex = visibleEvents.findIndex((event) => event.date < today);

    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);

        return () => window.clearInterval(timer);
    }, []);

    useEffect(() => {
        if (!activeRundownId) {
            return;
        }

        const refresh = window.setInterval(() => {
            router.reload({ only: ['events'] });
        }, 5000);

        return () => window.clearInterval(refresh);
    }, [activeRundownId]);

    const isEventLive = (event: UserEvent) => {
        if (event.live_session?.status === 'running') {
            return true;
        }

        const start = new Date(`${event.date}T${event.time || '00:00:00'}`);
        const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);

        return (
            !Number.isNaN(start.getTime()) &&
            new Date() >= start &&
            new Date() <= end
        );
    };

    const liveItem =
        selectedRundownEvent?.live_session?.status === 'running'
            ? selectedRundownEvent.rundown_segments?.[
                  selectedRundownEvent.live_session.current_segment_index
              ]?.items[selectedRundownEvent.live_session.current_item_index]
            : null;
    const liveItemSeconds =
        liveItem && selectedRundownEvent?.live_session?.item_started_at
            ? Math.floor(
                  liveItem.duration_seconds -
                      (now -
                          new Date(
                              selectedRundownEvent.live_session.item_started_at,
                          ).getTime()) /
                          1000,
              )
            : null;

    return (
        <>
            <Head title="Event Saya" />
            <div className="mx-auto w-full max-w-4xl space-y-4 px-4 py-5 sm:px-6">
                <h1 className="text-2xl font-bold tracking-tight">
                    Event Saya
                </h1>
                {visibleEvents.length === 0 ? (
                    <p className="flex items-center gap-2 rounded-xl border p-4 text-sm text-muted-foreground">
                        <CalendarDays className="size-4" /> Belum ada pelayanan
                        yang dijadwalkan.
                    </p>
                ) : (
                    <div className="space-y-2">
                        {visibleEvents.map((event, index) => {
                            const live = isEventLive(event);
                            const hasRundown = Boolean(
                                event.rundown_segments?.length,
                            );

                            return (
                                <Fragment key={event.id}>
                                    {index === firstPastIndex && (
                                        <h2 className="flex items-center gap-3 py-2 text-sm font-semibold text-muted-foreground">
                                            Event yang sudah lewat
                                            <span
                                                aria-hidden="true"
                                                className="h-px flex-1 bg-border"
                                            />
                                        </h2>
                                    )}
                                    <article className="rounded-xl border bg-card px-3.5 py-2.5 text-card-foreground sm:px-4">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <h2 className="text-base leading-snug font-semibold">
                                                    <Link
                                                        className="break-words hover:underline focus-visible:underline"
                                                        href={`/my/events/${event.id}`}
                                                    >
                                                        {event.title}
                                                    </Link>
                                                </h2>
                                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                                    <time
                                                        className="font-medium text-foreground"
                                                        dateTime={`${event.date}T${event.time}+07:00`}
                                                    >
                                                        {eventDate.format(
                                                            new Date(
                                                                event.date,
                                                            ),
                                                        )}{' '}
                                                        ·{' '}
                                                        {event.time.slice(0, 5)}{' '}
                                                        WIB
                                                    </time>
                                                    {event.location && (
                                                        <span className="inline-flex items-center gap-1">
                                                            <MapPin className="size-3 shrink-0" />
                                                            {event.location}
                                                        </span>
                                                    )}
                                                    {event.category && (
                                                        <span>
                                                            {event.category}
                                                        </span>
                                                    )}
                                                    {Boolean(
                                                        event.sessions?.length,
                                                    ) && (
                                                        <span>
                                                            {
                                                                event.sessions
                                                                    ?.length
                                                            }{' '}
                                                            sesi
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1">
                                                {live && (
                                                    <Button
                                                        asChild
                                                        size="sm"
                                                        variant="outline"
                                                        className="gap-1 text-xs"
                                                    >
                                                        <Link
                                                            href={`/my/events/${event.id}/live-rundown`}
                                                        >
                                                            <Radio className="size-3.5" />
                                                            Live
                                                        </Link>
                                                    </Button>
                                                )}
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger
                                                        asChild
                                                    >
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon"
                                                            className="size-9"
                                                            aria-label={`Pilihan untuk ${event.title}`}
                                                        >
                                                            <Ellipsis />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem
                                                            asChild
                                                        >
                                                            <Link
                                                                href={`/my/events/${event.id}`}
                                                            >
                                                                Detail event
                                                            </Link>
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            asChild
                                                        >
                                                            <Link href="/my/scan">
                                                                Buka absensi
                                                            </Link>
                                                        </DropdownMenuItem>
                                                        {hasRundown && (
                                                            <DropdownMenuItem
                                                                onSelect={() =>
                                                                    setRundownEventId(
                                                                        event.id,
                                                                    )
                                                                }
                                                            >
                                                                Lihat rundown
                                                            </DropdownMenuItem>
                                                        )}
                                                        {hasRundown && (
                                                            <DropdownMenuItem
                                                                asChild
                                                            >
                                                                <Link
                                                                    href={`/events/${event.id}/rundown-report`}
                                                                >
                                                                    Laporan
                                                                    rundown
                                                                </Link>
                                                            </DropdownMenuItem>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </div>
                                        {Boolean(
                                            event.my_volunteer_assignments
                                                ?.length,
                                        ) && (
                                            <ul className="mt-2 divide-y border-t">
                                                {event.my_volunteer_assignments?.map(
                                                    (assignment) => {
                                                        const accepted =
                                                            assignment.response_status ===
                                                            'accepted';
                                                        const declined = [
                                                            'declined',
                                                            'rejected',
                                                        ].includes(
                                                            assignment.response_status,
                                                        );

                                                        return (
                                                            <li
                                                                key={
                                                                    assignment.id
                                                                }
                                                                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 pt-2 pb-2 last:pb-0"
                                                            >
                                                                <div className="min-w-0 text-sm break-words">
                                                                    <span className="font-medium">
                                                                        {
                                                                            assignment.role_name
                                                                        }
                                                                    </span>
                                                                    <span className="ml-2 text-xs text-muted-foreground">
                                                                        {
                                                                            assignment.role_category
                                                                        }
                                                                    </span>
                                                                    <ScheduledBy name={assignment.scheduled_by_name} />
                                                                    {declined &&
                                                                        assignment.response_reason && (
                                                                            <details className="mt-1 text-xs text-muted-foreground">
                                                                                <summary className="cursor-pointer">
                                                                                    Alasan
                                                                                    penolakan
                                                                                </summary>
                                                                                <p className="mt-1">
                                                                                    {
                                                                                        assignment.response_reason
                                                                                    }
                                                                                </p>
                                                                            </details>
                                                                        )}
                                                                </div>
                                                                {accepted ||
                                                                declined ? (
                                                                    <Badge
                                                                        variant="secondary"
                                                                        className={
                                                                            accepted
                                                                                ? 'text-emerald-700 dark:text-emerald-400'
                                                                                : 'text-destructive'
                                                                        }
                                                                    >
                                                                        {accepted
                                                                            ? 'Diterima'
                                                                            : 'Ditolak'}
                                                                    </Badge>
                                                                ) : (
                                                                    <ScheduleResponse
                                                                        id={
                                                                            assignment.id
                                                                        }
                                                                        role={
                                                                            assignment.role_name
                                                                        }
                                                                    />
                                                                )}
                                                            </li>
                                                        );
                                                    },
                                                )}
                                            </ul>
                                        )}
                                    </article>
                                </Fragment>
                            );
                        })}
                    </div>
                )}
            </div>
            <Dialog
                open={!!selectedRundownEvent}
                onOpenChange={(open) => !open && setRundownEventId(null)}
            >
                <DialogContent className="flex max-h-[calc(100vh-2rem)] max-w-lg flex-col overflow-hidden rounded-2xl p-0">
                    <DialogHeader className="shrink-0 border-b bg-primary/5 p-5 text-left">
                        <DialogTitle>Rundown Event</DialogTitle>
                        <DialogDescription>
                            {selectedRundownEvent?.title}
                        </DialogDescription>
                        {liveItem && liveItemSeconds !== null && (
                            <div
                                className={`mt-4 rounded-2xl border p-4 text-center ${liveItemSeconds < 0 ? 'border-red-300 bg-red-50 text-red-700' : 'border-amber-300 bg-amber-50 text-amber-950'}`}
                            >
                                <p className="truncate text-base font-bold">
                                    {liveItem.title}
                                </p>
                                <p className="font-mono text-4xl font-bold tracking-wider">
                                    {liveItemSeconds < 0
                                        ? `-${formatCountdown(Math.abs(liveItemSeconds))}`
                                        : formatCountdown(liveItemSeconds)}
                                </p>
                            </div>
                        )}
                    </DialogHeader>
                    <div className="min-h-0 space-y-4 overflow-y-auto p-5">
                        {selectedRundownEvent?.rundown_segments?.map(
                            (segment, segmentIndex) => (
                                <section
                                    key={segment.id}
                                    className="overflow-hidden rounded-xl border"
                                >
                                    <div className="flex items-center justify-between gap-3 bg-muted/40 px-4 py-3">
                                        <h3 className="text-sm font-bold">
                                            {segmentIndex + 1}. {segment.title}
                                        </h3>
                                        <span className="shrink-0 text-[11px] text-muted-foreground">
                                            {segment.items.length} item
                                        </span>
                                    </div>
                                    <div className="divide-y">
                                        {segment.items.map(
                                            (item, itemIndex) => (
                                                <div
                                                    key={item.id}
                                                    className={`p-4 ${selectedRundownEvent.live_session?.status === 'running' && selectedRundownEvent.live_session.current_segment_index === segmentIndex && selectedRundownEvent.live_session.current_item_index === itemIndex ? 'bg-amber-50/70' : ''}`}
                                                >
                                                    <div className="flex items-start gap-3">
                                                        <span className="mt-0.5 text-xs font-bold text-primary/70">
                                                            {itemIndex + 1}
                                                        </span>
                                                        <div className="min-w-0 flex-1">
                                                            <p className="flex items-center gap-2 text-sm font-semibold">
                                                                {item.title}
                                                                {selectedRundownEvent
                                                                    .live_session
                                                                    ?.status ===
                                                                    'running' &&
                                                                    selectedRundownEvent
                                                                        .live_session
                                                                        .current_segment_index ===
                                                                        segmentIndex &&
                                                                    selectedRundownEvent
                                                                        .live_session
                                                                        .current_item_index ===
                                                                        itemIndex && (
                                                                        <Badge className="bg-amber-400 text-[9px] text-amber-950 hover:bg-amber-400">
                                                                            LIVE
                                                                        </Badge>
                                                                    )}
                                                            </p>
                                                            <p className="mt-1 text-xs text-muted-foreground">
                                                                Durasi{' '}
                                                                {Math.ceil(
                                                                    item.duration_seconds /
                                                                        60,
                                                                )}{' '}
                                                                menit
                                                            </p>
                                                            {item.song && (
                                                                <div className="mt-3 rounded-lg bg-primary/5 p-3 text-xs">
                                                                    <p className="font-bold text-primary">
                                                                        {
                                                                            item
                                                                                .song
                                                                                .title
                                                                        }
                                                                    </p>
                                                                    {item.song
                                                                        .arrangement_name && (
                                                                        <p className="mt-1 text-muted-foreground">
                                                                            Arrangement:{' '}
                                                                            {
                                                                                item
                                                                                    .song
                                                                                    .arrangement_name
                                                                            }
                                                                        </p>
                                                                    )}
                                                                    {item.song
                                                                        .song_flow && (
                                                                        <p className="mt-2 rounded-md border border-amber-300 bg-amber-400 px-2 py-1.5 font-bold text-amber-950">
                                                                            Sequence:{' '}
                                                                            {
                                                                                item
                                                                                    .song
                                                                                    .song_flow
                                                                            }
                                                                        </p>
                                                                    )}
                                                                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                                                                        {item
                                                                            .song
                                                                            .keys && (
                                                                            <span>
                                                                                Key:{' '}
                                                                                {
                                                                                    item
                                                                                        .song
                                                                                        .keys
                                                                                }
                                                                            </span>
                                                                        )}
                                                                        {item
                                                                            .song
                                                                            .bpm && (
                                                                            <span>
                                                                                BPM:{' '}
                                                                                {
                                                                                    item
                                                                                        .song
                                                                                        .bpm
                                                                                }
                                                                            </span>
                                                                        )}
                                                                        {item
                                                                            .song
                                                                            .time_signature && (
                                                                            <span>
                                                                                Birama:{' '}
                                                                                {
                                                                                    item
                                                                                        .song
                                                                                        .time_signature
                                                                                }
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            ),
                                        )}
                                        {segment.items.length === 0 && (
                                            <p className="p-4 text-xs text-muted-foreground">
                                                Belum ada item pada segment ini.
                                            </p>
                                        )}
                                    </div>
                                </section>
                            ),
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}
