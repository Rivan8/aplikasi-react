import { Head, router, useForm } from '@inertiajs/react';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import {
    CalendarIcon,
    CalendarDays,
    ChevronDown,
    ChevronUp,
    Copy,
    ImageIcon,
    ListChecks,
    MapPin,
    Minus,
    Pencil,
    Plus,
    QrCode,
    SlidersHorizontal,
    ScrollText,
    Search,
    Timer,
    Trash2,
    Users,
    X,
    Play,
    RotateCcw,
    CheckCircle2,
    Sparkles,
    Info,
    Music,
    MessageSquare,
    Paperclip,
    Download,
    GripVertical,
} from 'lucide-react';
import { QRCodeSVG as QRCodeComponent } from 'qrcode.react';
import { useEffect, useMemo, useState } from 'react';
import ScheduledBy from '@/components/scheduled-by';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

interface ExternalMember {
    idjemaat: string | number;
    namalengkap: string;
    id?: number;
    name?: string;
    foto_url?: string | null;
}

interface VolunteerMember {
    idjemaat: string | number;
    namalengkap: string;
}

interface Volunteer {
    scheduled_by_name?: string | null;
    id?: number;
    member_id: string | number;
    role_name: string;
    role_category: string;
    role_id?: number; // Unique identifier for the position
    response_status?: 'pending' | 'accepted' | 'declined' | string;
    response_reason?: string | null;
    member?: VolunteerMember;
}

interface EventRundownItem {
    id?: number;
    title: string;
    duration_seconds: number;
    song_id?: number | null;
    song_arrangement_id?: number | null;
    song?: Song | null;
    arrangement?: SongArrangement | null;
}

type EventRundownPhase = 'before' | 'during' | 'after';

interface EventRundownSegment {
    id?: number;
    title: string;
    phase: EventRundownPhase;
    duration_seconds: number;
    items: EventRundownItem[];
}

const RUNDOWN_PHASE_OPTIONS: { value: EventRundownPhase; label: string }[] = [
    { value: 'before', label: 'Sebelum Event' },
    { value: 'during', label: 'Selama Event' },
    { value: 'after', label: 'Setelah Event' },
];

const defaultRundownPhase = (index: number): EventRundownPhase => {
    if (index === 0) {
        return 'before';
    }

    if (index === 1) {
        return 'during';
    }

    return 'after';
};

type RundownDragSource =
    | { kind: 'segment'; index: number }
    | { kind: 'item'; segmentIndex: number; itemIndex: number };

interface EventSession {
    id?: number;
    session_number: number;
    title: string;
    date: string;
    start_time?: string;
    end_time?: string;
}

interface EventParticipant {
    id?: number;
    member_id: string | number;
    status: 'registered' | 'active' | 'passed' | 'dropped';
    registered_at?: string;
    member?: {
        idjemaat: string | number;
        namalengkap: string;
    };
}

interface EventMessage {
    id: number;
    title: string;
    body: string;
    created_at: string;
    sender_name?: string | null;
    attachment_path?: string | null;
    attachment_name?: string | null;
    attachment_size?: number | null;
}

interface EventMessageThread {
    title: string;
    messages: EventMessage[];
    latest_at: string;
}

interface EventScheduleItem {
    id?: number;
    title: string;
    date: string;
    start_time: string;
    end_time: string;
}

interface Event {
    id: number;
    title: string;
    date: string | null;
    time: string | null;
    attendance_start_time: string | null;
    location: string | null;
    address: string | null;
    category: string;
    attendance_type?: 'volunteer' | 'class_participant';
    total_sessions?: number;
    expected: number;
    image_path: string | null;
    can_view_rundown?: boolean;
    volunteers: Volunteer[];
    rundown_segments: EventRundownSegment[];
    sessions?: EventSession[];
    participants?: EventParticipant[];
    training_schedules?: EventScheduleItem[];
    other_schedules?: EventScheduleItem[];
    messages?: EventMessage[];
    live_session?: {
        status: 'idle' | 'running' | 'completed' | string;
        current_segment_index: number;
        current_item_index: number;
        started_at?: string | null;
        item_started_at?: string | null;
    } | null;
}

interface CategoryRole {
    id: number;
    role_name: string;
    department: {
        id: number;
        name: string;
    };
}

interface Category {
    id: number;
    name: string;
    group_name: string;
    roles: CategoryRole[];
}

interface EventGroup {
    id: number;
    name: string;
}

interface SongArrangement {
    id: number;
    name: string;
    duration: string | null;
    bpm: string | null;
    time_signature: string | null;
    keys: string | null;
    song_flow: string | null;
}

interface Song {
    id: number;
    title: string;
    arrangements: SongArrangement[];
}

const getEventImageUrl = (path: string | null) => {
    if (!path) {
return null;
}

    return path.startsWith('/storage/')
        ? `/event-images/${path.slice('/storage/'.length)}`
        : path;
};

type EventTiming = 'upcoming' | 'ongoing' | 'past' | 'unknown';

const getEventTiming = (event: Event, now: Date): EventTiming => {
    if (!event.date) {
return 'unknown';
}

    const startTime = event.time || '00:00:00';
    const start = new Date(`${event.date}T${startTime}`);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);

    if (Number.isNaN(start.getTime())) {
return 'unknown';
}

    if (now < start) {
return 'upcoming';
}

    if (now <= end) {
return 'ongoing';
}

    return 'past';
};

const eventTimingStyles: Record<EventTiming, { label: string; className: string }> = {
    upcoming: {
        label: 'Akan datang',
        className: 'border-orange-800 bg-orange-800 text-white',
    },
    ongoing: {
        label: 'Sedang berlangsung',
        className: 'border-amber-200/80 bg-amber-400/95 text-amber-950 animate-pulse',
    },
    past: {
        label: 'Sudah lewat',
        className: 'border-red-200/70 bg-red-500/90 text-white',
    },
    unknown: {
        label: 'Jadwal belum ditentukan',
        className: 'border-slate-200/70 bg-slate-500/90 text-white',
    },
};

const groupMessagesByTopic = (messages?: EventMessage[]): EventMessageThread[] => {
    const threads = new Map<string, EventMessageThread>();

    (messages ?? []).forEach((message) => {
        const key = message.title.trim().toLowerCase();
        const thread = threads.get(key);

        if (thread) {
            thread.messages.unshift(message);

            return;
        }

        threads.set(key, {
            title: message.title,
            messages: [message],
            latest_at: message.created_at,
        });
    });

    return Array.from(threads.values());
};

function SearchableSelect({
    value,
    onSelect,
    external_members,
}: {
    value: string | number | null;
    onSelect: (val: string | number | null) => void;
    external_members: ExternalMember[];
}) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');

    const filteredMembers = useMemo(() => {
        return external_members
            .filter((m) =>
                (m.namalengkap || m.name || '').toLowerCase().includes(search.toLowerCase()),
            )
            .slice(0, 50);
    }, [search, external_members]);

    const selectedMember = external_members.find((m) => String(m.idjemaat ?? m.id) === String(value));

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    className="h-9 w-full justify-between px-3 text-xs font-normal"
                >
                    {selectedMember ? (
                        <span className="flex min-w-0 items-center gap-2 truncate">
                            {selectedMember.foto_url ? (
                                <img
                                    src={selectedMember.foto_url}
                                    alt=""
                                    className="h-6 w-6 shrink-0 rounded-full object-cover"
                                    onError={(event) => {
                                        event.currentTarget.style.display = 'none';
                                    }}
                                />
                            ) : null}
                            <span className="truncate">{selectedMember.namalengkap || selectedMember.name}</span>
                        </span>
                    ) : (
                        <span className="text-muted-foreground">
                            Pilih member...
                        </span>
                    )}
                    <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
                <div className="flex items-center border-b px-3">
                    <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                    <Input
                        placeholder="Cari nama..."
                        className="h-9 border-0 bg-transparent p-0 text-xs focus-visible:ring-0"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <div className="max-h-[200px] overflow-y-auto p-1">
                    <Button
                        variant="ghost"
                        className="w-full justify-start px-2 py-1.5 text-xs text-muted-foreground"
                        onClick={() => {
                            onSelect(null);
                            setOpen(false);
                        }}
                    >
                        -- Kosongkan --
                    </Button>
                    {filteredMembers.map((member) => {
                        const mId = member.idjemaat ?? member.id;
                        const mName = member.namalengkap || member.name || `Member #${mId}`;

                        return (
                            <Button
                                key={mId}
                                variant="ghost"
                                className="w-full justify-start px-2 py-1.5 text-xs"
                                onClick={() => {
                                    onSelect(mId ?? null);
                                    setOpen(false);
                                }}
                            >
                                <span className="flex items-center gap-2 truncate">
                                    {member.foto_url ? (
                                        <img
                                            src={member.foto_url}
                                            alt=""
                                            className="h-6 w-6 shrink-0 rounded-full object-cover"
                                            onError={(event) => {
                                                event.currentTarget.style.display = 'none';
                                            }}
                                        />
                                    ) : null}
                                    <span className="truncate">{mName}</span>
                                </span>
                            </Button>
                        );
                    })}
                    {filteredMembers.length === 0 && (
                        <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                            Member tidak ditemukan.
                        </div>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}

export default function Events({
    events = [],
    external_members = [],
    categories = [],
    groups = [],
    songs = [],
    can_manage_events = false,
    authorized_department_ids = [],
}: {
    events: Event[];
    external_members: ExternalMember[];
    categories: Category[];
    groups: EventGroup[];
    songs: Song[];
    can_manage_events: boolean;
    authorized_department_ids: number[];
}) {
    const isDepartmentScheduler = !can_manage_events;
    const authorizedDepartmentIds = new Set(authorized_department_ids);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editingEvent, setEditingEvent] = useState<Event | null>(null);
    const [viewingEvent, setViewingEvent] = useState<Event | null>(null);
    const [qrEvent, setQrEvent] = useState<Event | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [filtersExpanded, setFiltersExpanded] = useState(false);
    const [eventView, setEventView] = useState<'Card' | 'Grid' | 'List'>('Card');
    const [groupByCategory, setGroupByCategory] = useState(false);
    const [activeTab, setActiveTab] = useState<'basic' | 'participants' | 'rundown' | 'volunteers'>('basic');
    const [isCopyRundownModalOpen, setIsCopyRundownModalOpen] = useState(false);
    const [copyRundownSearch, setCopyRundownSearch] = useState('');
    const [selectedMemberToEnroll, setSelectedMemberToEnroll] = useState<string | number | null>(null);
    const [eventSearch, setEventSearch] = useState('');
    const [eventCategory, setEventCategory] = useState('all');
    const [eventGroup, setEventGroup] = useState('all');
    const [eventStatus, setEventStatus] = useState<'all' | 'upcoming' | 'past'>('all');
    const [eventSort, setEventSort] = useState<'date-asc' | 'date-desc' | 'title'>('date-asc');
    const [currentTime, setCurrentTime] = useState(() => new Date());
    const [messageEventId, setMessageEventId] = useState<number | null>(null);
    const messageEvent = messageEventId ? events.find((event) => event.id === messageEventId) ?? null : null;
    const [messageTitle, setMessageTitle] = useState('');
    const [messageBody, setMessageBody] = useState('');
    const [messageAttachment, setMessageAttachment] = useState<File | null>(null);
    const [messageProcessing, setMessageProcessing] = useState(false);
    const messageThreads = useMemo(() => groupMessagesByTopic(messageEvent?.messages), [messageEvent]);
    const messageTopics = useMemo(
        () => messageThreads.map((thread) => thread.title),
        [messageThreads],
    );
    const [departmentScheduleProcessing, setDepartmentScheduleProcessing] = useState(false);
    const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
    const [timeScheduleTab, setTimeScheduleTab] = useState<'worship' | 'training' | 'other'>('worship');
    const [trainingSchedules, setTrainingSchedules] = useState<Array<{ id: number; title: string; date: string; start_time: string; end_time: string }>>([
        { id: 1, title: '', date: '', start_time: '', end_time: '' },
    ]);
    const [otherSchedules, setOtherSchedules] = useState<Array<{ id: number; title: string; date: string; start_time: string; end_time: string }>>([
        { id: 1, title: '', date: '', start_time: '', end_time: '' },
    ]);

    const addScheduleItem = (type: 'training' | 'other') => {
        if (type === 'training') {
            setTrainingSchedules((current) => [
                ...current,
                { id: Date.now(), title: '', date: '', start_time: '', end_time: '' },
            ]);

            return;
        }

        setOtherSchedules((current) => [
            ...current,
            { id: Date.now(), title: '', date: '', start_time: '', end_time: '' },
        ]);
    };

    const updateScheduleItem = (
        type: 'training' | 'other',
        id: number,
        field: 'title' | 'date' | 'start_time' | 'end_time',
        value: string,
    ) => {
        if (type === 'training') {
            setTrainingSchedules((current) =>
                current.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
            );

            return;
        }

        setOtherSchedules((current) =>
            current.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
        );
    };

    const removeScheduleItem = (type: 'training' | 'other', id: number) => {
        if (type === 'training') {
            setTrainingSchedules((current) => current.filter((item) => item.id !== id));

            return;
        }

        setOtherSchedules((current) => current.filter((item) => item.id !== id));
    };

    useEffect(() => {
        const timer = window.setInterval(() => setCurrentTime(new Date()), 30_000);

        return () => window.clearInterval(timer);
    }, []);

    const { data, setData, reset, processing, errors } = useForm({
        title: '',
        date: undefined as Date | undefined,
        time: '',
        attendance_start_time: '',
        location: '',
        address: '',
        category: '',
        attendance_type: 'volunteer' as 'volunteer' | 'class_participant',
        total_sessions: 1,
        expected: 0,
        image: null as File | null,
        volunteers: [] as Volunteer[],
        rundown_segments: [] as EventRundownSegment[],
        sessions: [] as EventSession[],
        participants: [] as EventParticipant[],
        training_schedules: [] as EventScheduleItem[],
        other_schedules: [] as EventScheduleItem[],
    });

    useEffect(() => {
        setData(
            'training_schedules',
            trainingSchedules.map(({ title, date, start_time, end_time }) => ({
                title,
                date,
                start_time,
                end_time,
            })),
        );
    }, [trainingSchedules, setData]);

    useEffect(() => {
        setData(
            'other_schedules',
            otherSchedules.map(({ title, date, start_time, end_time }) => ({
                title,
                date,
                start_time,
                end_time,
            })),
        );
    }, [otherSchedules, setData]);

    const fieldError = (field: string) => clientErrors[field] || errors[field as keyof typeof errors];

    const clearFieldError = (field: string) => {
        if (clientErrors[field]) {
            setClientErrors((current) => {
                const next = { ...current };
                delete next[field];

                return next;
            });
        }
    };

    const volunteerGroups = useMemo(() => {
        const selectedCategory = categories.find((c) => c.name === data.category);

        if (!selectedCategory) {
return [];
}

        const groups: Record<string, CategoryRole[]> = {};
        selectedCategory.roles
.filter((role) => can_manage_events || authorized_department_ids.includes(role.department.id))
.forEach((role) => {
    const dept = role.department.name;

    if (!groups[dept]) {
        groups[dept] = [];
    }

    groups[dept].push(role);
});

        return Object.entries(groups).map(([category, roles]) => ({
category,
roles,
        }));
    }, [data.category, categories, can_manage_events, authorized_department_ids]);

    const getVolunteer = (category: string, roleName: string, roleId: number) => {
        const v = data.volunteers.find(
            (v) => (v.role_id === roleId) || (v.role_category === category && v.role_name === roleName && !v.role_id),
        );

        return v;
    };

    const setVolunteerValue = (
        category: string,
        roleName: string,
        memberId: string | number | null,
        roleId: number,
    ) => {
        const otherVolunteers = data.volunteers.filter(
            (v) => !(v.role_id === roleId),
        );

        if (memberId === null) {
            setData('volunteers', otherVolunteers);
        } else {
            setData('volunteers', [
                ...otherVolunteers,
                {
                    member_id: memberId,
                    role_category: category,
                    role_name: roleName,
                    role_id: roleId,
                },
            ]);
        }
    };

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];

        if (file) {
            if (file.size > 2 * 1024 * 1024) {
                toast.error('Ukuran gambar maksimal 2 MB.');
                e.target.value = '';

                return;
            }

            setData('image', file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setImagePreview(reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };

    const addRundownSegment = () => {
        const nextIndex = data.rundown_segments.length;

        setData('rundown_segments', [
            ...data.rundown_segments,
            {
                title: '',
                phase: defaultRundownPhase(nextIndex),
                duration_seconds: 0,
                items: [],
            },
        ]);
    };

    const removeRundownSegment = (index: number) => {
        setData(
            'rundown_segments',
            data.rundown_segments.filter((_, i) => i !== index),
        );
    };

    const updateRundownSegment = (
        index: number,
        updates: Partial<EventRundownSegment>,
    ) => {
        setData(
            'rundown_segments',
            data.rundown_segments.map((s, i) =>
                i === index ? { ...s, ...updates } : s,
            ),
        );
    };

    const addRundownItem = (segmentIndex: number) => {
        setData(
            'rundown_segments',
            data.rundown_segments.map((segment, index) =>
                index === segmentIndex
                    ? {
                          ...segment,
                          items: [...segment.items, { title: '', duration_seconds: 0 }],
                      }
                    : segment,
            ),
        );
    };

    const removeRundownItem = (segmentIndex: number, itemIndex: number) => {
        setData(
            'rundown_segments',
            data.rundown_segments.map((segment, index) =>
                index === segmentIndex
                    ? {
                          ...segment,
                          items: segment.items.filter((_, item) => item !== itemIndex),
                      }
                    : segment,
            ),
        );
    };

    const updateRundownItem = (
        segmentIndex: number,
        itemIndex: number,
        updates: Partial<EventRundownItem>,
    ) => {
        setData(
            'rundown_segments',
            data.rundown_segments.map((segment, index) =>
                index === segmentIndex
                    ? {
                          ...segment,
                          items: segment.items.map((item, index) =>
                              index === itemIndex ? { ...item, ...updates } : item,
                          ),
                      }
                    : segment,
            ),
        );
    };

    const [rundownDrag, setRundownDrag] = useState<RundownDragSource | null>(null);
    const [rundownDropSegment, setRundownDropSegment] = useState<number | null>(null);
    const [rundownDropItem, setRundownDropItem] = useState<{
        segmentIndex: number;
        itemIndex: number;
    } | null>(null);

    const resetRundownDrag = () => {
        setRundownDrag(null);
        setRundownDropSegment(null);
        setRundownDropItem(null);
    };

    const moveRundownSegment = (from: number, to: number) => {
        if (from === to) {
            return;
        }

        const next = [...data.rundown_segments];
        const [moved] = next.splice(from, 1);

        if (!moved) {
            return;
        }

        next.splice(to, 0, moved);
        setData('rundown_segments', next);
    };

    const moveRundownItem = (segmentIndex: number, from: number, to: number) => {
        if (from === to) {
            return;
        }

        setData(
            'rundown_segments',
            data.rundown_segments.map((segment, index) => {
                if (index !== segmentIndex) {
                    return segment;
                }

                const items = [...segment.items];
                const [moved] = items.splice(from, 1);

                if (!moved) {
                    return segment;
                }

                items.splice(to, 0, moved);

                return { ...segment, items };
            }),
        );
    };

    const minutesToSeconds = (val: string) => {
        const num = parseFloat(val);

        return isNaN(num) ? 0 : Math.round(num * 60);
    };

    const secondsToMinutesInput = (seconds: number) => {
        return seconds === 0 ? '' : (seconds / 60).toString();
    };

    const formatDuration = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;

        if (h > 0) {
return `${h}j ${m}m`;
}

        if (m > 0) {
return `${m}m ${s > 0 ? s + 'd' : ''}`;
}

        return `${s}d`;
    };

    const getItemTotalSeconds = (segment: EventRundownSegment) => {
        return segment.items.reduce((acc, item) => acc + item.duration_seconds, 0);
    };

    const getRundownTotalSeconds = (segments: EventRundownSegment[]) => {
        return segments.reduce((acc, s) => acc + getItemTotalSeconds(s), 0);
    };

    const copyRundownSources = useMemo(() => {
        const query = copyRundownSearch.trim().toLowerCase();

        return events
            .filter((event) => event.id !== editingEvent?.id)
            .filter((event) => (event.rundown_segments?.length ?? 0) > 0)
            .filter((event) =>
                query === ''
                    ? true
                    : event.title.toLowerCase().includes(query) ||
                      (event.date ?? '').toLowerCase().includes(query),
            )
            .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
    }, [events, editingEvent, copyRundownSearch]);

    const copyRundownFromEvent = (source: Event) => {
        const segments: EventRundownSegment[] = (source.rundown_segments ?? []).map((segment) => ({
            title: segment.title,
            phase:
                segment.phase === 'before' || segment.phase === 'after'
                    ? segment.phase
                    : 'during',
            duration_seconds: segment.duration_seconds || 0,
            items: (segment.items ?? []).map((item) => ({
                title: item.title,
                duration_seconds: item.duration_seconds || 0,
                song_id: item.song_id ?? null,
                song_arrangement_id: item.song_arrangement_id ?? null,
                song: item.song ?? null,
                arrangement: item.arrangement ?? null,
            })),
        }));

        if (segments.length === 0) {
            toast.error('Event sumber belum memiliki rundown.');

            return;
        }

        setData('rundown_segments', segments);
        setIsCopyRundownModalOpen(false);
        setCopyRundownSearch('');
        toast.success(`Rundown dari "${source.title}" berhasil disalin.`);
    };

    const handleDepartmentScheduleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (!editingEvent) {
            toast.error('Event tidak ditemukan untuk penjadwalan.');

            return;
        }

        const category = categories.find((item) => item.name === editingEvent.category);
        const permittedRoleIds = new Set(
            (category?.roles ?? [])
                .filter((role) => authorizedDepartmentIds.has(role.department.id))
                .map((role) => role.id),
        );
        const assignments = data.volunteers.filter(
            (volunteer) => volunteer.role_id !== undefined && permittedRoleIds.has(volunteer.role_id),
        );

        router.post(`/events/${editingEvent.id}/volunteers`, {
            volunteers: JSON.stringify(assignments),
        }, {
            preserveScroll: true,
            onStart: () => setDepartmentScheduleProcessing(true),
            onSuccess: () => {
                setClientErrors({});
                setIsAddModalOpen(false);
                setEditingEvent(null);
                reset();
            },
            onError: (formErrors) => {
                setClientErrors(formErrors as Record<string, string>);
                toast.error('Penjadwalan gagal disimpan. Periksa kembali hak akses dan data anggota.');
            },
            onFinish: () => setDepartmentScheduleProcessing(false),
        });
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        setData('training_schedules', trainingSchedules.map(({ title, date, start_time, end_time }) => ({
            title,
            date,
            start_time,
            end_time,
        })));
        setData('other_schedules', otherSchedules.map(({ title, date, start_time, end_time }) => ({
            title,
            date,
            start_time,
            end_time,
        })));

        const requiredErrors: Record<string, string> = {};

        if (!data.title.trim()) {
requiredErrors.title = 'Nama event wajib diisi.';
}

        if (!data.category) {
requiredErrors.category = 'Kategori wajib dipilih.';
}

        if (!data.date) {
requiredErrors.date = 'Tanggal wajib dipilih.';
}

        if (!data.time) {
requiredErrors.time = 'Waktu mulai wajib diisi.';
}

        if (!data.location.trim()) {
requiredErrors.location = 'Lokasi wajib diisi.';
}

        if (!data.address.trim()) {
requiredErrors.address = 'Alamat lengkap wajib diisi.';
}

        if (data.expected === undefined || data.expected === null || Number.isNaN(data.expected)) {
            requiredErrors.expected = 'Target peserta wajib diisi.';
        }

        setClientErrors(requiredErrors);

        if (Object.keys(requiredErrors).length > 0) {
            toast.error('Lengkapi semua field wajib sebelum membuat event.');

            return;
        }

        const url = editingEvent ? `/events/${editingEvent.id}` : '/events';

        const formData = new FormData();
        formData.append('title', data.title);

        if (data.date) {
formData.append('date', format(data.date, 'yyyy-MM-dd'));
}

        formData.append('time', data.time);
        formData.append('attendance_start_time', data.attendance_start_time);
        formData.append('location', data.location);
        formData.append('address', data.address);
        formData.append('category', data.category);
        formData.append('attendance_type', data.attendance_type);
        formData.append('total_sessions', data.total_sessions.toString());
        formData.append('expected', data.expected.toString());

        if (data.image) {
formData.append('image', data.image);
}

        // JSON-stringify arrays to prevent FormData duplication
        formData.append('volunteers', JSON.stringify(data.volunteers));
        formData.append('sessions', JSON.stringify(data.sessions));
        formData.append('participants', JSON.stringify(data.participants));
        formData.append('training_schedules', JSON.stringify(data.training_schedules));
        formData.append('other_schedules', JSON.stringify(data.other_schedules));

        const segmentsPayload = data.rundown_segments.map((s) => ({
            ...s,
            duration_seconds: getItemTotalSeconds(s),
        }));
        formData.append('rundown_segments', JSON.stringify(segmentsPayload));

        // Spoof PUT method for updates
        if (editingEvent) {
formData.append('_method', 'PUT');
}

        router.post(url, formData, {
            onSuccess: () => {
                setClientErrors({});
                setIsAddModalOpen(false);
                setEditingEvent(null);
                setImagePreview(null);
                reset();
            },
            onError: (formErrors) => {
                setClientErrors(formErrors as Record<string, string>);
                const imageError = formErrors.image;

                if (imageError) {
                    toast.error(imageError);
                }
            },
        });
    };

    useEffect(() => {
        if (editingEvent) {
            // Rehydrate volunteers with role IDs by matching roles in the category
            const selectedCategory = categories.find(c => c.name === editingEvent.category);
            const roles = selectedCategory ? selectedCategory.roles : [];

            // Track used role IDs to handle duplicate role names correctly
            const usedRoleIds = new Set<number>();

            const rehydratedVolunteers = editingEvent.volunteers.filter((v) => !['declined', 'rejected'].includes(v.response_status ?? '')).map((v) => {
                const matchingRole = roles.find(r =>
                    r.role_name === v.role_name &&
                    r.department.name === v.role_category &&
                    !usedRoleIds.has(r.id)
                );

                if (matchingRole) {
                    usedRoleIds.add(matchingRole.id);
                }

                return {
                    member_id: v.member_id,
                    role_category: v.role_category,
                    scheduled_by_name: v.scheduled_by_name,
                    role_name: v.role_name,
                    role_id: matchingRole ? matchingRole.id : undefined,
                };
            });

            const trainingData = (editingEvent.training_schedules ?? []).map((item, index) => ({
                id: Number(item.id ?? index + 1),
                title: item.title ?? '',
                date: item.date ?? '',
                start_time: item.start_time ?? '',
                end_time: item.end_time ?? '',
            }));

            const otherData = (editingEvent.other_schedules ?? []).map((item, index) => ({
                id: Number(item.id ?? index + 1),
                title: item.title ?? '',
                date: item.date ?? '',
                start_time: item.start_time ?? '',
                end_time: item.end_time ?? '',
            }));

            setTrainingSchedules(trainingData.length ? trainingData : [{ id: 1, title: '', date: '', start_time: '', end_time: '' }]);
            setOtherSchedules(otherData.length ? otherData : [{ id: 1, title: '', date: '', start_time: '', end_time: '' }]);

            setData({
                title: editingEvent.title,
                date: editingEvent.date ? new Date(editingEvent.date) : undefined,
                time: editingEvent.time || '',
                attendance_start_time: editingEvent.attendance_start_time || '',
                location: editingEvent.location || '',
                address: editingEvent.address || '',
                category: editingEvent.category,
                attendance_type: editingEvent.attendance_type || 'volunteer',
                total_sessions: editingEvent.total_sessions || 1,
                expected: editingEvent.expected,
                image: null,
                volunteers: rehydratedVolunteers,
                sessions: editingEvent.sessions || [],
                participants: editingEvent.participants || [],
                training_schedules: trainingData.map(({ title, date, start_time, end_time }) => ({
                    title,
                    date,
                    start_time,
                    end_time,
                })),
                other_schedules: otherData.map(({ title, date, start_time, end_time }) => ({
                    title,
                    date,
                    start_time,
                    end_time,
                })),
                rundown_segments:
                    editingEvent.rundown_segments?.map((segment) => ({
                        title: segment.title,
                        phase: segment.phase || 'during',
                        duration_seconds: segment.duration_seconds || 0,
                        items:
                            segment.items?.map((item) => ({
                                title: item.title,
                                duration_seconds: item.duration_seconds || 0,
                                song_id: item.song_id || null,
                                song_arrangement_id: item.song_arrangement_id || null,
                                song: item.song || null,
                                arrangement: item.arrangement || null,
                            })) || [],
                    })) || [],
            });
            setImagePreview(getEventImageUrl(editingEvent.image_path));
            setIsAddModalOpen(true);
        }
    }, [editingEvent, categories]);

    const [rundownEvent, setRundownEvent] = useState<Event | null>(null);
    const [rundownNow, setRundownNow] = useState(() => Date.now());

    useEffect(() => {
        const interval = window.setInterval(() => setRundownNow(Date.now()), 1000);

        return () => window.clearInterval(interval);
    }, []);

    useEffect(() => {
        if (!rundownEvent) {
return;
}

        const refreshedEvent = events.find((event) => event.id === rundownEvent.id);

        if (refreshedEvent && refreshedEvent !== rundownEvent) {
            setRundownEvent(refreshedEvent);
        }
    }, [events, rundownEvent]);

    const rundownTotalSeconds = useMemo(() => {
        if (!rundownEvent) {
            return 0;
        }

        return getRundownTotalSeconds(rundownEvent.rundown_segments);
    }, [rundownEvent]);

    const liveSession = rundownEvent?.live_session;
    const currentSegmentIndex = liveSession?.current_segment_index ?? 0;
    const currentItemIndex = liveSession?.current_item_index ?? 0;
    const activeSegment = rundownEvent?.rundown_segments[currentSegmentIndex];
    const activeItem = activeSegment?.items[currentItemIndex];
    const activeItemDuration = activeItem?.duration_seconds ?? 0;
    const elapsedSeconds = liveSession?.item_started_at && liveSession.status === 'running'
        ? Math.max(0, Math.floor((rundownNow - new Date(liveSession.item_started_at).getTime()) / 1000))
        : 0;
    const overdueSeconds = Math.max(0, elapsedSeconds - activeItemDuration);

    const rundownTimerPlan = useMemo(() => {
        if (!rundownEvent) {
            return [];
        }

        let currentTime = 0;

        return rundownEvent.rundown_segments.map((s, i) => {
            const startsAt = currentTime;
            const endsAt = startsAt + s.duration_seconds;
            currentTime = endsAt;

            return {
                ...s,
                index: i,
                startsAt,
                endsAt,
                duration: s.duration_seconds,
            };
        });
    }, [rundownEvent]);

    const filteredEvents = useMemo(() => {
        const normalizedSearch = eventSearch.trim().toLowerCase();
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        return events
            .filter((event) => {
                const matchesSearch =
                    !normalizedSearch ||
                    [event.title, event.category, event.location, event.address].some(
                        (value) => value?.toLowerCase().includes(normalizedSearch),
                    );
                const matchesCategory =
                    eventCategory === 'all' || (event.category?.trim() || 'Tanpa kategori') === eventCategory;
                const eventCategoryRecord = categories.find((category) => category.name === event.category);
                const matchesGroup =
                    eventGroup === 'all' || (eventCategoryRecord?.group_name || 'Umum') === eventGroup;
                const timing = getEventTiming(event, currentTime);
                const matchesStatus = eventStatus === 'all' || timing === eventStatus;

                return matchesSearch && matchesCategory && matchesGroup && matchesStatus;
            })
            .sort((firstEvent, secondEvent) => {
                if (eventSort === 'title') {
                    return firstEvent.title.localeCompare(secondEvent.title, 'id') || firstEvent.id - secondEvent.id;
                }

                const firstDate = firstEvent.date
                    ? new Date(
                          `${firstEvent.date}T${firstEvent.time || '00:00:00'}`,
                      ).getTime()
                    : 0;
                const secondDate = secondEvent.date
                    ? new Date(
                          `${secondEvent.date}T${secondEvent.time || '00:00:00'}`,
                      ).getTime()
                    : 0;

                if (eventSort === 'date-asc') {
                    const firstIsPast = firstDate < today.getTime();
                    const secondIsPast = secondDate < today.getTime();

                    if (firstIsPast !== secondIsPast) {
                        return firstIsPast ? 1 : -1;
                    }

                    if (firstIsPast) {
                        return secondDate - firstDate || firstEvent.id - secondEvent.id;
                    }

                    return firstDate - secondDate || firstEvent.id - secondEvent.id;
                }

                return secondDate - firstDate || secondEvent.id - firstEvent.id;
            });
    }, [categories, currentTime, eventCategory, eventGroup, eventSearch, eventSort, eventStatus, events]);

    const eventSections = useMemo(() => {
        const periods = { current: new Map<string, Event[]>(), past: new Map<string, Event[]>() };
        for (const event of filteredEvents) {
            const period = getEventTiming(event, currentTime) === 'past' ? periods.past : periods.current;
            const category = groupByCategory ? event.category?.trim() || 'Tanpa kategori' : 'Semua event';
            if (!period.has(category)) period.set(category, []);
            period.get(category)!.push(event);
        }
        return Object.entries(periods).flatMap(([period, groups]) =>
            Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b, 'id'))
                .map(([category, entries], index) => ({
                    period, category, entries, startsPast: period === 'past' && index === 0,
                })),
        );
    }, [currentTime, filteredEvents, groupByCategory]);

    const categoryOptions = useMemo(() => {
        const names = new Set(categories.filter((category) =>
            eventGroup === 'all' || (category.group_name || 'Umum') === eventGroup,
        ).map((category) => category.name));
        for (const event of events) {
            const record = categories.find((category) => category.name === event.category);
            if (eventGroup === 'all' || (record?.group_name || 'Umum') === eventGroup) {
                names.add(event.category?.trim() || 'Tanpa kategori');
            }
        }
        return Array.from(names).sort((a, b) => a.localeCompare(b, 'id'));
    }, [categories, eventGroup, events]);

    const eventGroups = useMemo(() => {
        return Array.from(new Set([
            ...groups.map((group) => group.name),
            ...categories.map((category) => category.group_name || 'Umum'),
        ])).sort((first, second) =>
            first.localeCompare(second, 'id'),
        );
    }, [categories, groups]);

    const hasActiveEventFilters =
        Boolean(eventSearch.trim()) ||
        eventGroup !== 'all' ||
        eventCategory !== 'all' ||
        eventStatus !== 'all' ||
        eventSort !== 'date-asc';

    const resetEventFilters = () => {
        setEventSearch('');
        setEventCategory('all');
        setEventGroup('all');
        setEventStatus('all');
        setEventSort('date-asc');
    };

    const openAddEventForCategory = (categoryName?: string) => {
        setEditingEvent(null);
        reset();
        setImagePreview(null);
        setActiveTab('basic');

        if (categoryName) {
            setData('category', categoryName);
        }

        setIsAddModalOpen(true);
    };

    const upcomingEventCount = events.filter((event) => getEventTiming(event, currentTime) === 'upcoming').length;
    const pastEventCount = events.filter((event) => getEventTiming(event, currentTime) === 'past').length;

    return (
        <>
            <Head title="Manajemen Event" />

            <div className="flex min-w-0 flex-col gap-4 px-3 py-4 sm:gap-8 sm:p-6 lg:p-10">
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <h2 className="text-xl font-extrabold sm:text-3xl tracking-tight text-foreground/90">
                            Manajemen Event
                        </h2>
                        <p className="mt-1 hidden text-sm text-muted-foreground sm:block">
                            Jadwal pelayanan, penugasan volunteer, dan absensi
                            event.
                        </p>
                    </div>
                    {can_manage_events && (
                        <Button
                            onClick={() =>
                                openAddEventForCategory(
                                    categories.find(
                                        (category) =>
                                            category.name === eventCategory,
                                    )?.name,
                                )
                            }
                            className="h-11 shrink-0 gap-1.5 px-3 sm:gap-2 sm:px-6 shadow-lg shadow-primary/20 transition-all duration-300 hover:shadow-primary/40 active:scale-95"
                        >
                            <Plus className="h-5 w-5" />
                            <span className="sm:hidden">Tambah</span><span className="hidden sm:inline">Tambah Event Baru</span>
                        </Button>
                    )}
                </div>

                <div role="group" aria-label="Filter status event" className="grid grid-cols-3 gap-2 sm:gap-3">
                    {([
                        { value: 'all', label: 'Semua', count: events.length, icon: CalendarDays },
                        { value: 'upcoming', label: 'Mendatang', count: upcomingEventCount, icon: CalendarIcon },
                        { value: 'past', label: 'Berlalu', count: pastEventCount, icon: CheckCircle2 },
                    ] as const).map(({ value, label, count, icon: Icon }) => {
                        const selected = eventStatus === value;

                        return (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => setEventStatus(value)}
                                className={cn(
                                    "relative flex min-w-0 flex-col items-start gap-1 rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5",
                                    selected
                                        ? "border-orange-800 bg-orange-800 text-white shadow-sm dark:border-orange-300 dark:bg-orange-300 dark:text-orange-950"
                                        : "border-border bg-card text-card-foreground hover:border-primary hover:bg-muted/50",
                                )}
                            >
                                <span className="text-xs font-semibold sm:text-sm">{label}</span>
                                <span className="text-2xl leading-none font-bold tabular-nums">{count}</span>
                                <Icon aria-hidden="true" className="absolute right-3 bottom-3 size-4 opacity-75 sm:right-5 sm:size-5" />
                            </button>
                        );
                    })}
                </div>

                <section className="space-y-4" aria-label="Filter daftar event">
                    <div className="rounded-2xl border border-border/60 bg-card/80 p-3 sm:p-4 shadow-sm backdrop-blur-sm lg:p-5">
                        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-1 sm:gap-4">
                            <div className="relative min-w-0 flex-1">
                                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    value={eventSearch}
                                    onChange={(e) =>
                                        setEventSearch(e.target.value)
                                    }
                                    placeholder="Cari nama, kategori, atau lokasi event..."
                                    aria-label="Cari event"
                                    className="h-11 rounded-xl border-border/60 bg-background pr-10 pl-10"
                                />
                                {eventSearch && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Hapus pencarian"
                                        className="absolute top-1/2 right-1 h-9 w-9 -translate-y-1/2 rounded-lg text-muted-foreground hover:text-foreground"
                                        onClick={() => setEventSearch('')}
                                    >
                                        <X className="h-4 w-4" />
                                    </Button>
                                )}
                            </div>
                            <Button type="button" variant="outline" className="h-11 gap-1.5 sm:hidden"
                                aria-controls="event-filters" aria-expanded={filtersExpanded}
                                onClick={() => setFiltersExpanded(!filtersExpanded)}>
                                <SlidersHorizontal className="size-4" />
                                Filter
                                {(eventCategory !== 'all' || eventGroup !== 'all' || eventSort !== 'date-asc') && (
                                    <span className="size-2 rounded-full bg-primary"><span className="sr-only">Filter aktif</span></span>
                                )}
                            </Button>
                            <div id="event-filters" className={cn("col-span-full grid-cols-1 gap-2 sm:grid sm:grid-cols-3 sm:gap-3", filtersExpanded ? "grid" : "hidden")}>
                                <Select
                                    value={eventGroup}
                                    onValueChange={(value) => {
                                        setEventGroup(value);
                                        setEventCategory('all');
                                    }}
                                >
                                    <SelectTrigger
                                        aria-label="Grup event"
                                        className="h-11 w-full rounded-xl bg-background"
                                    >
                                        <SelectValue placeholder="Semua grup" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            Semua grup
                                        </SelectItem>
                                        {eventGroups.map((group) => (
                                            <SelectItem
                                                key={group}
                                                value={group}
                                            >
                                                {group}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <Select
                                    value={eventCategory}
                                    onValueChange={setEventCategory}
                                >
                                    <SelectTrigger
                                        aria-label="Kategori event"
                                        className="h-11 w-full rounded-xl bg-background"
                                    >
                                        <SelectValue placeholder="Semua kategori" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            Semua kategori
                                        </SelectItem>
                                        {categoryOptions.map((name) => (
                                            <SelectItem key={name} value={name}>
                                                {name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <Select
                                    value={eventSort}
                                    onValueChange={(value) =>
                                        setEventSort(value as typeof eventSort)
                                    }
                                >
                                    <SelectTrigger
                                        aria-label="Urutan event"
                                        className="h-11 w-full rounded-xl bg-background"
                                    >
                                        <SelectValue placeholder="Urutkan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="date-desc">
                                            Tanggal terbaru
                                        </SelectItem>
                                        <SelectItem value="date-asc">
                                            Tanggal terdekat
                                        </SelectItem>
                                        <SelectItem value="title">
                                            Nama A-Z
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2 text-xs sm:mt-4 sm:border-t sm:border-border/50 sm:pt-4">
                            <p
                                aria-live="polite"
                                className="text-muted-foreground"
                            >
                                Menampilkan{' '}
                                <span className="font-bold text-foreground">
                                    {filteredEvents.length}
                                </span>{' '}
                                dari{' '}
                                <span className="font-bold text-foreground">
                                    {events.length}
                                </span>{' '}
                                event
                            </p>
                            {hasActiveEventFilters && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={resetEventFilters}
                                    className="col-span-full h-11 w-fit gap-2 px-2 sm:h-8 text-xs text-primary hover:text-primary"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Reset filter
                                </Button>
                            )}
                        </div>
                    </div>
                </section>

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-xl font-semibold tracking-tight">
                        Daftar event
                    </h2>
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                        <input type="checkbox" checked={groupByCategory}
                            onChange={(e) => setGroupByCategory(e.target.checked)} />
                        Per kategori
                    </label>
                    <div role="group" aria-label="Tampilan event" className="grid w-full grid-cols-3 rounded-lg border bg-muted/40 p-1 sm:w-auto">
                        {(['Card', 'Grid', 'List'] as const).map((view) => (
                            <Button key={view} size="sm" className="min-h-11 sm:min-h-0"
                                variant={view === eventView ? 'secondary' : 'ghost'}
                                aria-pressed={view === eventView} onClick={() => setEventView(view)}>
                                {view}
                            </Button>
                        ))}
                    </div>
                </div>

                {filteredEvents.length > 0 &&
                    eventSections.map(({ period, category, entries, startsPast }) => (
                        <section
                            key={period + category}
                            aria-label={category}
                            className="min-w-0 space-y-2"
                        >
                            {startsPast && (
                                <h2 className="flex items-center gap-3 py-2 text-sm font-semibold text-muted-foreground">
                                    Event yang sudah lewat <span className="h-px flex-1 bg-border" />
                                </h2>
                            )}
                            {groupByCategory && (
                                <h3 className="flex items-center gap-2 px-1 pb-2 sm:border-b sm:bg-muted/40 sm:px-5 sm:py-3 font-semibold">
                                    {category}
                                    <Badge variant="outline">
                                        {entries.length}
                                    </Badge>
                                </h3>
                            )}
                            <ul className={cn("grid gap-3", eventView === 'Grid' && "grid-cols-2 xl:grid-cols-4", eventView === 'Card' && "md:grid-cols-2 xl:grid-cols-3", eventView === 'List' && "gap-0 divide-y rounded-xl border bg-card")}>
                                {entries.map((event) => {
                                    const timing = getEventTiming(
                                        event,
                                        currentTime,
                                    );
                                    const status = eventTimingStyles[timing];
                                    const image = getEventImageUrl(
                                        event.image_path,
                                    );
                                    const canSchedule =
                                        can_manage_events ||
                                        categories
                                            .find(
                                                (item) =>
                                                    item.name ===
                                                    event.category,
                                            )
                                            ?.roles.some((role) =>
                                                authorizedDepartmentIds.has(
                                                    role.department.id,
                                                ),
                                            );
                                    const isCard = eventView === 'Card';
                                    const isPast = timing === 'past';
                                    const scheduledDate = event.date ? new Date(event.date + 'T00:00:00') : null;
                                    const actions = [
                                        { label: 'Kode QR', icon: QrCode, open: () => setQrEvent(event) },
                                        ...(event.can_view_rundown ? [{
                                            label: 'Rundown',
                                            icon: ScrollText,
                                            open: () => router.get(`/events/${event.id}/rundown-report`),
                                        }] : []),
                                        ...(can_manage_events ? [{
                                            label: 'Kirim Pesan',
                                            icon: MessageSquare,
                                            open: () => {
                                                setMessageEventId(event.id);
                                                setMessageTitle('');
                                                setMessageBody('');
                                                setMessageAttachment(null);
                                            },
                                        }] : []),
                                    ];

                                    return (
                                        <li
                                            key={event.id}
                                            className={cn(
                                                "flex min-w-0 gap-3",
                                                isCard ? "flex-col overflow-hidden rounded-2xl border border-border/75 bg-card shadow-sm transition-shadow hover:shadow-md" :
                                                eventView === 'List' ? "flex-col p-3 md:flex-row md:items-center md:justify-between" : "flex-col rounded-xl border bg-card p-3 shadow-sm",
                                            )}
                                        >
                                            <div className={cn("flex min-w-0 flex-1 gap-3", isCard ? "flex-col" : "items-start")}>
                                                {isCard && (
                                                    <div className={cn(
                                                        "relative isolate h-36 overflow-hidden bg-linear-to-br sm:h-40",
                                                        isPast ? "from-slate-800 via-slate-700 to-stone-500" : "from-orange-950 via-orange-900 to-stone-700",
                                                    )}>
                                                        <img
                                                            src={image || '/images/elshaddai-church-cover.jpg'}
                                                            alt={image ? '' : 'Elshaddai Church'}
                                                            loading="lazy"
                                                            className={cn("absolute inset-0 size-full object-cover", isPast && "grayscale brightness-90")}
                                                        />
                                                        <div aria-hidden="true" className="absolute inset-0 bg-linear-to-t from-black/35 to-transparent" />
                                                        <span className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-white bg-slate-950/85">
                                                            {isPast ? <CheckCircle2 aria-hidden="true" className="size-3.5" /> :
                                                                <span aria-hidden="true" className={cn("size-1.5 rounded-full", timing === 'ongoing' ? "bg-amber-300" : timing === 'upcoming' ? "bg-orange-300" : "bg-slate-300")} />}
                                                            {status.label}
                                                        </span>
                                                        {scheduledDate && (
                                                            <time dateTime={event.date ?? undefined} className={cn(
                                                                "absolute bottom-3 left-4 flex flex-col rounded-lg px-3 py-2 text-center shadow-sm",
                                                                timing === 'upcoming' ? "bg-orange-800 text-white" : isPast ? "bg-slate-100 text-slate-700" : "bg-white text-stone-900",
                                                            )}>
                                                                <span className="text-2xl leading-none font-semibold tracking-tight tabular-nums">{format(scheduledDate, 'dd')}</span>
                                                                <span className="mt-1 text-[10px] leading-none font-semibold tracking-wide uppercase">{format(scheduledDate, 'MMM yyyy', { locale: id })}</span>
                                                            </time>
                                                        )}
                                                    </div>
                                                )}
                                                <div className={cn("min-w-0", isCard ? "space-y-2 px-4 pt-1 sm:px-5" : "space-y-1.5")}>
                                                    {isCard && !groupByCategory && (
                                                        <p className="break-words text-xs font-medium tracking-wide text-muted-foreground">{event.category?.trim() || 'Tanpa kategori'}</p>
                                                    )}
                                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                        <button
                                                            type="button"
                                                            className={cn("max-w-full text-left font-semibold break-words hover:underline", isCard && "text-xl leading-tight tracking-tight")}
                                                            onClick={() =>
                                                                setViewingEvent(
                                                                    event,
                                                                )
                                                            }
                                                        >
                                                            {event.title}
                                                        </button>
                                                        {!isCard && <Badge className={status.className}>{status.label}</Badge>}
                                                    </div>
                                                    <div className="flex flex-col items-start gap-1.5 break-words sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1 text-xs text-muted-foreground">
                                                        {!isCard && !groupByCategory && (
                                                            <span>
                                                                {event.category?.trim() ||
                                                                    'Tanpa kategori'}
                                                            </span>
                                                        )}
                                                        {isCard && event.time && <span className="inline-flex items-center gap-1.5"><Timer className="size-3.5" />{event.time.slice(0, 5)}</span>}
                                                        {!isCard && scheduledDate && (
                                                            <span className="inline-flex items-center gap-1">
                                                                <CalendarDays className="size-3.5" />
                                                                {format(
                                                                    scheduledDate,
                                                                    'dd MMM yyyy',
                                                                    {
                                                                        locale: id,
                                                                    },
                                                                )}
                                                                {event.time &&
                                                                    ' · ' +
                                                                        event.time.slice(
                                                                            0,
                                                                            5,
                                                                        )}
                                                            </span>
                                                        )}
                                                        {event.location && (
                                                            <span className="inline-flex items-center gap-1">
                                                                <MapPin className="size-3.5 shrink-0" />
                                                                {event.location}
                                                            </span>
                                                        )}
                                                        <span className="inline-flex items-center gap-1">
                                                            {isCard && <Users className="size-3.5" />}
                                                            {
                                                                event.volunteers
                                                                    .length
                                                            }{' '}
                                                            volunteer
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className={cn("flex flex-wrap items-center justify-end gap-1 max-sm:[&_button]:min-h-11 max-sm:[&_button]:min-w-11", isCard ? "px-4 sm:px-5" : eventView === 'List' ? "md:max-w-[50%]" : "border-t pt-2")}>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    aria-label={`Lihat detail ${event.title}`}
                                                    onClick={() => setViewingEvent(event)}
                                                >
                                                    Lihat detail
                                                </Button>
                                                {timing === 'ongoing' &&
                                                    can_manage_events && (
                                                        <Button
                                                            size="sm"
                                                            onClick={() =>
                                                                router.get(
                                                                    '/live-events',
                                                                    {
                                                                        event_id:
                                                                            event.id,
                                                                    },
                                                                )
                                                            }
                                                        >
                                                            Kelola live
                                                        </Button>
                                                    )}
                                                {canSchedule && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => {
                                                            setActiveTab(
                                                                isDepartmentScheduler
                                                                    ? 'volunteers'
                                                                    : 'basic',
                                                            );
                                                            setEditingEvent(
                                                                event,
                                                            );
                                                        }}
                                                    >
                                                        <Pencil className="size-4" />
                                                        {isDepartmentScheduler
                                                            ? 'Atur jadwal'
                                                            : 'Edit'}
                                                    </Button>
                                                )}
                                                {!isCard && actions.map(({ label, icon: Icon, open }) => (
                                                    <Button key={label} type="button" variant="ghost" size="sm" onClick={open}>
                                                        <Icon aria-hidden="true" />{label}
                                                    </Button>
                                                ))}
                                                {can_manage_events && (
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="text-destructive hover:text-destructive"
                                                        aria-label={`Hapus event ${event.title}`}
                                                        title="Hapus event"
                                                        onClick={() => {
                                                            if (window.confirm(`Hapus event "${event.title}"? Data rundown, volunteer, dan absensi terkait juga akan dihapus.`)) {
                                                                router.delete(`/events/${event.id}`, { preserveScroll: true });
                                                            }
                                                        }}
                                                    >
                                                        <Trash2 aria-hidden="true" />
                                                    </Button>
                                                )}
                                            </div>
                                            {eventView === 'Card' && (
                                                <div role="group" aria-label={`Pintasan untuk ${event.title}`}
                                                    className="grid auto-cols-fr grid-flow-col divide-x divide-border/60 border-t bg-muted/25">
                                                    {actions.map(({ label, icon: Icon, open }) => (
                                                        <button key={label} type="button" onClick={open}
                                                            className="flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-medium hover:bg-accent focus-visible:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                                                            <Icon aria-hidden="true" className="size-4 text-foreground/70" />
                                                            {label}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                    ))}

                {events.length === 0 && (
                    <div className="flex min-h-[450px] flex-col items-center justify-center rounded-[32px] border-2 border-dashed border-muted-foreground/20 bg-muted/5 p-12 text-center animate-in fade-in zoom-in duration-500">
                        <div className="relative mb-6">
                            <div className="absolute inset-0 blur-3xl bg-primary/20 rounded-full" />
                            <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-primary/20 to-background border border-primary/10 shadow-inner">
                                <CalendarDays className="h-10 w-10 text-primary" />
                            </div>
                        </div>
                        <h3 className="text-2xl font-bold tracking-tight text-foreground/90">
                            Belum Ada Event Terjadwal
                        </h3>
                        <p className="mt-2 max-w-sm text-sm text-muted-foreground leading-relaxed">
                            Mulai atur jadwal pelayanan gereja Anda hari ini. Semua data absensi dan volunteer akan muncul di sini.
                        </p>
                        {can_manage_events && (
                            <Button
                                variant="default"
                                className="mt-8 h-12 gap-2 rounded-2xl px-8 shadow-xl shadow-primary/20"
                                onClick={() => setIsAddModalOpen(true)}
                            >
                                <Plus className="h-5 w-5" />
                                Buat Event Sekarang
                            </Button>
                        )}
                    </div>
                )}

                {events.length > 0 && filteredEvents.length === 0 && (
                    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
                        <Search className="mb-4 h-9 w-9 text-muted-foreground/50" />
                        <h3 className="text-lg font-bold text-foreground">Event tidak ditemukan</h3>
                        <p className="mt-1 max-w-sm text-sm text-muted-foreground">Coba ubah kata kunci atau filter yang dipilih untuk melihat event lainnya.</p>
                        <Button type="button" variant="outline" onClick={resetEventFilters} className="mt-5 gap-2">
                            <RotateCcw className="h-4 w-4" />
                            Tampilkan semua event
                        </Button>
                    </div>
                )}
            </div>

            {/* Event Message Modal */}
            <Dialog
                open={!!messageEvent}
                onOpenChange={(open) => {
                    if (!open && !messageProcessing) {
                        setMessageEventId(null);
                        setMessageTitle('');
                        setMessageBody('');
                        setMessageAttachment(null);
                    }
                }}
            >
                <DialogContent className="max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl p-0">
                    <DialogHeader className="border-b bg-muted/20 p-6">
                        <DialogTitle className="flex items-center gap-2"><MessageSquare className="h-5 w-5 text-primary" />Kirim Pesan Volunteer</DialogTitle>
                        <DialogDescription>Pesan hanya akan diterima volunteer yang dijadwalkan di event ini.</DialogDescription>
                    </DialogHeader>
                    {messageEvent && (
                        <form
                            className="flex max-h-[calc(90vh-110px)] flex-col"
                            onSubmit={(event) => {
                                event.preventDefault();
                                setMessageProcessing(true);
                                const formData = new FormData();
                                formData.append('event_id', String(messageEvent.id));
                                formData.append('title', messageTitle);
                                formData.append('body', messageBody);

                                if (messageAttachment) {
formData.append('attachment', messageAttachment);
}

                                router.post('/event-messages', formData, {
                                    preserveScroll: true,
                                    onSuccess: () => {
                                        setMessageBody('');
                                        setMessageAttachment(null);
                                    },
                                    onFinish: () => setMessageProcessing(false),
                                });
                            }}
                        >
                            <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-2 lg:overflow-hidden">
                                <div className="space-y-4 border-b p-6 lg:border-r lg:border-b-0">
                                    <div className="rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm font-semibold text-primary">Event: {messageEvent.title}</div>
                                    <div className="space-y-2"><Label htmlFor="message-title">Topik / Judul Pesan</Label><Input id="message-title" value={messageTitle} onChange={(event) => setMessageTitle(event.target.value)} list="event-message-topics" placeholder="Contoh: Persiapan pelayanan hari Minggu" maxLength={255} required /><datalist id="event-message-topics">{messageTopics.map((topic) => <option key={topic} value={topic} />)}</datalist><p className="text-[11px] text-muted-foreground">Pesan berikutnya dengan topik yang sama akan tergabung dalam satu percakapan.</p></div>
                                    {messageTopics.length > 0 && <div className="space-y-2"><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Lanjutkan topik</p><div className="flex flex-wrap gap-2">{messageTopics.map((topic) => <button key={topic} type="button" onClick={() => setMessageTitle(topic)} className={cn('max-w-full truncate rounded-full border px-3 py-1 text-xs font-semibold transition', messageTitle.trim().toLowerCase() === topic.trim().toLowerCase() ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:border-primary/40 hover:text-primary')}>{topic}</button>)}</div></div>}
                                    <div className="space-y-2"><Label htmlFor="message-body">Isi Pesan</Label><Textarea id="message-body" value={messageBody} onChange={(event) => setMessageBody(event.target.value)} placeholder="Tulis informasi untuk volunteer..." rows={5} maxLength={10000} required /></div>
                                    <div className="space-y-2"><Label htmlFor="message-attachment">Lampiran</Label><label htmlFor="message-attachment" className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-primary/30 bg-primary/5 px-4 py-3 text-sm font-medium text-primary hover:bg-primary/10"><Paperclip className="h-4 w-4" /><span className="min-w-0 truncate">{messageAttachment ? messageAttachment.name : 'Pilih file untuk dilampirkan'}</span><input id="message-attachment" type="file" className="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.jpg,.jpeg,.png,.webp,.zip" onChange={(event) => setMessageAttachment(event.target.files?.[0] ?? null)} /></label>{messageAttachment && <button type="button" className="text-xs text-destructive hover:underline" onClick={() => setMessageAttachment(null)}>Hapus lampiran</button>}<p className="text-[11px] text-muted-foreground">Maksimal 10 MB. PDF, dokumen, gambar, atau ZIP.</p></div>
                                </div>
                                <div className="min-h-0 space-y-3 bg-muted/10 p-6 lg:overflow-y-auto">
                                    <div className="flex items-center justify-between"><div><h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Riwayat percakapan</h3><p className="mt-1 text-xs text-muted-foreground">Satu topik bisa berisi beberapa pesan.</p></div><Badge variant="secondary">{messageEvent.messages?.length ?? 0} pesan</Badge></div>
                                    {messageThreads.length > 0 ? <div className="space-y-3">{messageThreads.map((thread) => (
                                        <div key={thread.title} className="rounded-xl border bg-background p-3 shadow-sm">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0"><p className="truncate text-sm font-bold">{thread.title}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{thread.messages.length} pesan · terbaru {new Date(thread.latest_at).toLocaleString('id-ID')}</p></div>
                                                {messageTitle.trim().toLowerCase() !== thread.title.trim().toLowerCase() && <button type="button" onClick={() => setMessageTitle(thread.title)} className="shrink-0 rounded-full border px-2.5 py-1 text-[10px] font-bold text-primary transition hover:bg-primary/5">Balas topik</button>}
                                            </div>
                                            <div className="mt-2 space-y-2">
                                                {thread.messages.map((message) => (
                                                    <div key={message.id} className="rounded-lg bg-muted/40 px-3 py-2">
                                                        <div className="flex items-center justify-between gap-2"><p className="truncate text-[11px] font-bold text-foreground">{message.sender_name || 'Admin'}</p><time className="shrink-0 text-[10px] text-muted-foreground">{new Date(message.created_at).toLocaleString('id-ID')}</time></div>
                                                        <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{message.body}</p>
                                                        {message.attachment_path && message.attachment_name && <a className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-primary hover:underline" href={`/storage/${message.attachment_path}`} target="_blank" rel="noreferrer"><Download className="h-3 w-3" />{message.attachment_name}</a>}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}</div> : <div className="flex min-h-40 items-center justify-center rounded-xl border border-dashed border-border bg-background/60 px-5 text-center"><div><MessageSquare className="mx-auto h-8 w-8 text-muted-foreground/30" /><p className="mt-3 text-sm font-semibold text-muted-foreground">Belum ada pesan</p><p className="mt-1 text-xs text-muted-foreground">Pesan yang dikirim akan tersimpan di sini.</p></div></div>}
                                </div>
                            </div>
                            <DialogFooter className="border-t bg-muted/10 p-6"><DialogClose asChild><Button type="button" variant="outline" disabled={messageProcessing}>Batal</Button></DialogClose><Button type="submit" disabled={messageProcessing}>{messageProcessing ? 'Mengirim...' : 'Kirim Pesan'}</Button></DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Add/Edit Modal */}
            <Dialog
                open={isAddModalOpen}
                onOpenChange={(open) => {
                    if (!open) {
                        setIsAddModalOpen(false);
                        setEditingEvent(null);
                        setImagePreview(null);
                        reset();
                    }
                }}
            >
                <DialogContent className="flex h-dvh max-h-dvh w-full max-w-full flex-col gap-0 overflow-hidden rounded-none sm:h-auto sm:max-h-[calc(100vh-2rem)] sm:w-[98vw] sm:max-w-5xl sm:rounded-[32px] border-none p-0 shadow-2xl">
                    <DialogHeader className="shrink-0 border-b border-primary/5 bg-gradient-to-br from-primary/10 via-background to-background p-4 text-left sm:p-8 sm:pb-6">
                        <div className="flex items-center justify-between">
                            <div className="space-y-1">
                                <DialogTitle className="pr-6 text-xl sm:text-3xl font-black tracking-tight text-foreground/90">
                                    {isDepartmentScheduler ? 'Penjadwalan Departemen' : editingEvent ? 'Edit Event' : 'Buat Event Baru'}
                                </DialogTitle>
                                <DialogDescription className="text-sm font-medium text-muted-foreground/80">
                                    {isDepartmentScheduler
                                        ? 'Atur jadwal volunteer untuk departemen yang menjadi hak akses Anda.'
                                        : editingEvent
                                        ? 'Perbarui detail event dan jadwal pelayanan Anda.'
                                        : 'Lengkapi detail untuk menjadwalkan pelayanan gereja Anda.'}
                                </DialogDescription>
                            </div>
                        </div>

                        {/* Tab Switcher */}
                        <div className="mt-2 grid grid-cols-2 gap-1 p-1 sm:mt-8 sm:flex sm:w-fit sm:p-1.5 bg-muted/40 rounded-2xl border border-border/40 backdrop-blur-md">
                            {(isDepartmentScheduler
                                ? [{ id: 'volunteers', label: 'Tim Volunteer', icon: Users }]
                                : [
                                      { id: 'basic', label: 'Informasi Dasar', icon: Info },
                                      ...(data.attendance_type === 'class_participant'
                                          ? [{ id: 'participants', label: `Peserta Kelas (${data.participants.length})`, icon: Users }]
                                          : []),
                                      { id: 'rundown', label: 'Rundown & Lagu', icon: ListChecks },
                                      { id: 'volunteers', label: 'Tim Volunteer', icon: Users },
                                  ]
                            ).map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    aria-pressed={activeTab === tab.id}
                                    onClick={() => setActiveTab(tab.id as any)}
                                    className={cn(
                                        "flex min-h-11 items-center justify-center gap-1.5 px-2 py-1.5 sm:gap-2 sm:px-6 sm:py-2.5 rounded-xl text-xs font-bold transition-all duration-300",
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
                    </DialogHeader>

                    <form
                        onSubmit={isDepartmentScheduler ? handleDepartmentScheduleSubmit : handleSubmit}
                        className="flex min-h-0 flex-1 flex-col overflow-hidden"
                    >
                        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-hide">
                            {(Object.keys(clientErrors).length > 0 || Object.keys(errors).length > 0) && (
                                <div className="mx-6 mt-6 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive sm:mx-8" role="alert">
                                    <p className="font-bold">Form belum lengkap</p>
                                    <p className="mt-1">Lengkapi {Object.keys({ ...errors, ...clientErrors }).length} field yang ditandai sebelum {editingEvent ? 'menyimpan perubahan' : 'membuat event'}.</p>
                                </div>
                            )}
                            {/* Tab Peserta Kelas */}
                            {activeTab === 'participants' && (
                                <div className="p-4 sm:p-8 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <h3 className="text-lg font-bold text-foreground">Peserta Kelas Terdaftar</h3>
                                            <p className="text-xs text-muted-foreground">Pilih jemaat yang akan mendaftar mengikuti kelas ini.</p>
                                        </div>
                                    </div>

                                    <div className="flex gap-3 items-center bg-muted/20 p-4 rounded-2xl border border-border/40">
                                        <div className="flex-1">
                                            <SearchableSelect
                                                value={selectedMemberToEnroll}
                                                onSelect={(val) => setSelectedMemberToEnroll(val)}
                                                external_members={external_members}
                                            />
                                        </div>
                                        <Button
                                            type="button"
                                            disabled={!selectedMemberToEnroll}
                                            onClick={() => {
                                                if (!selectedMemberToEnroll) {
return;
}

                                                if (data.participants.some(p => String(p.member_id) === String(selectedMemberToEnroll))) {
                                                    toast.error('Member ini sudah ada dalam daftar.');

                                                    return;
                                                }

                                                const memberObj = external_members.find(m => String(m.idjemaat) === String(selectedMemberToEnroll));
                                                const updated = [
                                                    ...data.participants,
                                                    {
                                                        member_id: selectedMemberToEnroll,
                                                        status: 'registered' as const,
                                                        member: memberObj ? { idjemaat: memberObj.idjemaat, namalengkap: memberObj.namalengkap } : undefined,
                                                    }
                                                ];
                                                setData('participants', updated);
                                                setSelectedMemberToEnroll(null);
                                                toast.success('Peserta ditambahkan.');
                                            }}
                                            className="h-11 font-bold gap-1 text-xs px-5 rounded-xl"
                                        >
                                            <Plus className="h-4 w-4" /> Tambah Peserta
                                        </Button>
                                    </div>

                                    <div className="divide-y rounded-2xl border bg-background overflow-hidden">
                                        {data.participants.map((p, idx) => {
                                            const mName = p.member?.namalengkap || external_members.find(m => String(m.idjemaat) === String(p.member_id))?.namalengkap || `Member #${p.member_id}`;

                                            return (
                                                <div key={idx} className="flex items-center justify-between p-4 text-xs">
                                                    <div className="flex items-center gap-3">
                                                        <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                                                            {mName.slice(0, 2).toUpperCase()}
                                                        </div>
                                                        <div>
                                                            <p className="font-bold text-foreground text-sm">{mName}</p>
                                                            <p className="text-[10px] text-muted-foreground">Status: {p.status}</p>
                                                        </div>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        onClick={() => {
                                                            const updated = data.participants.filter((_, i) => i !== idx);
                                                            setData('participants', updated);
                                                        }}
                                                        className="h-8 w-8 text-destructive hover:text-destructive"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            );
                                        })}
                                        {data.participants.length === 0 && (
                                            <div className="p-8 text-center text-xs text-muted-foreground italic">
                                                Belum ada peserta ditambahkan. Gunakan pencarian di atas untuk memilih jemaat.
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                            {/* Tab 1: Basic Info */}
                            {activeTab === 'basic' && (
                                <div className="p-4 sm:p-8 space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                                        <div className="lg:col-span-7 space-y-8">
                                            <section className="space-y-6">
                                                <div className="space-y-4 rounded-2xl border border-primary/20 bg-primary/5 p-5">
                                                    <div className="flex items-center justify-between">
                                                        <div>
                                                            <h4 className="text-xs font-extrabold text-foreground">Mode Presensi Event</h4>
                                                            <p className="text-[11px] text-muted-foreground">Pilih jenis absensi untuk event ini</p>
                                                        </div>
                                                    </div>
                                                    <div className="grid grid-cols-2 gap-4">
                                                        <button
                                                            type="button"
                                                            onClick={() => setData('attendance_type', 'volunteer')}
                                                            className={cn(
                                                                "p-3 rounded-xl border text-left transition-all text-xs font-bold flex items-center gap-2",
                                                                data.attendance_type === 'volunteer'
                                                                    ? "bg-background border-primary text-primary shadow-sm"
                                                                    : "border-border/40 text-muted-foreground hover:bg-background/50"
                                                            )}
                                                        >
                                                            <Users className="h-4 w-4" />
                                                            <div>
                                                                <div>Volunteer / Pelayanan</div>
                                                                <div className="text-[10px] font-normal text-muted-foreground">Absen petugas pelayanan</div>
                                                            </div>
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setData('attendance_type', 'class_participant');

                                                                if (data.sessions.length === 0) {
                                                                    setData('sessions', [{
                                                                        session_number: 1,
                                                                        title: 'Sesi 1',
                                                                        date: data.date ? format(data.date, 'yyyy-MM-dd') : '',
                                                                        start_time: data.time || '09:00',
                                                                        end_time: '12:00',
                                                                    }]);
                                                                }
                                                            }}
                                                            className={cn(
                                                                "p-3 rounded-xl border text-left transition-all text-xs font-bold flex items-center gap-2",
                                                                data.attendance_type === 'class_participant'
                                                                    ? "bg-background border-primary text-primary shadow-sm"
                                                                    : "border-border/40 text-muted-foreground hover:bg-background/50"
                                                            )}
                                                        >
                                                            <Sparkles className="h-4 w-4" />
                                                            <div>
                                                                <div>Peserta Kelas (Multi-Sesi)</div>
                                                                <div className="text-[10px] font-normal text-muted-foreground">Absen peserta per sesi</div>
                                                            </div>
                                                        </button>
                                                    </div>

                                                    {data.attendance_type === 'class_participant' && (
                                                        <div className="mt-4 space-y-3 pt-3 border-t border-primary/10">
                                                            <div className="flex items-center justify-between">
                                                                <Label className="text-xs font-bold text-primary">Jadwal Sesi Kelas (Tanggal Bebas)</Label>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline"
                                                                    onClick={() => {
                                                                        const nextNum = data.sessions.length + 1;
                                                                        const newSess = [
                                                                            ...data.sessions,
                                                                            {
                                                                                session_number: nextNum,
                                                                                title: `Sesi ${nextNum}`,
                                                                                date: data.date ? format(data.date, 'yyyy-MM-dd') : '',
                                                                                start_time: data.time || '09:00',
                                                                                end_time: '12:00',
                                                                            }
                                                                        ];
                                                                        setData('sessions', newSess);
                                                                        setData('total_sessions', newSess.length);
                                                                    }}
                                                                    className="h-7 text-[11px] gap-1 px-2 font-bold"
                                                                >
                                                                    <Plus className="h-3 w-3" /> Sesi
                                                                </Button>
                                                            </div>

                                                            {data.sessions.map((sess, idx) => (
                                                                <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-background p-3 rounded-xl border border-border/40 text-xs">
                                                                    <div className="col-span-3">
                                                                        <Input
                                                                            value={sess.title}
                                                                            onChange={(e) => {
                                                                                const updated = [...data.sessions];
                                                                                updated[idx].title = e.target.value;
                                                                                setData('sessions', updated);
                                                                            }}
                                                                            placeholder={`Sesi ${idx + 1}`}
                                                                            className="h-8 text-xs"
                                                                        />
                                                                    </div>
                                                                    <div className="col-span-4">
                                                                        <Input
                                                                            type="date"
                                                                            value={sess.date}
                                                                            onChange={(e) => {
                                                                                const updated = [...data.sessions];
                                                                                updated[idx].date = e.target.value;
                                                                                setData('sessions', updated);
                                                                            }}
                                                                            className="h-8 text-xs"
                                                                        />
                                                                    </div>
                                                                    <div className="col-span-2">
                                                                        <Input
                                                                            type="time"
                                                                            value={sess.start_time || ''}
                                                                            onChange={(e) => {
                                                                                const updated = [...data.sessions];
                                                                                updated[idx].start_time = e.target.value;
                                                                                setData('sessions', updated);
                                                                            }}
                                                                            className="h-8 text-xs"
                                                                        />
                                                                    </div>
                                                                    <div className="col-span-2">
                                                                        <Input
                                                                            type="time"
                                                                            value={sess.end_time || ''}
                                                                            onChange={(e) => {
                                                                                const updated = [...data.sessions];
                                                                                updated[idx].end_time = e.target.value;
                                                                                setData('sessions', updated);
                                                                            }}
                                                                            className="h-8 text-xs"
                                                                        />
                                                                    </div>
                                                                    <div className="col-span-1 flex justify-end">
                                                                        <Button
                                                                            type="button"
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            onClick={() => {
                                                                                const updated = data.sessions.filter((_, i) => i !== idx).map((s, i) => ({ ...s, session_number: i + 1 }));
                                                                                setData('sessions', updated);
                                                                                setData('total_sessions', Math.max(1, updated.length));
                                                                            }}
                                                                            className="h-7 w-7 text-destructive hover:text-destructive"
                                                                        >
                                                                            <Trash2 className="h-3.5 w-3.5" />
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-primary/70">
                                                    <span className="h-px w-8 bg-primary/30" />
                                                    Detail Utama
                                                </div>
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                    <div className="space-y-2.5">
                                                        <Label htmlFor="title" className="text-xs font-bold text-foreground/70 ml-1">Nama Event <span className="text-destructive">Wajib</span></Label>
                                                        <Input
                                                            id="title"
                                                            value={data.title}
                                                            onChange={(e) => {
 clearFieldError('title'); setData('title', e.target.value);
}}
                                                            aria-invalid={!!fieldError('title')}
                                                            placeholder="Sunday Service"
                                                            className={cn("h-12 bg-muted/20 border-border/40 focus:bg-background transition-all rounded-xl px-4", fieldError('title') && 'border-destructive focus-visible:ring-destructive')}
                                                        />
                                                        {fieldError('title') && <p className="text-[10px] font-bold text-destructive px-1">{fieldError('title')}</p>}
                                                    </div>
                                                    <div className="space-y-2.5">
                                                        <Label htmlFor="category" className="text-xs font-bold text-foreground/70 ml-1">Kategori <span className="text-destructive">Wajib</span></Label>
                                                        <Select value={data.category} onValueChange={(val) => {
 clearFieldError('category'); setData('category', val);
}}>
                                                            <SelectTrigger aria-invalid={!!fieldError('category')} className={cn("h-12 bg-muted/20 border-border/40 focus:bg-background transition-all rounded-xl px-4", fieldError('category') && 'border-destructive focus:ring-destructive')}>
                                                                <SelectValue placeholder="Pilih Kategori" />
                                                            </SelectTrigger>
                                                            <SelectContent className="rounded-xl border-border/40 shadow-2xl">
                                                                {categories.map((c) => (
                                                                    <SelectItem key={c.id} value={c.name} className="py-2.5 rounded-lg">{c.name}</SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                        {fieldError('category') && <p className="text-[10px] font-bold text-destructive px-1">{fieldError('category')}</p>}
                                                    </div>
                                                </div>
                                            </section>

                                            <section className="space-y-6">
                                                <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-primary/70">
                                                    <span className="h-px w-8 bg-primary/30" />
                                                    Logistik & Waktu
                                                </div>

                                                <div className="rounded-2xl border border-border/40 bg-muted/20 p-2">
                                                    <div className="grid grid-cols-3 gap-2">
                                                        {[
                                                            { id: 'worship', label: 'Waktu Ibadah' },
                                                            { id: 'training', label: 'Waktu Latihan' },
                                                            { id: 'other', label: 'Waktu Lainnya' },
                                                        ].map((tab) => (
                                                            <button
                                                                key={tab.id}
                                                                type="button"
                                                                onClick={() => setTimeScheduleTab(tab.id as 'worship' | 'training' | 'other')}
                                                                className={cn(
                                                                    'rounded-xl px-3 py-2 text-[11px] font-bold transition-all',
                                                                    timeScheduleTab === tab.id
                                                                        ? 'bg-background text-primary shadow-sm ring-1 ring-primary/10'
                                                                        : 'text-muted-foreground hover:bg-background/60',
                                                                )}
                                                            >
                                                                {tab.label}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>

                                                {timeScheduleTab === 'worship' && (
                                                    <div className="space-y-6">
                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                            <div className="space-y-2.5">
                                                                <Label className="text-xs font-bold text-foreground/70 ml-1">Tanggal <span className="text-destructive">Wajib</span></Label>
                                                                <Popover>
                                                                    <PopoverTrigger asChild>
                                                                        <Button
                                                                            variant="outline"
                                                                            className={cn(
                                                                                'h-12 w-full justify-start text-left font-medium rounded-xl bg-muted/20 border-border/40 px-4 transition-all hover:bg-background',
                                                                                !data.date && 'text-muted-foreground',
                                                                                fieldError('date') && 'border-destructive text-destructive',
                                                                            )}
                                                                        >
                                                                            <CalendarIcon className="mr-2 h-4 w-4 opacity-50" />
                                                                            {data.date ? format(data.date, 'PPP', { locale: id }) : <span>Pilih tanggal</span>}
                                                                        </Button>
                                                                    </PopoverTrigger>
                                                                    <PopoverContent className="w-auto p-0 rounded-2xl border-border/40 shadow-2xl" align="start">
                                                                        <Calendar
                                                                            mode="single"
                                                                            selected={data.date}
                                                                            onSelect={(date: Date | undefined) => {
 clearFieldError('date'); setData('date', date);
}}
                                                                            initialFocus
                                                                        />
                                                                    </PopoverContent>
                                                                </Popover>
                                                                {fieldError('date') && <p className="text-[10px] font-bold text-destructive px-1">{fieldError('date')}</p>}
                                                            </div>
                                                            <div className="grid grid-cols-2 gap-4">
                                                                <div className="space-y-2.5">
                                                                    <Label htmlFor="time" className="text-xs font-bold text-foreground/70 ml-1">Mulai <span className="text-destructive">Wajib</span></Label>
                                                                    <Input
                                                                        id="time"
                                                                        type="time"
                                                                        value={data.time}
                                                                        onChange={(e) => {
 clearFieldError('time'); setData('time', e.target.value);
}}
                                                                        aria-invalid={!!fieldError('time')}
                                                                        className={cn("h-12 bg-muted/20 border-border/40 focus:bg-background transition-all rounded-xl", fieldError('time') && 'border-destructive focus-visible:ring-destructive')}
                                                                    />
                                                                    {fieldError('time') && <p className="text-[10px] font-bold text-destructive px-1">{fieldError('time')}</p>}
                                                                </div>
                                                                <div className="space-y-2.5">
                                                                    <Label htmlFor="attendance_start_time" className="text-xs font-bold text-foreground/70 ml-1">Absen</Label>
                                                                    <Input
                                                                        id="attendance_start_time"
                                                                        type="time"
                                                                        value={data.attendance_start_time}
                                                                        onChange={(e) => setData('attendance_start_time', e.target.value)}
                                                                        className="h-12 bg-muted/20 border-border/40 focus:bg-background transition-all rounded-xl"
                                                                    />
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )}

                                                {(timeScheduleTab === 'training' || timeScheduleTab === 'other') && (
                                                    <div className="space-y-4">
                                                        {(timeScheduleTab === 'training' ? trainingSchedules : otherSchedules).map((item, index) => (
                                                            <div key={item.id} className="rounded-2xl border border-border/40 bg-background p-4 shadow-sm">
                                                                <div className="mb-4 flex items-center justify-between">
                                                                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
                                                                        {timeScheduleTab === 'training' ? 'Latihan' : 'Lainnya'} {index + 1}
                                                                    </p>
                                                                    {(timeScheduleTab === 'training' ? trainingSchedules : otherSchedules).length > 1 && (
                                                                        <Button
                                                                            type="button"
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                                                            onClick={() => removeScheduleItem(timeScheduleTab, item.id)}
                                                                        >
                                                                            <Trash2 className="h-4 w-4" />
                                                                        </Button>
                                                                    )}
                                                                </div>
                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                    <div className="space-y-2.5 md:col-span-2">
                                                                        <Label className="text-xs font-bold text-foreground/70 ml-1">Judul</Label>
                                                                        <Input
                                                                            value={item.title}
                                                                            onChange={(e) => updateScheduleItem(timeScheduleTab, item.id, 'title', e.target.value)}
                                                                            placeholder={timeScheduleTab === 'training' ? 'Latihan Worship' : 'Kegiatan Lainnya'}
                                                                            className="h-11 bg-muted/20 border-border/40"
                                                                        />
                                                                    </div>
                                                                    <div className="space-y-2.5">
                                                                        <Label className="text-xs font-bold text-foreground/70 ml-1">Tanggal</Label>
                                                                        <Input
                                                                            type="date"
                                                                            value={item.date}
                                                                            onChange={(e) => updateScheduleItem(timeScheduleTab, item.id, 'date', e.target.value)}
                                                                            className="h-11 bg-muted/20 border-border/40"
                                                                        />
                                                                    </div>
                                                                    <div className="grid grid-cols-2 gap-4">
                                                                        <div className="space-y-2.5">
                                                                            <Label className="text-xs font-bold text-foreground/70 ml-1">Waktu Mulai</Label>
                                                                            <Input
                                                                                type="time"
                                                                                value={item.start_time}
                                                                                onChange={(e) => updateScheduleItem(timeScheduleTab, item.id, 'start_time', e.target.value)}
                                                                                className="h-11 bg-muted/20 border-border/40"
                                                                            />
                                                                        </div>
                                                                        <div className="space-y-2.5">
                                                                            <Label className="text-xs font-bold text-foreground/70 ml-1">Waktu Selesai</Label>
                                                                            <Input
                                                                                type="time"
                                                                                value={item.end_time}
                                                                                onChange={(e) => updateScheduleItem(timeScheduleTab, item.id, 'end_time', e.target.value)}
                                                                                className="h-11 bg-muted/20 border-border/40"
                                                                            />
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ))}

                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            className="h-11 w-full rounded-xl border-dashed border-border/60 bg-background/40 text-sm font-bold"
                                                            onClick={() => addScheduleItem(timeScheduleTab)}
                                                        >
                                                            <Plus className="mr-2 h-4 w-4" /> Tambah {timeScheduleTab === 'training' ? 'Waktu Latihan' : 'Waktu Lainnya'}
                                                        </Button>
                                                    </div>
                                                )}

                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                                    <div className="space-y-2.5">
                                                        <Label htmlFor="expected" className="text-xs font-bold text-foreground/70 ml-1">Target Peserta <span className="text-destructive">Wajib</span></Label>
                                                        <div className="relative">
                                                            <Users className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/40" />
                                                            <Input
                                                                id="expected"
                                                                type="number"
                                                                value={data.expected}
                                                                onChange={(e) => {
 clearFieldError('expected'); setData('expected', e.target.value === '' ? 0 : parseInt(e.target.value));
}}
                                                                aria-invalid={!!fieldError('expected')}
                                                                className={cn("h-12 bg-muted/20 border-border/40 focus:bg-background transition-all rounded-xl pl-11", fieldError('expected') && 'border-destructive focus-visible:ring-destructive')}
                                                            />
                                                        </div>
                                                        {fieldError('expected') && <p className="text-[10px] font-bold text-destructive px-1">{fieldError('expected')}</p>}
                                                    </div>
                                                    <div className="space-y-2.5">
                                                        <Label htmlFor="location" className="text-xs font-bold text-foreground/70 ml-1">Lokasi <span className="text-destructive">Wajib</span></Label>
                                                        <div className="relative">
                                                            <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/40" />
                                                            <Input
                                                                id="location"
                                                                value={data.location}
                                                                onChange={(e) => {
 clearFieldError('location'); setData('location', e.target.value);
}}
                                                                aria-invalid={!!fieldError('location')}
                                                                placeholder="Gereja ESC"
                                                                className={cn("h-12 bg-muted/20 border-border/40 focus:bg-background transition-all rounded-xl pl-11", fieldError('location') && 'border-destructive focus-visible:ring-destructive')}
                                                            />
                                                        </div>
                                                        {fieldError('location') && <p className="text-[10px] font-bold text-destructive px-1">{fieldError('location')}</p>}
                                                    </div>
                                                </div>
                                                <div className="space-y-2.5">
                                                    <Label htmlFor="address" className="text-xs font-bold text-foreground/70 ml-1">Alamat Lengkap <span className="text-destructive">Wajib</span></Label>
                                                    <Textarea
                                                        id="address"
                                                        value={data.address}
                                                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => {
 clearFieldError('address'); setData('address', e.target.value);
}}
                                                        aria-invalid={!!fieldError('address')}
                                                        placeholder="Jl. Raya..."
                                                        className={cn("min-h-[100px] bg-muted/20 border-border/40 focus:bg-background transition-all rounded-xl p-4", fieldError('address') && 'border-destructive focus-visible:ring-destructive')}
                                                    />
                                                    {fieldError('address') && <p className="text-[10px] font-bold text-destructive px-1">{fieldError('address')}</p>}
                                                </div>
                                            </section>
                                        </div>

                                        <div className="lg:col-span-5 space-y-6">
                                            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-primary/70">
                                                <span className="h-px w-8 bg-primary/30" />
                                                Visual Event
                                            </div>
                                            <div className="group relative aspect-[4/5] w-full overflow-hidden rounded-[32px] border-2 border-dashed border-muted-foreground/20 bg-muted/5 transition-all hover:border-primary/30 hover:bg-primary/5">
                                                {imagePreview ? (
                                                    <>
                                                        <img
                                                            src={imagePreview}
                                                            alt="Preview"
                                                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                                                        />
                                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center gap-3">
                                                            <Button
                                                                type="button"
                                                                variant="destructive"
                                                                size="icon"
                                                                className="h-12 w-12 rounded-full shadow-2xl scale-90 group-hover:scale-100 transition-transform duration-500"
                                                                onClick={() => {
                                                                    setImagePreview(null);
                                                                    setData('image', null);
                                                                }}
                                                            >
                                                                <Trash2 className="h-5 w-5" />
                                                            </Button>
                                                        </div>
                                                    </>
                                                ) : (
                                                    <label
                                                        htmlFor="image-upload"
                                                        className="flex h-full w-full cursor-pointer flex-col items-center justify-center p-8 text-center"
                                                    >
                                                        <div className="relative mb-6">
                                                            <div className="absolute inset-0 blur-2xl bg-primary/20 rounded-full" />
                                                            <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-background border border-border/40 shadow-inner group-hover:scale-110 transition-transform duration-500">
                                                                <ImageIcon className="h-8 w-8 text-primary/40" />
                                                            </div>
                                                            <div className="absolute -bottom-2 -right-2 h-8 w-8 rounded-full bg-primary flex items-center justify-center text-white shadow-xl">
                                                                <Plus className="h-4 w-4" />
                                                            </div>
                                                        </div>
                                                        <p className="text-sm font-bold text-foreground/80">Upload Poster Event</p>
                                                        {errors.image && (
                                                            <p className="mt-2 text-xs font-semibold text-destructive">
                                                                {errors.image}
                                                            </p>
                                                        )}
                                                        <input
                                                            id="image-upload"
                                                            type="file"
                                                            className="hidden"
                                                            accept="image/*"
                                                            onChange={handleImageChange}
                                                        />
                                                    </label>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Tab 2: Rundown */}
                            {activeTab === 'rundown' && (
                                <div className="p-4 sm:p-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="space-y-1">
                                            <h3 className="text-lg font-bold text-foreground/90">Manajemen Rundown</h3>
                                            <p className="text-xs text-muted-foreground font-medium">Susun jadwal acara dan lampirkan lagu. Tarik ikon pegangan untuk mengubah urutan segmen atau item.</p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={() => setIsCopyRundownModalOpen(true)}
                                                className="rounded-xl border-primary/20 text-primary hover:bg-primary/5 font-bold text-xs"
                                            >
                                                <Copy className="mr-2 h-4 w-4" />
                                                Salin dari Event Lain
                                            </Button>
                                            <Badge variant="outline" className="px-4 py-2 rounded-xl bg-primary/5 border-primary/10 text-primary font-bold text-[10px] uppercase tracking-widest">
                                                Estimasi Durasi: {formatDuration(getRundownTotalSeconds(data.rundown_segments))}
                                            </Badge>
                                        </div>
                                    </div>

                                    <div className="space-y-6">
                                        {data.rundown_segments.map((segment, segmentIndex) => (
                                            <div
                                                key={segmentIndex}
                                                onDragOver={(dragEvent) => {
                                                    if (rundownDrag?.kind !== 'segment' || rundownDrag.index === segmentIndex) {
                                                        return;
                                                    }

                                                    dragEvent.preventDefault();
                                                    dragEvent.dataTransfer.dropEffect = 'move';

                                                    if (rundownDropSegment !== segmentIndex) {
                                                        setRundownDropSegment(segmentIndex);
                                                    }
                                                }}
                                                onDragLeave={(dragEvent) => {
                                                    if (dragEvent.currentTarget.contains(dragEvent.relatedTarget as Node | null)) {
                                                        return;
                                                    }

                                                    if (rundownDropSegment === segmentIndex) {
                                                        setRundownDropSegment(null);
                                                    }
                                                }}
                                                onDrop={(dragEvent) => {
                                                    if (rundownDrag?.kind !== 'segment') {
                                                        return;
                                                    }

                                                    dragEvent.preventDefault();

                                                    const from = rundownDrag.index;
                                                    resetRundownDrag();
                                                    moveRundownSegment(from, segmentIndex);
                                                }}
                                                className={cn(
                                                    "group relative rounded-[32px] border border-border/40 bg-card/50 p-6 shadow-sm transition-all hover:shadow-md hover:bg-card",
                                                    rundownDrag?.kind === 'segment' && rundownDrag.index === segmentIndex && "opacity-50",
                                                    rundownDropSegment === segmentIndex && "border-primary/50 ring-2 ring-primary/15"
                                                )}
                                            >
                                                <div className="grid gap-6 md:grid-cols-[32px_minmax(0,1fr)_170px_170px_48px] items-center">
                                                    <div
                                                        draggable
                                                        role="button"
                                                        tabIndex={0}
                                                        aria-label={`Geser segmen ${segment.title || segmentIndex + 1}`}
                                                        title="Geser untuk mengubah urutan segmen"
                                                        onDragStart={(dragEvent) => {
                                                            setRundownDrag({ kind: 'segment', index: segmentIndex });
                                                            dragEvent.dataTransfer.effectAllowed = 'move';
                                                            dragEvent.dataTransfer.setData('text/plain', segment.title || `Segment ${segmentIndex + 1}`);
                                                        }}
                                                        onDragEnd={resetRundownDrag}
                                                        className="hidden md:flex h-12 w-7 cursor-grab items-center justify-center rounded-xl text-muted-foreground/40 hover:bg-muted/50 hover:text-primary active:cursor-grabbing"
                                                    >
                                                        <GripVertical className="h-5 w-5" />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label className="text-[10px] font-black text-primary/70 uppercase tracking-widest ml-1">Nama Segment</Label>
                                                        <Input
                                                            value={segment.title}
                                                            onChange={(e) => updateRundownSegment(segmentIndex, { title: e.target.value })}
                                                            placeholder="Contoh: Worship Session"
                                                            className="h-12 bg-background border-border/40 rounded-2xl px-5 text-sm font-bold focus:ring-primary/20"
                                                        />
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label className="text-[10px] font-black text-primary/70 uppercase tracking-widest ml-1">Fase Event</Label>
                                                        <Select
                                                            value={segment.phase}
                                                            onValueChange={(value) => updateRundownSegment(segmentIndex, { phase: value as EventRundownPhase })}
                                                        >
                                                            <SelectTrigger className="h-12 w-full bg-background border-border/40 rounded-2xl px-4 text-xs font-bold focus:ring-primary/20">
                                                                <SelectValue placeholder="Pilih fase" />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                {RUNDOWN_PHASE_OPTIONS.map((option) => (
                                                                    <SelectItem key={option.value} value={option.value} className="text-xs font-semibold">
                                                                        {option.label}
                                                                    </SelectItem>
                                                                ))}
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <div className="space-y-2">
                                                        <Label className="text-[10px] font-black text-primary/70 uppercase tracking-widest ml-1">Total Durasi</Label>
                                                        <div className="h-12 flex items-center px-5 rounded-2xl border border-border/40 bg-muted/30 text-sm font-bold text-foreground/70">
                                                            <Timer className="h-4 w-4 mr-2 text-primary/40" />
                                                            {formatDuration(getItemTotalSeconds(segment))}
                                                        </div>
                                                    </div>
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-12 w-12 rounded-2xl text-destructive hover:bg-destructive/10 transition-colors"
                                                        onClick={() => removeRundownSegment(segmentIndex)}
                                                    >
                                                        <Trash2 className="h-5 w-5" />
                                                    </Button>
                                                </div>

                                                <div className="mt-8 space-y-4 relative">
                                                    <div className="absolute left-6 top-0 bottom-0 w-px bg-gradient-to-b from-primary/20 via-border/40 to-transparent" />

                                                    {segment.items.map((item, itemIndex) => (
                                                        <div
                                                            key={itemIndex}
                                                            className={cn(
                                                                "relative pl-14 group/item",
                                                                rundownDrag?.kind === 'item' && rundownDrag.segmentIndex === segmentIndex && rundownDrag.itemIndex === itemIndex && "opacity-50"
                                                            )}
                                                            onDragOver={(dragEvent) => {
                                                                if (rundownDrag?.kind !== 'item' || rundownDrag.segmentIndex !== segmentIndex || rundownDrag.itemIndex === itemIndex) {
                                                                    return;
                                                                }

                                                                dragEvent.preventDefault();
                                                                dragEvent.stopPropagation();
                                                                dragEvent.dataTransfer.dropEffect = 'move';

                                                                if (rundownDropItem?.segmentIndex !== segmentIndex || rundownDropItem.itemIndex !== itemIndex) {
                                                                    setRundownDropItem({ segmentIndex, itemIndex });
                                                                }
                                                            }}
                                                            onDragLeave={(dragEvent) => {
                                                                dragEvent.stopPropagation();

                                                                if (dragEvent.currentTarget.contains(dragEvent.relatedTarget as Node | null)) {
                                                                    return;
                                                                }

                                                                if (rundownDropItem?.segmentIndex === segmentIndex && rundownDropItem.itemIndex === itemIndex) {
                                                                    setRundownDropItem(null);
                                                                }
                                                            }}
                                                            onDrop={(dragEvent) => {
                                                                if (rundownDrag?.kind !== 'item' || rundownDrag.segmentIndex !== segmentIndex) {
                                                                    return;
                                                                }

                                                                dragEvent.preventDefault();
                                                                dragEvent.stopPropagation();

                                                                const from = rundownDrag.itemIndex;
                                                                resetRundownDrag();
                                                                moveRundownItem(segmentIndex, from, itemIndex);
                                                            }}
                                                        >
                                                            <div className="absolute left-[22px] top-4 h-3 w-3 rounded-full border-2 border-primary bg-background shadow-lg z-10 group-hover/item:scale-125 transition-transform" />

                                                            <div
                                                                className={cn(
                                                                    "grid grid-cols-1 md:grid-cols-[32px_1fr_120px_48px] gap-4 items-center p-4 rounded-[20px] bg-background border border-border/30 shadow-sm transition-all hover:border-primary/20 hover:shadow-md",
                                                                    rundownDropItem?.segmentIndex === segmentIndex && rundownDropItem.itemIndex === itemIndex && "border-primary/50 ring-2 ring-primary/15"
                                                                )}
                                                            >
                                                                <div
                                                                    draggable
                                                                    role="button"
                                                                    tabIndex={0}
                                                                    aria-label={`Geser item ${item.title || itemIndex + 1}`}
                                                                    title="Geser untuk mengubah urutan item"
                                                                    onDragStart={(dragEvent) => {
                                                                        setRundownDrag({ kind: 'item', segmentIndex, itemIndex });
                                                                        dragEvent.dataTransfer.effectAllowed = 'move';
                                                                        dragEvent.dataTransfer.setData('text/plain', item.title || `Item ${itemIndex + 1}`);
                                                                    }}
                                                                    onDragEnd={resetRundownDrag}
                                                                    className="hidden md:flex h-10 w-7 cursor-grab items-center justify-center rounded-lg text-muted-foreground/30 hover:bg-muted/40 hover:text-primary active:cursor-grabbing"
                                                                >
                                                                    <GripVertical className="h-4 w-4" />
                                                                </div>
                                                                <div className="space-y-3">
                                                                    <div className="flex gap-2">
                                                                        <Dialog>
                                                                            <DialogTrigger asChild>
                                                                                <Button
                                                                                    type="button"
                                                                                    variant="outline"
                                                                                    className={cn(
                                                                                        "h-8 text-[9px] font-black uppercase tracking-widest rounded-lg border-dashed",
                                                                                        item.song ? "bg-primary/5 text-primary border-primary/20" : "text-muted-foreground/60"
                                                                                    )}
                                                                                >
                                                                                    {item.song ? (
                                                                                        <><Sparkles className="h-3 w-3 mr-1.5" /> {item.song.title}{(item.arrangement?.keys || item.song.arrangements?.[0]?.keys) ? <span className="ml-1.5 rounded-md border border-amber-300 bg-amber-400 px-2 py-0.5 text-[10px] font-black text-amber-950 shadow-sm">KEY: {item.arrangement?.keys || item.song.arrangements?.[0]?.keys}</span> : null}</>
                                                                                    ) : (
                                                                                        <><Plus className="h-3 w-3 mr-1.5" /> Lampirkan Lagu</>
                                                                                    )}
                                                                                </Button>
                                                                            </DialogTrigger>
                                                                            <DialogContent className="max-w-md rounded-[28px] p-0 overflow-hidden border-none shadow-2xl">
                                                                                <DialogHeader className="bg-muted/30 p-6 border-b">
                                                                                    <DialogTitle className="font-black tracking-tight">Song Bank</DialogTitle>
                                                                                    <DialogDescription>Pilih lagu untuk item rundown ini.</DialogDescription>
                                                                                </DialogHeader>
                                                                                <div className="p-6">
                                                                                    <div className="relative mb-4">
                                                                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/50" />
                                                                                        <Input placeholder="Cari lagu..." className="pl-10 h-10 rounded-xl" onChange={(e) => {
                                                                                            const term = e.target.value.toLowerCase();
                                                                                            document.querySelectorAll('.song-item-row').forEach((el: any) => {
                                                                                                el.style.display = el.getAttribute('data-title').toLowerCase().includes(term) ? 'flex' : 'none';
                                                                                            });
                                                                                        }} />
                                                                                    </div>
                                                                                    <div className="max-h-[300px] overflow-y-auto space-y-1 pr-2 custom-scrollbar">
                                                                                        {songs.map((song) => {
                                                                                            const arrangements = song.arrangements ?? [];
                                                                                            const selectSong = (arrangement: SongArrangement | null) => {
                                                                                                updateRundownItem(segmentIndex, itemIndex, {
                                                                                                    song_id: song.id,
                                                                                                    song,
                                                                                                    title: song.title,
                                                                                                    song_arrangement_id: arrangement?.id || null,
                                                                                                    arrangement,
                                                                                                });
                                                                                            };

                                                                                            return (
                                                                                                <div key={song.id} className="song-item-row space-y-1 rounded-xl border border-border/40 p-2" data-title={song.title}>
                                                                                                    {arrangements.length === 0 ? (
                                                                                                        <DialogClose asChild>
                                                                                                            <Button
                                                                                                                variant="ghost"
                                                                                                                className="w-full justify-between px-3 py-2 text-left text-xs font-semibold hover:bg-primary/5 hover:text-primary"
                                                                                                                onClick={() => selectSong(null)}
                                                                                                            >
                                                                                                                <span>{song.title}</span>
                                                                                                                <span className="text-[10px] font-normal text-muted-foreground">Tanpa arrangement</span>
                                                                                                            </Button>
                                                                                                        </DialogClose>
                                                                                                    ) : (
                                                                                                        <>
                                                                                                            <div className="flex items-center justify-between gap-3 px-3 py-2">
                                                                                                                <span className="text-xs font-bold text-foreground">{song.title}</span>
                                                                                                                <Badge variant="outline" className="text-[9px]">{arrangements.length} arrangement</Badge>
                                                                                                            </div>
                                                                                                            <div className="grid gap-1 sm:grid-cols-2">
                                                                                                                {arrangements.map((arrangement) => (
                                                                                                                    <DialogClose key={arrangement.id} asChild>
                                                                                                                        <Button
                                                                                                                            variant="ghost"
                                                                                                                            className="h-auto min-h-10 justify-between gap-2 rounded-lg border border-transparent px-3 py-2 text-left text-[11px] hover:border-primary/20 hover:bg-primary/5 hover:text-primary"
                                                                                                                            onClick={() => selectSong(arrangement)}
                                                                                                                        >
                                                                                                                            <span className="min-w-0 truncate font-semibold">{arrangement.name}</span>
                                                                                                                            <span className="flex shrink-0 items-center gap-1">
                                                                                                                                {arrangement.keys && <Badge className="border border-amber-300 bg-amber-400 px-1.5 py-0 text-[9px] font-black text-amber-950 hover:bg-amber-300">{arrangement.keys}</Badge>}
                                                                                                                                {arrangement.bpm && <span className="text-[9px] text-muted-foreground">{arrangement.bpm} BPM</span>}
                                                                                                                            </span>
                                                                                                                        </Button>
                                                                                                                    </DialogClose>
                                                                                                                ))}
                                                                                                            </div>
                                                                                                        </>
                                                                                                    )}
                                                                                                </div>
                                                                                            );
                                                                                        })}
                                                                                    </div>
                                                                                </div>
                                                                            </DialogContent>
                                                                        </Dialog>
                                                                    </div>
                                                                    <Input
                                                                        value={item.title}
                                                                        onChange={(e) => updateRundownItem(segmentIndex, itemIndex, { title: e.target.value })}
                                                                        placeholder="Judul Aktivitas"
                                                                        className="h-10 bg-muted/10 border-none rounded-xl text-xs font-bold focus:ring-0 px-3"
                                                                    />
                                                                    {item.song && item.song.arrangements && item.song.arrangements.length > 0 && (
                                                                        <div className="flex flex-col gap-2">
                                                                            <Select
                                                                                value={item.song_arrangement_id?.toString() || ""}
                                                                                onValueChange={(val) => {
                                                                                    const arrId = parseInt(val);
                                                                                    const arr = item.song?.arrangements.find(a => a.id === arrId);
                                                                                    updateRundownItem(segmentIndex, itemIndex, {
                                                                                        song_arrangement_id: arrId,
                                                                                        arrangement: arr || null
                                                                                    });
                                                                                }}
                                                                            >
                                                                                <SelectTrigger className="h-8 w-full md:w-64 text-[10px] font-bold bg-muted/20 border-none rounded-lg">
                                                                                    <SelectValue placeholder="Pilih Aransemen" />
                                                                                </SelectTrigger>
                                                                                <SelectContent>
                                                                                    {item.song.arrangements.map(arr => (
                                                                                        <SelectItem key={arr.id} value={arr.id.toString()} className="text-[10px] font-bold">
                                                                                            {arr.name} {arr.bpm ? `(${arr.bpm} BPM)` : ''}
                                                                                        </SelectItem>
                                                                                    ))}
                                                                                </SelectContent>
                                                                            </Select>

                                                                            {(item.arrangement?.song_flow || item.song?.arrangements?.[0]?.song_flow) && (
                                                                                <div className="flex items-center gap-1.5 px-3 py-1 bg-orange-50 dark:bg-orange-950 rounded-lg w-fit border border-orange-100/50">
                                                                                    <ListChecks className="h-2.5 w-2.5 text-orange-800 dark:text-orange-300" />
                                                                                    <span className="text-[9px] font-black text-orange-800 dark:text-orange-300 uppercase tracking-tight">
                                                                                        Flow: {item.arrangement?.song_flow || item.song?.arrangements?.[0]?.song_flow}
                                                                                    </span>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                                <div className="relative">
                                                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-black text-muted-foreground/40 uppercase">Min</span>
                                                                    <Input
                                                                        type="number"
                                                                        value={secondsToMinutesInput(item.duration_seconds)}
                                                                        onChange={(e) => updateRundownItem(segmentIndex, itemIndex, { duration_seconds: minutesToSeconds(e.target.value) })}
                                                                        className="h-10 bg-muted/20 border-border/20 rounded-xl px-4 text-xs font-black"
                                                                    />
                                                                </div>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    className="h-10 w-10 rounded-xl text-muted-foreground/40 hover:text-destructive hover:bg-destructive/5"
                                                                    onClick={() => removeRundownItem(segmentIndex, itemIndex)}
                                                                >
                                                                    <Minus className="h-4 w-4" />
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    ))}

                                                    <div className="pl-14 pt-2">
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            className="h-10 gap-2 text-[10px] font-black uppercase tracking-widest text-primary hover:bg-primary/5 rounded-xl border border-dashed border-primary/20"
                                                            onClick={() => addRundownItem(segmentIndex)}
                                                        >
                                                            <Plus className="h-4 w-4" />
                                                            Tambah Item
                                                        </Button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}

                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="w-full h-16 rounded-[28px] border-dashed border-2 border-muted-foreground/20 bg-muted/5 hover:bg-primary/5 hover:border-primary/20 transition-all flex flex-col items-center justify-center gap-1 group"
                                            onClick={addRundownSegment}
                                        >
                                            <div className="flex items-center gap-2 text-sm font-bold text-foreground/70 group-hover:text-primary">
                                                <Plus className="h-5 w-5" />
                                                Tambah Segment Rundown Baru
                                            </div>
                                        </Button>
                                    </div>
                                </div>
                            )}

                            {/* Tab 3: Volunteers */}
                            {activeTab === 'volunteers' && (
                                <div className="p-4 sm:p-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                    <div className="flex items-center justify-between">
                                        <div className="space-y-1">
                                            <h3 className="text-lg font-bold text-foreground/90">Penugasan Tim Pelayanan</h3>
                                            <p className="text-xs text-muted-foreground font-medium">
                                                {isDepartmentScheduler
                                                    ? 'Anda hanya dapat mengatur penugasan untuk departemen yang menjadi hak akses Anda.'
                                                    : 'Tentukan volunteer yang akan bertugas.'}
                                            </p>
                                        </div>
                                        <Badge variant="outline" className="px-4 py-2 rounded-xl bg-primary/5 border-primary/10 text-primary font-bold text-[10px] uppercase tracking-widest">
                                            {data.volunteers.filter(v => v.member_id).length} Posisi Terisi
                                        </Badge>
                                    </div>

                                    {volunteerGroups.length > 0 ? (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                            {volunteerGroups.map((group) => (
                                                <div key={group.category} className="rounded-[32px] border border-border/40 bg-card/50 overflow-hidden shadow-sm hover:shadow-md transition-all">
                                                    <div className="bg-muted/30 px-6 py-4 border-b border-border/40 flex items-center justify-between">
                                                        <h4 className="text-xs font-black tracking-[0.15em] text-foreground/70 uppercase flex items-center gap-2">
                                                            <Users className="h-4 w-4 text-primary/50" />
                                                            {group.category}
                                                        </h4>
                                                        <Badge className="bg-primary/10 text-primary hover:bg-primary/20 border-none font-bold text-[10px]">
                                                            {group.roles.length} Posisi
                                                        </Badge>
                                                    </div>
                                                    <div className="p-4 space-y-3">
                                                        {group.roles.map((role) => (
                                                            <div key={role.id} className="flex flex-col gap-2 p-3 rounded-2xl bg-background border border-border/30 group/role hover:border-primary/20 transition-all">
                                                                <div className="flex items-center justify-between px-1">
                                                                    <span className="text-[10px] font-bold text-muted-foreground/70 uppercase tracking-tighter">{role.role_name}</span>
                                                                    {getVolunteer(group.category, role.role_name, role.id) && (
                                                                        <CheckCircle2 className="h-3 w-3 text-orange-500" />
                                                                    )}
                                                                </div>
                                                                <SearchableSelect
                                                                    value={getVolunteer(group.category, role.role_name, role.id)?.member_id ?? null}
                                                                    onSelect={(val) => setVolunteerValue(group.category, role.role_name, val, role.id)}
                                                                    external_members={external_members}
                                                                />
                                                                <ScheduledBy name={getVolunteer(group.category, role.role_name, role.id)?.scheduled_by_name} />
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="flex flex-col items-center justify-center py-20 px-10 rounded-[40px] border-2 border-dashed border-muted-foreground/20 bg-muted/5 text-center">
                                            <div className="h-20 w-20 rounded-[28px] bg-background border border-border/40 flex items-center justify-center shadow-inner mb-6">
                                                <Users className="h-10 w-10 text-muted-foreground/20" />
                                            </div>
                                            <h4 className="text-xl font-bold text-foreground/90">Kategori Belum Dipilih</h4>
                                            <Button
                                                variant="outline"
                                                className="mt-8 h-12 px-8 rounded-2xl border-primary/20 text-primary font-bold hover:bg-primary/5"
                                                onClick={() => setActiveTab('basic')}
                                            >
                                                Kembali ke Informasi Dasar
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="flex shrink-0 items-center justify-between border-t border-border/40 bg-background p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:p-8">
                            <div className="hidden items-center gap-3 text-muted-foreground sm:flex">
                                <div className="h-2 w-2 rounded-full bg-orange-500 animate-pulse" />
                                <span className="text-[10px] font-bold uppercase tracking-widest opacity-60">Sistem Siap</span>
                            </div>
                            <div className="flex w-full justify-end gap-2 sm:w-auto sm:gap-4">
                                <DialogClose asChild>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="h-11 px-4 sm:h-14 sm:px-8 rounded-xl sm:rounded-[20px] font-bold text-muted-foreground hover:text-foreground hover:bg-muted/50"
                                    >
                                        Batal
                                    </Button>
                                </DialogClose>
                                <Button
                                    type="submit"
                                    disabled={processing || departmentScheduleProcessing}
                                    className="h-11 flex-1 px-4 sm:h-14 sm:flex-none sm:px-10 rounded-xl sm:rounded-[20px] font-bold shadow-2xl shadow-primary/20 hover:shadow-primary/40 transition-all duration-500 active:scale-95"
                                >
                                    {processing || departmentScheduleProcessing
                                        ? 'Menyimpan...'
                                        : isDepartmentScheduler
                                          ? 'Simpan Penjadwalan'
                                          : editingEvent
                                            ? 'Simpan Perubahan'
                                            : 'Buat Event'}
                                </Button>
                            </div>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Detail Modal */}
            <Dialog
                open={!!viewingEvent}
                onOpenChange={(open) => !open && setViewingEvent(null)}
            >
                <DialogContent className="flex max-h-[calc(100vh-2rem)] max-w-2xl flex-col overflow-hidden rounded-2xl p-0 sm:max-h-[calc(100vh-3rem)]">
                    {viewingEvent && (
                        <>
                            <DialogHeader className="sr-only">
                                <DialogTitle>Detail Event</DialogTitle>
                                <DialogDescription>
                                    Informasi lengkap tentang event pelayanan
                                    termasuk tanggal, waktu, lokasi, dan
                                    volunteer yang bertugas.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="relative max-h-[30vh] min-h-[150px] aspect-video w-full shrink-0 bg-muted sm:max-h-[32vh]">
                                {getEventImageUrl(viewingEvent.image_path) ? (
                                    <img
                                        src={getEventImageUrl(viewingEvent.image_path) ?? undefined}
                                        alt={viewingEvent.title}
                                        className="h-full w-full object-cover"
                                    />
                                ) : (
                                    <div className="flex h-full w-full items-center justify-center text-muted-foreground/30">
                                        <ImageIcon className="h-16 w-16" />
                                    </div>
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                                <div className="absolute right-6 bottom-6 left-6 text-white">
                                    <Badge className="mb-3 border-0 bg-primary text-primary-foreground">
                                        {viewingEvent.category}
                                    </Badge>
                                    <h2 className="text-3xl font-bold tracking-tight">
                                        {viewingEvent.title}
                                    </h2>
                                </div>
                            </div>

                            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5 sm:space-y-8 sm:p-8">
                                <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
                                            Tanggal
                                        </p>
                                        <p className="text-sm font-semibold">
                                            {viewingEvent.date
                                                ? new Date(
                                                      viewingEvent.date,
                                                  ).toLocaleDateString(
                                                      'id-ID',
                                                      {
                                                          weekday: 'long',
                                                          year: 'numeric',
                                                          month: 'long',
                                                          day: 'numeric',
                                                      },
                                                  )
                                                : '-'}
                                        </p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
                                            Waktu
                                        </p>
                                        <p className="text-sm font-semibold">
                                            {viewingEvent.time}
                                        </p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
                                            Waktu Absen
                                        </p>
                                        <p className="text-sm font-semibold">
                                            {viewingEvent.attendance_start_time || '-'}
                                        </p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
                                            Lokasi
                                        </p>
                                        <p className="text-sm font-semibold">
                                            {viewingEvent.location}
                                        </p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
                                            Target
                                        </p>
                                        <p className="text-sm font-semibold">
                                            {viewingEvent.expected} Peserta
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <h4 className="flex items-center gap-2 text-sm font-bold tracking-widest text-primary uppercase">
                                        <MapPin className="h-4 w-4" />
                                        Alamat Lokasi
                                    </h4>
                                    <p className="rounded-xl border bg-muted/50 p-4 text-sm leading-relaxed text-muted-foreground">
                                        {viewingEvent.address}
                                    </p>
                                </div>

                                {(viewingEvent.rundown_segments?.length || 0) >
                                    0 && (
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between gap-4">
                                            <h4 className="flex items-center gap-2 text-sm font-bold tracking-widest text-primary uppercase">
                                                <ListChecks className="h-4 w-4" />
                                                Rundown Event
                                            </h4>
                                            <Badge
                                                variant="outline"
                                                className="rounded-md"
                                            >
                                                Total{' '}
                                                {formatDuration(
                                                    getRundownTotalSeconds(
                                                        viewingEvent.rundown_segments,
                                                    ),
                                                )}
                                            </Badge>
                                        </div>
                                        <div className="space-y-3 rounded-2xl border bg-muted/30 p-5">
                                            {viewingEvent.rundown_segments?.map(
                                                (segment, segmentIndex) => (
                                                    <div
                                                        key={
                                                            segment.id ??
                                                            segmentIndex
                                                        }
                                                        className="rounded-lg border bg-background p-4"
                                                    >
                                                        <div className="flex items-center justify-between gap-4">
                                                            <div>
                                                                <p className="text-sm font-bold text-foreground">
                                                                    {segmentIndex +
                                                                        1}
                                                                    .{' '}
                                                                    {
                                                                        segment.title
                                                                    }
                                                                </p>
                                                                <p className="text-xs text-muted-foreground">
                                                                    Detail item{' '}
                                                                    {formatDuration(
                                                                        getItemTotalSeconds(
                                                                            segment,
                                                                        ),
                                                                    )}
                                                                </p>
                                                            </div>
                                                            <Badge
                                                                variant="secondary"
                                                                className="rounded-md"
                                                            >
                                                                {formatDuration(
                                                                    segment.duration_seconds,
                                                                )}
                                                            </Badge>
                                                        </div>
                                                        {segment.items.length >
                                                            0 && (
                                                            <div className="mt-3 divide-y">
                                                                {segment.items.map(
                                                                    (
                                                                        item,
                                                                        itemIndex,
                                                                    ) => (
                                                                        <div
                                                                            key={
                                                                                item.id ??
                                                                                itemIndex
                                                                            }
                                                                            className="flex items-center justify-between gap-3 py-2 text-sm"
                                                                        >
                                                                            <div className="flex flex-col gap-0.5">
                                                                                <p className="text-xs font-semibold text-foreground">{item.title}</p>
                                                                                {item.song && (
                                                                                    <div className="space-y-1 mt-1">
                                                                                        <p className="text-[10px] text-primary font-medium flex items-center gap-1">
                                                                                            <Music className="h-2.5 w-2.5" />
                                                                                            {item.song.title}
                                                                                            <span className="rounded-md border border-amber-300 bg-amber-400 px-2 py-0.5 text-[10px] font-black text-amber-950 shadow-sm">KEY: {item.arrangement?.keys || item.song.arrangements?.[0]?.keys || '-'}</span>
                                                                                        </p>
                                                                                        {(item.arrangement?.song_flow || item.song.arrangements?.[0]?.song_flow) && (
                                                                                            <p className="text-[9px] text-orange-800 dark:text-orange-300 font-bold uppercase tracking-tight ml-3.5">
                                                                                                Flow: {item.arrangement?.song_flow || item.song.arrangements?.[0]?.song_flow}
                                                                                            </p>
                                                                                        )}
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                            <span className="font-medium">
                                                                                {formatDuration(
                                                                                    item.duration_seconds,
                                                                                )}
                                                                            </span>
                                                                        </div>
                                                                    ),
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                ),
                                            )}
                                        </div>
                                    </div>
                                )}

                                {viewingEvent.volunteers &&
                                    viewingEvent.volunteers.length > 0 && (
                                        <div className="space-y-4">
                                            <div className="flex flex-wrap items-center justify-between gap-3">
                                                <h4 className="flex items-center gap-2 text-sm font-bold tracking-widest text-primary uppercase">
                                                    <Users className="h-4 w-4" />
                                                    Volunteer Melayani
                                                </h4>
                                                <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold text-muted-foreground">
                                                    <span className="flex items-center gap-1.5">
                                                        <span className="h-2 w-2 rounded-full bg-orange-500" />
                                                        Accepted
                                                    </span>
                                                    <span className="flex items-center gap-1.5">
                                                        <span className="h-2 w-2 rounded-full bg-amber-500" />
                                                        Pending
                                                    </span>
                                                    <span className="flex items-center gap-1.5">
                                                        <span className="h-2 w-2 rounded-full bg-rose-500" />
                                                        Declined
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-1 gap-x-8 gap-y-3 rounded-2xl border border-primary/10 bg-muted/30 p-5 md:grid-cols-2">
                                                {viewingEvent.volunteers.map(
                                                    (v) => (
                                                        <div
                                                            key={v.id}
                                                            className="flex items-center justify-between gap-3 border-b border-muted py-2 last:border-0"
                                                        >
                                                            <div className="min-w-0">
                                                                <p className="truncate text-xs font-bold text-foreground">
                                                                    {v.member
                                                                        ?.namalengkap ||
                                                                        'Unknown'}
                                                                </p>
                                                                <p className="truncate text-[11px] font-medium text-muted-foreground">
                                                                    {v.role_category} - {v.role_name}
                                                                </p>
                                                                <ScheduledBy name={v.scheduled_by_name} />
                                                            </div>
                                                            <Badge
                                                                variant="outline"
                                                                className={cn(
                                                                    'shrink-0 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                                                                    v.response_status === 'accepted'
                                                                        ? 'border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-800 dark:bg-orange-950 dark:text-orange-300'
                                                                        : v.response_status === 'declined'
                                                                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                                                                          : 'border-amber-200 bg-amber-50 text-amber-700',
                                                                )}
                                                            >
                                                                {v.response_status === 'accepted'
                                                                                                                                        ? 'Accepted'
                                                                    : v.response_status === 'declined'
                                                                                                                                            ? 'Declined'
                                                                                                                                            : 'Pending'}
                                                            </Badge>
                                                        </div>
                                                    ),
                                                )}
                                            </div>
                                        </div>
                                    )}

                                <div className="flex justify-end gap-3 pt-4">
                                    <Button
                                        variant="outline"
                                        className="h-11 rounded-xl px-6"
                                        onClick={() => setViewingEvent(null)}
                                    >
                                        Tutup
                                    </Button>
                                    {(viewingEvent.rundown_segments?.length ||
                                        0) > 0 && (
                                        <Button
                                            variant="outline"
                                            className="h-11 gap-2 rounded-xl px-6"
                                            onClick={() => {
                                                setViewingEvent(null);
                                                setRundownEvent(viewingEvent);
                                            }}
                                        >
                                            <Timer className="h-4 w-4" />
                                            Jalankan Rundown
                                        </Button>
                                    )}
                                    <Button
                                        className="h-11 gap-2 rounded-xl px-8"
                                        onClick={() => {
                                            setViewingEvent(null);
                                            setQrEvent(viewingEvent);
                                        }}
                                    >
                                        <QrCode className="h-4 w-4" />
                                        Generate QR
                                    </Button>
                                </div>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Rundown Timer Modal */}
            <Dialog
                open={!!rundownEvent}
                onOpenChange={(open) => !open && setRundownEvent(null)}
            >
                <DialogContent className="max-w-4xl overflow-hidden rounded-2xl p-0">
                    {rundownEvent && (
                        <>
                            <DialogHeader className="border-b p-6">
                                <DialogTitle className="flex items-center gap-2 text-2xl">
                                    <Timer className="h-5 w-5 text-primary" />
                                    Timer Rundown
                                </DialogTitle>
                                <DialogDescription>
                                    {rundownEvent.title} - total rencana{' '}
                                    {formatDuration(rundownTotalSeconds)}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="grid gap-0 lg:grid-cols-[320px_1fr]">
                                <div
                                    className={`border-b p-6 lg:border-r lg:border-b-0 ${overdueSeconds > 0 ? 'bg-red-50 text-red-950 dark:bg-red-950/20 dark:text-red-100' : 'bg-muted/20'}`}
                                >
                                    <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">
                                        Waktu Berjalan
                                    </p>
                                    <div
                                        className={`mt-3 font-mono text-6xl font-bold tracking-tight ${overdueSeconds > 0 ? 'text-red-600 dark:text-red-300' : 'text-foreground'}`}
                                    >
                                        {formatDuration(elapsedSeconds)}
                                    </div>
                                    <div className="mt-4 grid grid-cols-2 gap-3">
                                        <div className="rounded-lg border bg-background/80 p-3">
                                            <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
                                                Target Item
                                            </p>
                                            <p className="mt-1 font-mono text-lg font-semibold">
                                                {formatDuration(activeItemDuration)}
                                            </p>
                                        </div>
                                        <div
                                            className={`rounded-lg border p-3 ${overdueSeconds > 0 ? 'border-red-200 bg-red-100 dark:border-red-900 dark:bg-red-950/30' : 'bg-background/80'}`}
                                        >
                                            <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
                                                Lewat
                                            </p>
                                            <p
                                                className={`mt-1 font-mono text-lg font-semibold ${overdueSeconds > 0 ? 'text-red-700 dark:text-red-300' : ''}`}
                                            >
                                                {formatDuration(overdueSeconds)}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="mt-6 flex gap-2">
                                        <Button
                                            className="flex-1 gap-2"
                                            disabled={rundownEvent.live_session?.status === 'running'}
                                            onClick={() => {
                                                router.post(
                                                    `/live-events/${rundownEvent.id}/start`,
                                                    { from_events: true },
                                                    { preserveScroll: true },
                                                );
                                            }}
                                        >
                                            <Play className="h-4 w-4" />
                                            {rundownEvent.live_session?.status === 'running' ? 'Sedang berjalan' : 'Start'}
                                        </Button>
                                        <Button
                                            className="flex-1 gap-2"
                                            disabled={rundownEvent.live_session?.status !== 'running'}
                                            onClick={() => {
                                                router.post(
                                                    `/live-events/${rundownEvent.id}/next`,
                                                    { from_events: true },
                                                    { preserveScroll: true },
                                                );
                                            }}
                                        >
                                            <ChevronUp className="h-4 w-4 rotate-90" />
                                            Next Item
                                        </Button>
                                        <Button
                                            variant="outline"
                                            size="icon"
                                            onClick={() => {
                                                router.reload({
                                                    only: ['events'],
                                                });
                                            }}
                                            title="Muat ulang status rundown"
                                        >
                                            <RotateCcw className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>

                                <div className="max-h-[70vh] overflow-y-auto p-6">
                                    <div className="space-y-3">
                                        {rundownTimerPlan.map((segment) => {
                                            const isActive = segment.index === currentSegmentIndex && liveSession?.status === 'running';
                                            const isDone = segment.index < currentSegmentIndex;
                                            const isLate = isActive && overdueSeconds > 0;

                                            return (
                                                <div
                                                    key={
                                                        segment.id ??
                                                        segment.index
                                                    }
                                                    className={`rounded-xl border p-4 transition-colors ${
                                                        isActive
                                                            ? 'border-primary bg-primary/5'
                                                            : isDone
                                                              ? 'bg-muted/30 text-muted-foreground'
                                                              : 'bg-background'
                                                    } ${isLate ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/20' : ''}`}
                                                >
                                                    <div className="flex items-center justify-between gap-4">
                                                        <div>
                                                            <p className="text-sm font-bold">
                                                                {segment.index +
                                                                    1}
                                                                .{' '}
                                                                {segment.title}
                                                            </p>
                                                            <p className="mt-1 text-xs text-muted-foreground">
                                                                {formatDuration(
                                                                    segment.startsAt,
                                                                )}{' '}
                                                                -{' '}
                                                                {formatDuration(
                                                                    segment.endsAt,
                                                                )}
                                                            </p>
                                                        </div>
                                                        <Badge
                                                            className="rounded-md"
                                                            variant={
                                                                isActive
                                                                    ? 'default'
                                                                    : 'outline'
                                                            }
                                                        >
                                                            {isActive
                                                                ? 'Berjalan'
                                                                : isDone
                                                                  ? 'Selesai'
                                                                  : formatDuration(
                                                                        segment.duration,
                                                                    )}
                                                        </Badge>
                                                    </div>

                                                    {segment.items.length >
                                                        0 && (
                                                        <div className="mt-3 divide-y">
                                                            {segment.items.map(
                                                                (
                                                                    item,
                                                                    itemIndex,
                                                                ) => (
                                                                    <div
                                                                        key={
                                                                            item.id ??
                                                                            itemIndex
                                                                        }
                                                                        className="flex items-center justify-between gap-3 py-2 text-sm"
                                                                    >
                                                                        <div className="flex items-center gap-2">
                                                                            <span className="text-muted-foreground">
                                                                                {item.title}
                                                                            </span>
                                                                            {item.song && (
                                                                                <Badge variant="secondary" className="h-4 px-1 text-[9px] font-bold">
                                                                                    {item.arrangement?.keys || item.song.arrangements?.[0]?.keys || '-'}
                                                                                </Badge>
                                                                            )}
                                                                        </div>
                                                                        <span className="font-medium">
                                                                            {formatDuration(
                                                                                item.duration_seconds,
                                                                            )}
                                                                        </span>
                                                                    </div>
                                                                ),
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Copy Rundown Modal */}
            <Dialog
                open={isCopyRundownModalOpen}
                onOpenChange={(open) => {
                    setIsCopyRundownModalOpen(open);

                    if (!open) {
                        setCopyRundownSearch('');
                    }
                }}
            >
                <DialogContent className="max-w-2xl overflow-hidden rounded-[28px] p-0">
                    <DialogHeader className="border-b border-border/40 bg-gradient-to-br from-primary/10 via-background to-background p-6">
                        <DialogTitle className="text-xl font-black tracking-tight">
                            Salin Rundown dari Event Lain
                        </DialogTitle>
                        <DialogDescription className="text-xs font-medium text-muted-foreground">
                            Pilih event sumber. Segmen, fase, urutan, lagu, dan durasi akan disalin ke rundown event ini.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-3 p-6">
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={copyRundownSearch}
                                onChange={(e) => setCopyRundownSearch(e.target.value)}
                                placeholder="Cari judul atau tanggal event..."
                                className="h-10 rounded-xl pl-9"
                            />
                        </div>

                        {data.rundown_segments.length > 0 && (
                            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
                                Rundown yang sedang diedit akan diganti. Simpan event setelah menyalin untuk menerapkan.
                            </div>
                        )}

                        <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
                            {copyRundownSources.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-border/60 p-8 text-center">
                                    <p className="text-sm font-bold text-foreground">
                                        Tidak ada rundown untuk disalin
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">
                                        Event lain belum memiliki rundown, atau pencarian tidak cocok.
                                    </p>
                                </div>
                            ) : (
                                copyRundownSources.map((source) => (
                                    <div
                                        key={source.id}
                                        className="flex flex-col gap-3 rounded-2xl border border-border/50 bg-card/60 p-4 transition-colors hover:border-primary/30 hover:bg-primary/[0.03] sm:flex-row sm:items-center sm:justify-between"
                                    >
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-bold text-foreground">
                                                {source.title}
                                            </p>
                                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                                                <span>
                                                    {source.date
                                                        ? format(
                                                              new Date(`${source.date}T00:00:00`),
                                                              'd MMM yyyy',
                                                              { locale: id },
                                                          )
                                                        : 'Tanpa tanggal'}
                                                </span>
                                                <span className="text-border">•</span>
                                                <span>{source.category}</span>
                                                <span className="text-border">•</span>
                                                <span>{source.rundown_segments.length} segmen</span>
                                                <span className="text-border">•</span>
                                                <span>
                                                    {formatDuration(
                                                        getRundownTotalSeconds(source.rundown_segments),
                                                    )}
                                                </span>
                                            </div>
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() => copyRundownFromEvent(source)}
                                            className="shrink-0 rounded-xl font-bold"
                                        >
                                            <Copy className="mr-1.5 h-3.5 w-3.5" />
                                            Salin
                                        </Button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    <DialogFooter className="border-t border-border/40 p-4">
                        <DialogClose asChild>
                            <Button type="button" variant="ghost" className="font-semibold">
                                Batal
                            </Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* QR Code Modal */}
            <Dialog
                open={!!qrEvent}
                onOpenChange={(open) => !open && setQrEvent(null)}
            >
                <DialogContent className="sm:max-w-md">
                    {qrEvent && (
                        <>
                            <DialogHeader>
                                <DialogTitle className="text-center">
                                    {qrEvent.title}
                                </DialogTitle>
                                <DialogDescription className="text-center">
                                    Minta jemaat untuk scan QR ini dari HP
                                    mereka
                                </DialogDescription>
                            </DialogHeader>
                            <div className="flex min-w-0 flex-col items-center justify-center gap-4 sm:gap-6 sm:p-6">
                                <div className="max-w-full rounded-xl border bg-white p-4 shadow-sm">
                                    <QRCodeComponent
                                        value={`${window.location.origin}/attendance/${qrEvent.id}/scan?event_id=${qrEvent.id}`}
                                        size={256}
                                        className="h-auto max-w-full"
                                        level="H"
                                    />
                                </div>
                                <div className="space-y-2 text-center">
                                    <p className="text-sm font-medium text-foreground">
                                        {qrEvent.date
                                            ? new Date(
                                                  qrEvent.date,
                                              ).toLocaleDateString('id-ID', {
                                                  weekday: 'long',
                                                  year: 'numeric',
                                                  month: 'long',
                                                  day: 'numeric',
                                              })
                                            : '-'}{' '}
                                        • {qrEvent.time}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {qrEvent.location}
                                    </p>
                                </div>
                            </div>
                            <DialogFooter className="sm:justify-center">
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={() => setQrEvent(null)}
                                >
                                    Tutup
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
