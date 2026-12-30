import { Head, router } from '@inertiajs/react';
import {
    CalendarDays,
    Check,
    ClipboardList,
    Clock3,
    Copy,
    MapPin,
    Search,
    ShieldCheck,
    UserRound,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import ScheduledBy from '@/components/scheduled-by';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectLabel,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface Department {
    id: number;
    name: string;
    sort_order?: number;
}

interface CategoryRole {
    id: number;
    role_name: string;
    department: Department;
}

interface Category {
    id: number;
    name: string;
    roles: CategoryRole[];
}

interface Member {
    idjemaat: string;
    namalengkap: string;
    email?: string | null;
    foto_url?: string | null;
}

type ResponseStatus = 'pending' | 'accepted' | 'declined';

interface Volunteer {
    scheduled_by_name?: string | null;
    id: number;
    member_id: string | number;
    role_category: string;
    role_name: string;
    response_status?: ResponseStatus | 'rejected' | null;
    replaces_id?: number | null;
    response_reason?: string | null;
    attendance_confirmed?: boolean | null;
    attendance_confirmed_at?: string | null;
    member?: Member | null;
}

const RESPONSE_STATUS_META: Record<
    string,
    { label: string; badgeClass: string }
> = {
    pending: {
        label: 'Menunggu Konfirmasi',
        badgeClass: 'border-amber-300 bg-amber-100 text-amber-800',
    },
    accepted: {
        label: 'Confirm',
        badgeClass: 'border-emerald-300 bg-emerald-100 text-emerald-800',
    },
    declined: {
        label: 'Decline',
        badgeClass: 'border-red-300 bg-red-100 text-red-800',
    },
};

interface Event {
    id: number;
    title: string;
    date: string | null;
    time: string | null;
    location: string | null;
    category: string;
    volunteers: Volunteer[];
}

interface DepartmentGroup {
    department: Department;
    roles: CategoryRole[];
}

function formatEventDate(date: string | null): string {
    if (!date) {
        return 'Tanggal belum ditentukan';
    }

    const parsedDate = new Date(`${date.slice(0, 10)}T00:00:00`);

    if (Number.isNaN(parsedDate.getTime())) {
        return date;
    }

    return new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(parsedDate);
}

function matchVolunteersToRoles(event: Event, roles: CategoryRole[]) {
    const usedRoleIds = new Set<number>();
    const assignments: Record<number, string> = {};
    const attendanceStates: Record<number, boolean> = {};

    const history: Record<number, Volunteer[]> = {};
    const slots = new Map<number, CategoryRole>();

    // A replacement inherits the original slot, even when two slots share a name.
    for (const volunteer of [...event.volunteers].sort((a, b) => a.id - b.id)) {
        const matchingRole =
            slots.get(volunteer.replaces_id ?? 0) ??
            roles.find(
                (role) =>
                    !usedRoleIds.has(role.id) &&
                    role.department.name === volunteer.role_category &&
                    role.role_name === volunteer.role_name,
            );

        if (matchingRole) {
            usedRoleIds.add(matchingRole.id);
            slots.set(volunteer.id, matchingRole);

            if (
                ['declined', 'rejected'].includes(
                    volunteer.response_status ?? '',
                )
            ) {
                (history[matchingRole.id] ??= []).push(volunteer);
                continue;
            }

            assignments[matchingRole.id] = String(volunteer.member_id);
            attendanceStates[matchingRole.id] =
                volunteer.attendance_confirmed === true;
        }
    }

    return { assignments, attendanceStates, history };
}

export default function EventScheduling({
    events = [],
    categories = [],
    external_members = [],
    can_manage_events = false,
    can_select_copy_departments = false,
    authorized_department_ids = [],
}: {
    events: Event[];
    categories: Category[];
    external_members: Member[];
    can_manage_events: boolean;
    can_select_copy_departments: boolean;
    authorized_department_ids: number[];
}) {
    const [selectedEventId, setSelectedEventId] = useState<number | null>(null);
    const [eventSearch, setEventSearch] = useState('');
    const [assignments, setAssignments] = useState<Record<number, string>>({});
    const [attendanceStates, setAttendanceStates] = useState<
        Record<number, boolean>
    >({});
    const [dirtyAttendance, setDirtyAttendance] = useState<Set<number>>(
        () => new Set(),
    );
    const [acceptedRoles, setAcceptedRoles] = useState<Set<number>>(
        () => new Set(),
    );
    const [dirtyAcceptances, setDirtyAcceptances] = useState<Set<number>>(
        () => new Set(),
    );
    const [acceptingAssignmentId, setAcceptingAssignmentId] = useState<
        number | null
    >(null);
    const [activeRoleId, setActiveRoleId] = useState<number | null>(null);
    const [memberQueries, setMemberQueries] = useState<Record<number, string>>(
        {},
    );
    const [processing, setProcessing] = useState(false);
    const [dragOverRoleId, setDragOverRoleId] = useState<number | null>(null);
    const [departmentOrder, setDepartmentOrder] = useState<number[] | null>(
        null,
    );
    const [columnDragOverId, setColumnDragOverId] = useState<number | null>(
        null,
    );
    const [copyDialogOpen, setCopyDialogOpen] = useState(false);
    const [copyDepartment, setCopyDepartment] = useState<Department | null>(
        null,
    );
    const [excludedCopyDepartments, setExcludedCopyDepartments] = useState<
        number[]
    >([]);
    const [copySearch, setCopySearch] = useState('');
    const [copyOverwrite, setCopyOverwrite] = useState(false);
    const dragSourceRef = useRef<{
        roleId: number;
        departmentId: number;
    } | null>(null);
    const columnDragRef = useRef<number | null>(null);
    const authorizedDepartments = useMemo(
        () => new Set(authorized_department_ids),
        [authorized_department_ids],
    );
    const [now, setNow] = useState(Date.now);
    const eventTimes = useMemo(
        () =>
            events.map((event) => ({
                event,
                // Event dates and times are stored in Asia/Jakarta (UTC+07:00).
                start:
                    event.date && event.time
                        ? Date.parse(
                              `${event.date.slice(0, 10)}T${event.time}+07:00`,
                          )
                        : NaN,
            })),
        [events],
    );
    const cutoff = now - 24 * 60 * 60 * 1000;
    const visibleEvents = useMemo(() => {
        const query = eventSearch.trim().toLocaleLowerCase();

        return eventTimes.filter(
            ({ event, start }) =>
                !(start < cutoff) &&
                (event.title.toLocaleLowerCase().includes(query) ||
                    event.category.toLocaleLowerCase().includes(query)),
        );
    }, [cutoff, eventSearch, eventTimes]);

    const upcomingEvents = visibleEvents
        .filter(({ start }) => !Number.isFinite(start) || start >= now)
        .sort((a, b) => a.start - b.start)
        .map(({ event }) => event);
    const pastEvents = visibleEvents
        .filter(({ start }) => start < now)
        .sort((a, b) => b.start - a.start)
        .map(({ event }) => event);

    useEffect(() => {
        // Refresh the list when an event starts or leaves the 24-hour window.
        let nextChange = Infinity;

        for (const { start } of eventTimes) {
            if (start >= now) {
                nextChange = Math.min(nextChange, start + 1);
            } else if (start >= cutoff) {
                nextChange = Math.min(
                    nextChange,
                    start + 24 * 60 * 60 * 1000 + 1,
                );
            }
        }

        if (Number.isFinite(nextChange)) {
            const timer = window.setTimeout(
                () => setNow(Date.now()),
                Math.min(nextChange - Date.now(), 2_147_483_647),
            );

            return () => window.clearTimeout(timer);
        }
    }, [cutoff, eventTimes, now]);
    const selectedEvent = events.find((event) => event.id === selectedEventId);
    const selectedCategory = categories.find(
        (category) => category.name === selectedEvent?.category,
    );
    const eventRoles = useMemo(
        () => selectedCategory?.roles ?? [],
        [selectedCategory],
    );
    const savedSchedule = useMemo(
        () =>
            selectedEvent
                ? matchVolunteersToRoles(selectedEvent, eventRoles)
                : null,
        [selectedEvent, eventRoles],
    );
    const lastSavedSchedule = useRef(savedSchedule);
    useEffect(() => {
        const previous = lastSavedSchedule.current;
        lastSavedSchedule.current = savedSchedule;

        if (!previous || !savedSchedule) {
            return;
        }

        // Refresh saved positions while keeping unsaved edits in other slots.
        setAssignments((draft) => {
            const next = { ...draft };

            for (const role of eventRoles) {
                if (draft[role.id] === previous.assignments[role.id]) {
                    if (savedSchedule.assignments[role.id]) {
                        next[role.id] = savedSchedule.assignments[role.id];
                    } else {
                        delete next[role.id];
                    }
                }
            }

            return next;
        });
        setAttendanceStates((draft) => {
            const next = { ...draft };

            for (const role of eventRoles) {
                if (draft[role.id] === previous.attendanceStates[role.id]) {
                    next[role.id] =
                        savedSchedule.attendanceStates[role.id] ?? false;
                }
            }

            return next;
        });
    }, [eventRoles, savedSchedule]);

    useEffect(() => {
        if (!selectedEventId || processing || activeRoleId !== null) {
            return;
        }

        const refresh = () => {
            if (document.visibilityState === 'visible') {
                router.reload({ only: ['events'] });
            }
        };
        const timer = window.setInterval(refresh, 30000);
        window.addEventListener('focus', refresh);

        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
        };
    }, [activeRoleId, processing, selectedEventId]);

    const departmentGroups = useMemo(() => {
        const groups = new Map<number, DepartmentGroup>();

        eventRoles.forEach((role) => {
            const current = groups.get(role.department.id);

            if (current) {
                current.roles.push(role);
            } else {
                groups.set(role.department.id, {
                    department: role.department,
                    roles: [role],
                });
            }
        });

        return Array.from(groups.values()).sort((first, second) => {
            const orderDiff =
                (first.department.sort_order ?? 0) -
                (second.department.sort_order ?? 0);

            if (orderDiff !== 0) {
                return orderDiff;
            }

            return first.department.name.localeCompare(second.department.name);
        });
    }, [eventRoles]);
    const orderedDepartmentGroups = useMemo(() => {
        if (!departmentOrder) {
            return departmentGroups;
        }

        const groupsById = new Map(
            departmentGroups.map((group) => [group.department.id, group]),
        );
        const ordered = departmentOrder
            .map((id) => groupsById.get(id))
            .filter((group) => group !== undefined);
        const missing = departmentGroups.filter(
            (group) => !departmentOrder.includes(group.department.id),
        );

        return [...ordered, ...missing];
    }, [departmentGroups, departmentOrder]);
    const scheduledCount = Object.values(assignments).filter(Boolean).length;
    const attendedCount = eventRoles.filter(
        (role) => !!assignments[role.id] && attendanceStates[role.id] === true,
    ).length;
    const allowedRolesCount = eventRoles.filter(
        (role) =>
            can_manage_events || authorizedDepartments.has(role.department.id),
    ).length;
    const showDepartmentChoices =
        can_select_copy_departments && !copyDepartment;
    const copyRoles = useMemo(
        () =>
            eventRoles.filter(
                (role) =>
                    (!copyDepartment ||
                        role.department.id === copyDepartment.id) &&
                    (!showDepartmentChoices ||
                        !excludedCopyDepartments.includes(
                            role.department.id,
                        )) &&
                    (can_manage_events ||
                        authorizedDepartments.has(role.department.id)),
            ),
        [
            eventRoles,
            copyDepartment,
            can_manage_events,
            authorizedDepartments,
            showDepartmentChoices,
            excludedCopyDepartments,
        ],
    );

    const openCopyDialog = (department: Department | null) => {
        setCopyDepartment(department);
        setExcludedCopyDepartments([]);
        setCopySearch('');
        setCopyOverwrite(false);
        setCopyDialogOpen(true);
    };

    const copySources = useMemo(() => {
        if (!selectedEvent) {
            return [];
        }

        const query = copySearch.trim().toLocaleLowerCase();

        return events
            .filter((event) => event.id !== selectedEvent.id)
            .filter((event) => event.volunteers.length > 0)
            .filter(
                (event) =>
                    query === '' ||
                    event.title.toLocaleLowerCase().includes(query) ||
                    event.category.toLocaleLowerCase().includes(query) ||
                    (event.date ?? '').includes(query),
            )
            .map((event) => ({
                event,
                matchedCount: Object.keys(
                    matchVolunteersToRoles(event, copyRoles).assignments,
                ).length,
            }))
            .filter((source) => source.matchedCount > 0)
            .sort((first, second) => {
                const sameCategoryDiff =
                    Number(second.event.category === selectedEvent.category) -
                    Number(first.event.category === selectedEvent.category);

                if (sameCategoryDiff !== 0) {
                    return sameCategoryDiff;
                }

                return (second.event.date ?? '').localeCompare(
                    first.event.date ?? '',
                );
            });
    }, [copySearch, copyRoles, events, selectedEvent]);

    const selectEvent = (eventId: string) => {
        const event = events.find((item) => item.id === Number(eventId));

        setSelectedEventId(event?.id ?? null);

        if (event) {
            const matched = matchVolunteersToRoles(
                event,
                categories.find((category) => category.name === event.category)
                    ?.roles ?? [],
            );

            setAssignments(matched.assignments);
            setAttendanceStates(matched.attendanceStates);
        } else {
            setAssignments({});
            setAttendanceStates({});
        }

        setDirtyAttendance(new Set());
        setAcceptedRoles(new Set());
        setDirtyAcceptances(new Set());
        setAcceptingAssignmentId(null);
        setEventSearch('');
        setMemberQueries({});
        setActiveRoleId(null);
        setDepartmentOrder(null);
        setColumnDragOverId(null);
        setCopyDialogOpen(false);
        setCopySearch('');
        setCopyOverwrite(false);
    };

    const setRoleMember = (roleId: number, memberId: string) => {
        if (assignments[roleId] !== memberId) {
            setAssignments((current) => ({ ...current, [roleId]: memberId }));
            setAttendanceStates((current) => ({
                ...current,
                [roleId]: false,
            }));
            setDirtyAttendance((current) => {
                const next = new Set(current);

                next.delete(roleId);

                return next;
            });
            setAcceptedRoles((current) => {
                const next = new Set(current);

                next.delete(roleId);

                return next;
            });
            setDirtyAcceptances((current) => {
                const next = new Set(current);

                next.delete(roleId);

                return next;
            });
        }

        setMemberQueries((current) => ({ ...current, [roleId]: '' }));
        setActiveRoleId(null);
    };

    const clearRoleMember = (roleId: number) => {
        setAssignments((current) => {
            const next = { ...current };
            delete next[roleId];

            return next;
        });
        setAttendanceStates((current) => {
            const next = { ...current };
            delete next[roleId];

            return next;
        });
        setDirtyAttendance((current) => {
            const next = new Set(current);

            next.delete(roleId);

            return next;
        });
        setAcceptedRoles((current) => {
            const next = new Set(current);

            next.delete(roleId);

            return next;
        });
        setDirtyAcceptances((current) => {
            const next = new Set(current);

            next.delete(roleId);

            return next;
        });
        setMemberQueries((current) => ({ ...current, [roleId]: '' }));
    };

    const setRoleAttended = (roleId: number, attended: boolean) => {
        setAttendanceStates((current) => ({
            ...current,
            [roleId]: attended,
        }));
        setDirtyAttendance((current) => {
            const next = new Set(current);

            next.add(roleId);

            return next;
        });
    };

    const acceptRoleAssignment = (
        roleId: number,
        volunteerId: number | null,
        memberLabel: string,
    ) => {
        if (volunteerId === null) {
            setAcceptedRoles((current) => new Set(current).add(roleId));
            setDirtyAcceptances((current) => new Set(current).add(roleId));
            toast.success(
                `Jadwal ${memberLabel} ditandai diterima. Tekan Simpan Penjadwalan untuk menerapkan.`,
            );

            return;
        }

        setAcceptingAssignmentId(volunteerId);

        router.post(
            `/dashboard/volunteer-assignments/${volunteerId}/accept`,
            {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    setDirtyAcceptances((current) => {
                        const next = new Set(current);

                        next.delete(roleId);

                        return next;
                    });
                    toast.success(
                        `Jadwal ${memberLabel} berhasil diterima atas nama anggota.`,
                    );
                },
                onError: () => {
                    toast.error('Gagal menerima jadwal pelayanan.');
                },
                onFinish: () => setAcceptingAssignmentId(null),
            },
        );
    };

    const copyScheduleFromEvent = (source: Event) => {
        const matched = matchVolunteersToRoles(source, copyRoles);
        const nextAssignments = { ...assignments };
        const scheduledMembers = new Set(
            Object.values(nextAssignments).filter(Boolean),
        );
        const changedRoleIds = new Set<number>();
        let copied = 0;
        let skipped = 0;

        copyRoles.forEach((role) => {
            const memberId = matched.assignments[role.id];

            if (
                !memberId ||
                savedSchedule?.history[role.id]?.some(
                    (volunteer) => String(volunteer.member_id) === memberId,
                )
            ) {
                return;
            }

            if (
                !copyOverwrite &&
                (nextAssignments[role.id] || scheduledMembers.has(memberId))
            ) {
                skipped++;

                return;
            }

            if (nextAssignments[role.id] === memberId) {
                return;
            }

            nextAssignments[role.id] = memberId;
            scheduledMembers.add(memberId);
            changedRoleIds.add(role.id);
            copied++;
        });

        if (copied === 0) {
            toast.info(
                skipped > 0
                    ? 'Semua posisi yang cocok sudah terisi. Centang "Timpa posisi yang sudah terisi" untuk menggantinya.'
                    : 'Tidak ada posisi yang bisa disalin dari event ini.',
            );

            return;
        }

        setAssignments(nextAssignments);
        setAttendanceStates((current) => {
            const next = { ...current };

            changedRoleIds.forEach((roleId) => {
                next[roleId] = false;
            });

            return next;
        });
        setDirtyAttendance((current) => {
            const next = new Set(current);

            changedRoleIds.forEach((roleId) => next.delete(roleId));

            return next;
        });
        setAcceptedRoles((current) => {
            const next = new Set(current);

            changedRoleIds.forEach((roleId) => next.delete(roleId));

            return next;
        });
        setDirtyAcceptances((current) => {
            const next = new Set(current);

            changedRoleIds.forEach((roleId) => next.delete(roleId));

            return next;
        });
        setCopyDialogOpen(false);
        setCopySearch('');
        toast.success(
            `${copied} posisi disalin dari "${source.title}". Tekan Simpan Penjadwalan untuk menerapkan.`,
        );
    };

    const handleColumnDragStart = (
        columnDragEvent: React.DragEvent<HTMLDivElement>,
        departmentId: number,
    ) => {
        if (dragSourceRef.current) {
            return;
        }

        columnDragRef.current = departmentId;
        columnDragEvent.dataTransfer.effectAllowed = 'move';
        columnDragEvent.dataTransfer.setData('text/plain', 'department');
    };

    const handleColumnDragEnd = () => {
        columnDragRef.current = null;
        setColumnDragOverId(null);
    };

    const handleColumnDragOver = (
        columnDragEvent: React.DragEvent<HTMLDivElement>,
        departmentId: number,
    ) => {
        if (!columnDragRef.current || columnDragRef.current === departmentId) {
            return;
        }

        columnDragEvent.preventDefault();
        columnDragEvent.dataTransfer.dropEffect = 'move';

        if (columnDragOverId !== departmentId) {
            setColumnDragOverId(departmentId);
        }
    };

    const handleColumnDragLeave = (departmentId: number) => {
        if (columnDragOverId === departmentId) {
            setColumnDragOverId(null);
        }
    };

    const handleColumnDrop = (
        columnDragEvent: React.DragEvent<HTMLDivElement>,
        departmentId: number,
    ) => {
        columnDragEvent.preventDefault();

        const sourceId = columnDragRef.current;

        columnDragRef.current = null;
        setColumnDragOverId(null);

        if (!sourceId || sourceId === departmentId) {
            return;
        }

        const base =
            departmentOrder ??
            departmentGroups.map((group) => group.department.id);
        const from = base.indexOf(sourceId);
        const to = base.indexOf(departmentId);

        if (from === -1 || to === -1) {
            return;
        }

        const next = [...base];

        next.splice(from, 1);
        next.splice(to, 0, sourceId);
        setDepartmentOrder(next);

        if (can_manage_events) {
            router.post(
                '/event-scheduling/department-order',
                { order: next },
                {
                    preserveState: true,
                    preserveScroll: true,
                    onError: () => {
                        toast.error('Urutan papan gagal disimpan.');
                    },
                },
            );
        }
    };

    const saveSchedule = (event: React.FormEvent) => {
        event.preventDefault();

        if (!selectedEvent) {
            toast.error('Pilih event sebelum menyimpan penjadwalan.');

            return;
        }

        const allowedRoleIds = new Set(
            eventRoles
                .filter(
                    (role) =>
                        can_manage_events ||
                        authorizedDepartments.has(role.department.id),
                )
                .map((role) => role.id),
        );
        const schedule = eventRoles
            .filter(
                (role) => allowedRoleIds.has(role.id) && assignments[role.id],
            )
            .map((role) => ({
                member_id: assignments[role.id],
                replaces_id:
                    savedSchedule?.history[role.id]?.slice(-1)[0]?.id ?? null,
                role_category: role.department.name,
                role_name: role.role_name,
                ...(dirtyAttendance.has(role.id)
                    ? {
                          attendance_confirmed:
                              attendanceStates[role.id] === true,
                      }
                    : {}),
                ...(dirtyAcceptances.has(role.id)
                    ? { response_status: 'accepted' }
                    : {}),
            }));

        router.post(
            `/events/${selectedEvent.id}/volunteers`,
            { volunteers: JSON.stringify(schedule) },
            {
                preserveScroll: true,
                onStart: () => setProcessing(true),
                onSuccess: () => {
                    setAcceptedRoles(new Set());
                    setDirtyAcceptances(new Set());
                    setDirtyAttendance(new Set());
                    toast.success('Penjadwalan event berhasil disimpan.');
                },
                onError: (errors) => {
                    const message = Object.values(errors)[0];
                    toast.error(
                        typeof message === 'string'
                            ? message
                            : 'Penjadwalan gagal disimpan. Periksa kembali akses dan data anggota.',
                    );
                },
                onFinish: () => setProcessing(false),
            },
        );
    };

    return (
        <div className="w-full min-w-0 space-y-7 px-3 py-5 sm:px-5 lg:px-8 lg:py-8">
            <Head title="Penjadwalan Event" />
            <header className="relative isolate overflow-hidden rounded-[2rem] border border-primary/10 bg-gradient-to-br from-primary/[0.12] via-card to-card p-5 shadow-sm sm:p-7 lg:p-9">
                <div className="absolute -top-24 -right-10 -z-10 size-80 rounded-full bg-primary/10 blur-3xl" />
                <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
                    <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-xl shadow-primary/20">
                        <ClipboardList className="size-7" />
                    </div>
                    <div>
                        <p className="text-xs font-bold tracking-[0.18em] text-primary uppercase">
                            Pengaturan Pelayanan
                        </p>
                        <h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">
                            Penjadwalan Event
                        </h1>
                        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                            Pilih event untuk melihat kebutuhan pelayanan setiap
                            departemen, lalu tetapkan anggota pada posisi sesuai
                            perannya.
                        </p>
                    </div>
                </div>
            </header>

            <Card className="w-full overflow-visible rounded-3xl border-border/70 shadow-sm">
                <CardHeader className="border-b border-border/60 bg-muted/20 px-5 py-5 sm:px-7">
                    <div className="flex items-start gap-3">
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            <CalendarDays className="size-5" />
                        </div>
                        <div className="space-y-1">
                            <CardTitle className="text-lg font-bold">
                                Pilih Event
                            </CardTitle>
                            <CardDescription>
                                Jadwal departemen akan muncul setelah event
                                dipilih.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(20rem,1.2fr)] lg:items-end">
                    <div className="space-y-2">
                        <Label htmlFor="event-search">
                            Cari event berdasarkan nama atau kategori
                        </Label>
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                id="event-search"
                                type="search"
                                autoComplete="off"
                                placeholder="Contoh: Ibadah Minggu..."
                                value={eventSearch}
                                onChange={(inputEvent) =>
                                    setEventSearch(inputEvent.target.value)
                                }
                                className="h-11 bg-background pl-9"
                            />
                        </div>
                    </div>
                    <div className="min-w-0 space-y-2">
                        <Label htmlFor="event-select">Event</Label>
                        <Select
                            value={selectedEventId?.toString() ?? ''}
                            onOpenChange={(open) => {
                                if (open) {
                                    setNow(Date.now());
                                }
                            }}
                            onValueChange={selectEvent}
                        >
                            <SelectTrigger
                                id="event-select"
                                className="h-11 w-full min-w-0 text-left [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]>span]:truncate"
                            >
                                <SelectValue placeholder="Pilih event untuk mulai menjadwalkan" />
                            </SelectTrigger>
                            <SelectContent
                                align="start"
                                avoidCollisions
                                collisionPadding={12}
                                className="w-(--radix-select-trigger-width) max-w-[calc(100vw-1.5rem)] [&_[role=option]]:[overflow-wrap:anywhere] [&_[role=option]]:whitespace-normal"
                            >
                                {upcomingEvents.length > 0 && (
                                    <SelectGroup>
                                        <SelectLabel className="text-[11px] font-bold tracking-[0.08em] uppercase">
                                            Akan Datang ({upcomingEvents.length}
                                            )
                                        </SelectLabel>
                                        {upcomingEvents.map((event) => (
                                            <SelectItem
                                                key={event.id}
                                                value={event.id.toString()}
                                            >
                                                <span>
                                                    <span className="mr-1.5 inline-block size-1.5 shrink-0 rounded-full bg-emerald-500" />
                                                    {event.title} —{' '}
                                                    {event.category} —{' '}
                                                    {formatEventDate(
                                                        event.date,
                                                    )}
                                                </span>
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                )}
                                {pastEvents.length > 0 && (
                                    <SelectGroup>
                                        <SelectLabel className="text-[11px] font-bold tracking-[0.08em] uppercase">
                                            Sudah Lewat ({pastEvents.length})
                                        </SelectLabel>
                                        {pastEvents.map((event) => (
                                            <SelectItem
                                                key={event.id}
                                                value={event.id.toString()}
                                                className="text-muted-foreground"
                                            >
                                                <span>
                                                    <span className="mr-1.5 inline-block size-1.5 shrink-0 rounded-full bg-muted-foreground/40" />
                                                    {event.title} —{' '}
                                                    {event.category} —{' '}
                                                    {formatEventDate(
                                                        event.date,
                                                    )}
                                                </span>
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                )}
                                {visibleEvents.length === 0 && (
                                    <SelectItem value="no-events" disabled>
                                        Tidak ada event yang cocok.
                                    </SelectItem>
                                )}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            {!selectedEvent && (
                <Card className="w-full rounded-3xl border-dashed bg-muted/10 shadow-none">
                    <CardContent className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
                        <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                            <CalendarDays className="size-7" />
                        </div>
                        <h2 className="mt-5 text-lg font-bold">
                            Pilih event untuk melihat jadwal
                        </h2>
                        <p className="mt-2 max-w-md text-sm text-muted-foreground">
                            Setelah event dipilih, papan departemen dan posisi
                            pelayanan yang sesuai dengan kategori event akan
                            ditampilkan di sini.
                        </p>
                    </CardContent>
                </Card>
            )}

            {selectedEvent && (
                <form onSubmit={saveSchedule} className="space-y-6">
                    <Card className="w-full overflow-hidden rounded-3xl border-primary/15 shadow-sm">
                        <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Badge variant="secondary">
                                        {selectedEvent.category}
                                    </Badge>
                                    <Badge variant="outline">
                                        {scheduledCount} dari{' '}
                                        {eventRoles.length} posisi terisi
                                    </Badge>
                                </div>
                                <h2 className="mt-3 text-2xl font-black tracking-tight [overflow-wrap:anywhere]">
                                    {selectedEvent.title}
                                </h2>
                                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                                    <span className="inline-flex items-center gap-2">
                                        <CalendarDays className="size-4 text-primary" />
                                        {formatEventDate(selectedEvent.date)}
                                    </span>
                                    {selectedEvent.time && (
                                        <span className="inline-flex items-center gap-2">
                                            <Clock3 className="size-4 text-primary" />
                                            {selectedEvent.time.slice(0, 5)}
                                        </span>
                                    )}
                                    {selectedEvent.location && (
                                        <span className="inline-flex items-center gap-2">
                                            <MapPin className="size-4 text-primary" />
                                            {selectedEvent.location}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="flex shrink-0 flex-wrap items-center gap-3">
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="h-11 gap-2"
                                    disabled={allowedRolesCount === 0}
                                    onClick={() => openCopyDialog(null)}
                                >
                                    <Copy className="size-4" />
                                    Salin dari Event Lain
                                </Button>
                                <div className="flex items-center gap-3 rounded-2xl border bg-muted/20 px-4 py-3">
                                    <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                        <Users className="size-5" />
                                    </div>
                                    <div>
                                        <p className="text-xl font-black">
                                            {eventRoles.length}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            posisi pelayanan
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {!selectedCategory && (
                        <Card className="w-full rounded-3xl border-amber-500/30 bg-amber-500/[0.04] shadow-none">
                            <CardContent className="p-6 text-sm text-muted-foreground">
                                Belum ada kategori yang cocok untuk event ini,
                                sehingga daftar posisi pelayanan belum tersedia.
                            </CardContent>
                        </Card>
                    )}

                    {selectedCategory && departmentGroups.length === 0 && (
                        <Card className="w-full rounded-3xl border-dashed bg-muted/10 shadow-none">
                            <CardContent className="p-8 text-center">
                                <ShieldCheck className="mx-auto size-8 text-muted-foreground/60" />
                                <h3 className="mt-3 font-bold">
                                    Belum ada posisi pelayanan
                                </h3>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    Tidak ada posisi yang dapat Anda jadwalkan
                                    untuk kategori {selectedCategory.name}.
                                </p>
                            </CardContent>
                        </Card>
                    )}

                    {departmentGroups.length > 0 && (
                        <div className="flex items-start gap-4 overflow-x-auto pb-4">
                            {orderedDepartmentGroups.map((group) => {
                                const groupAssigned = group.roles.filter(
                                    (role) => assignments[role.id],
                                ).length;
                                const canScheduleDepartment =
                                    can_manage_events ||
                                    authorizedDepartments.has(
                                        group.department.id,
                                    );
                                const isGroupComplete =
                                    groupAssigned === group.roles.length;

                                return (
                                    <div
                                        key={group.department.id}
                                        draggable
                                        title="Tarik untuk memindahkan urutan papan"
                                        onDragStart={(dragEvent) =>
                                            handleColumnDragStart(
                                                dragEvent,
                                                group.department.id,
                                            )
                                        }
                                        onDragEnd={handleColumnDragEnd}
                                        onDragOver={(dragEvent) =>
                                            handleColumnDragOver(
                                                dragEvent,
                                                group.department.id,
                                            )
                                        }
                                        onDragLeave={() =>
                                            handleColumnDragLeave(
                                                group.department.id,
                                            )
                                        }
                                        onDrop={(dragEvent) =>
                                            handleColumnDrop(
                                                dragEvent,
                                                group.department.id,
                                            )
                                        }
                                        className={cn(
                                            'flex w-80 shrink-0 flex-col rounded-2xl border bg-muted/20 p-3',
                                            columnDragOverId ===
                                                group.department.id &&
                                                'border-primary ring-2 ring-primary/40',
                                        )}
                                    >
                                        <div className="flex items-center justify-between gap-2 px-1 pb-3">
                                            <span className="flex min-w-0 cursor-grab items-center gap-2 text-sm font-bold active:cursor-grabbing">
                                                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                                    <Users className="size-4" />
                                                </span>
                                                <span className="truncate">
                                                    {group.department.name}
                                                </span>
                                            </span>
                                            <div className="flex shrink-0 items-center gap-1.5">
                                                {!canScheduleDepartment && (
                                                    <Badge variant="outline">
                                                        Hanya lihat
                                                    </Badge>
                                                )}
                                                <Badge
                                                    variant={
                                                        isGroupComplete
                                                            ? 'default'
                                                            : 'secondary'
                                                    }
                                                >
                                                    {groupAssigned}/
                                                    {group.roles.length} terisi
                                                </Badge>
                                            </div>
                                        </div>
                                        {canScheduleDepartment && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                className="mb-3"
                                                aria-label={`Salin jadwal ${group.department.name} dari event lain`}
                                                onClick={() =>
                                                    openCopyDialog(
                                                        group.department,
                                                    )
                                                }
                                            >
                                                <Copy className="size-4" />
                                                Salin dari Event Lain
                                            </Button>
                                        )}
                                        <div className="flex-1 space-y-3">
                                            {group.roles.map((role) => {
                                                const declines =
                                                    savedSchedule?.history[
                                                        role.id
                                                    ] ?? [];
                                                const selectedMember =
                                                    external_members.find(
                                                        (member) =>
                                                            member.idjemaat ===
                                                            assignments[
                                                                role.id
                                                            ],
                                                    );
                                                const isEditing =
                                                    activeRoleId === role.id &&
                                                    canScheduleDepartment;
                                                const searchQuery = (
                                                    memberQueries[role.id] ?? ''
                                                )
                                                    .trim()
                                                    .toLocaleLowerCase();
                                                const memberOptions = isEditing
                                                    ? external_members
                                                          .filter((member) => {
                                                              if (
                                                                  declines.some(
                                                                      (
                                                                          person,
                                                                      ) =>
                                                                          String(
                                                                              person.member_id,
                                                                          ) ===
                                                                          member.idjemaat,
                                                                  )
                                                              ) {
                                                                  return false;
                                                              }

                                                              const name =
                                                                  member.namalengkap.toLocaleLowerCase();
                                                              const email =
                                                                  member.email?.toLocaleLowerCase() ??
                                                                  '';

                                                              return (
                                                                  !searchQuery ||
                                                                  name.includes(
                                                                      searchQuery,
                                                                  ) ||
                                                                  email.includes(
                                                                      searchQuery,
                                                                  ) ||
                                                                  member.idjemaat.includes(
                                                                      searchQuery,
                                                                  )
                                                              );
                                                          })
                                                          .slice(0, 8)
                                                    : [];
                                                const assignedLabel =
                                                    selectedMember?.namalengkap ??
                                                    (assignments[role.id]
                                                        ? `Anggota #${assignments[role.id]}`
                                                        : null);
                                                const assignedSub =
                                                    selectedMember
                                                        ? selectedMember.email ||
                                                          `ID ${selectedMember.idjemaat}`
                                                        : null;
                                                const initial =
                                                    assignedLabel
                                                        ?.trim()
                                                        .charAt(0)
                                                        .toLocaleUpperCase() ??
                                                    '?';
                                                const volunteerAssignment =
                                                    selectedEvent?.volunteers.find(
                                                        (volunteer) =>
                                                            volunteer.role_category ===
                                                                group.department
                                                                    .name &&
                                                            volunteer.role_name ===
                                                                role.role_name &&
                                                            String(
                                                                volunteer.member_id,
                                                            ) ===
                                                                String(
                                                                    assignments[
                                                                        role.id
                                                                    ],
                                                                ),
                                                    );
                                                const isAccepted =
                                                    volunteerAssignment?.response_status ===
                                                        'accepted' ||
                                                    acceptedRoles.has(role.id);
                                                const responseStatus =
                                                    isAccepted
                                                        ? 'accepted'
                                                        : (volunteerAssignment?.response_status ??
                                                          'pending');
                                                const isAttended =
                                                    attendanceStates[
                                                        role.id
                                                    ] === true;
                                                const statusMeta =
                                                    RESPONSE_STATUS_META[
                                                        responseStatus
                                                    ] ??
                                                    RESPONSE_STATUS_META.pending;
                                                const declineReason =
                                                    responseStatus ===
                                                    'declined'
                                                        ? (volunteerAssignment?.response_reason ??
                                                          null)
                                                        : null;
                                                const handleMemberDragStart = (
                                                    dragEvent: React.DragEvent<HTMLDivElement>,
                                                ) => {
                                                    dragSourceRef.current = {
                                                        roleId: role.id,
                                                        departmentId:
                                                            group.department.id,
                                                    };
                                                    dragEvent.dataTransfer.effectAllowed =
                                                        'move';
                                                    dragEvent.dataTransfer.setData(
                                                        'text/plain',
                                                        assignedLabel ?? '',
                                                    );
                                                };
                                                const handleMemberDragEnd =
                                                    () => {
                                                        dragSourceRef.current =
                                                            null;
                                                        setDragOverRoleId(null);
                                                    };
                                                const handleCardDragOver = (
                                                    dragEvent: React.DragEvent<HTMLDivElement>,
                                                ) => {
                                                    const source =
                                                        dragSourceRef.current;

                                                    if (
                                                        !source ||
                                                        !canScheduleDepartment ||
                                                        source.departmentId !==
                                                            group.department.id
                                                    ) {
                                                        return;
                                                    }

                                                    dragEvent.preventDefault();
                                                    dragEvent.dataTransfer.dropEffect =
                                                        'move';

                                                    if (
                                                        dragOverRoleId !==
                                                        role.id
                                                    ) {
                                                        setDragOverRoleId(
                                                            role.id,
                                                        );
                                                    }
                                                };
                                                const handleCardDragLeave =
                                                    () => {
                                                        if (
                                                            dragOverRoleId ===
                                                            role.id
                                                        ) {
                                                            setDragOverRoleId(
                                                                null,
                                                            );
                                                        }
                                                    };
                                                const handleCardDrop = (
                                                    dragEvent: React.DragEvent<HTMLDivElement>,
                                                ) => {
                                                    dragEvent.preventDefault();

                                                    const source =
                                                        dragSourceRef.current;

                                                    dragSourceRef.current =
                                                        null;
                                                    setDragOverRoleId(null);

                                                    if (
                                                        !source ||
                                                        source.roleId ===
                                                            role.id ||
                                                        !canScheduleDepartment ||
                                                        source.departmentId !==
                                                            group.department.id
                                                    ) {
                                                        return;
                                                    }

                                                    const draggedMember =
                                                        assignments[
                                                            source.roleId
                                                        ];

                                                    if (!draggedMember) {
                                                        return;
                                                    }

                                                    setAssignments(
                                                        (current) => {
                                                            const next = {
                                                                ...current,
                                                            };
                                                            const targetMember =
                                                                next[role.id];

                                                            if (targetMember) {
                                                                next[
                                                                    source.roleId
                                                                ] =
                                                                    targetMember;
                                                            } else {
                                                                delete next[
                                                                    source
                                                                        .roleId
                                                                ];
                                                            }

                                                            next[role.id] =
                                                                draggedMember;

                                                            return next;
                                                        },
                                                    );
                                                    setAttendanceStates(
                                                        (current) => {
                                                            const next = {
                                                                ...current,
                                                            };
                                                            const sourceState =
                                                                current[
                                                                    source
                                                                        .roleId
                                                                ] === true;
                                                            const targetState =
                                                                current[
                                                                    role.id
                                                                ] === true;

                                                            next[role.id] =
                                                                sourceState;
                                                            next[
                                                                source.roleId
                                                            ] = targetState;

                                                            return next;
                                                        },
                                                    );
                                                    setDirtyAttendance(
                                                        (current) => {
                                                            const next =
                                                                new Set(
                                                                    current,
                                                                );

                                                            next.add(role.id);
                                                            next.add(
                                                                source.roleId,
                                                            );

                                                            return next;
                                                        },
                                                    );
                                                    setAcceptedRoles(
                                                        (current) => {
                                                            const next =
                                                                new Set(
                                                                    current,
                                                                );

                                                            next.delete(
                                                                role.id,
                                                            );
                                                            next.delete(
                                                                source.roleId,
                                                            );

                                                            return next;
                                                        },
                                                    );
                                                    setDirtyAcceptances(
                                                        (current) => {
                                                            const next =
                                                                new Set(
                                                                    current,
                                                                );

                                                            next.delete(
                                                                role.id,
                                                            );
                                                            next.delete(
                                                                source.roleId,
                                                            );

                                                            return next;
                                                        },
                                                    );
                                                };

                                                return (
                                                    <div
                                                        key={role.id}
                                                        onClick={() => {
                                                            if (
                                                                !canScheduleDepartment
                                                            ) {
                                                                return;
                                                            }

                                                            setActiveRoleId(
                                                                role.id,
                                                            );
                                                            setMemberQueries(
                                                                (current) => ({
                                                                    ...current,
                                                                    [role.id]:
                                                                        '',
                                                                }),
                                                            );
                                                        }}
                                                        className={cn(
                                                            'rounded-2xl border bg-background p-3 shadow-sm transition',
                                                            canScheduleDepartment &&
                                                                'cursor-pointer hover:border-primary/60 hover:shadow-md',
                                                            isEditing &&
                                                                'border-primary ring-2 ring-primary/20',
                                                            dragOverRoleId ===
                                                                role.id &&
                                                                'border-primary ring-2 ring-primary/40',
                                                        )}
                                                        onDragOver={
                                                            handleCardDragOver
                                                        }
                                                        onDragLeave={
                                                            handleCardDragLeave
                                                        }
                                                        onDrop={handleCardDrop}
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <p className="text-[10px] font-bold tracking-widest text-muted-foreground uppercase">
                                                                {role.role_name}
                                                            </p>
                                                            {assignedLabel && (
                                                                <span
                                                                    title={
                                                                        declineReason
                                                                            ? `Alasan: ${declineReason}`
                                                                            : undefined
                                                                    }
                                                                    className={cn(
                                                                        'shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold',
                                                                        statusMeta.badgeClass,
                                                                    )}
                                                                >
                                                                    {
                                                                        statusMeta.label
                                                                    }
                                                                </span>
                                                            )}
                                                        </div>
                                                        {declines.map(
                                                            (person) => {
                                                                const member =
                                                                    external_members.find(
                                                                        (
                                                                            item,
                                                                        ) =>
                                                                            item.idjemaat ===
                                                                            String(
                                                                                person.member_id,
                                                                            ),
                                                                    );
                                                                const name =
                                                                    member?.namalengkap ??
                                                                    `Anggota #${person.member_id}`;

                                                                return (
                                                                    <div
                                                                        key={
                                                                            person.id
                                                                        }
                                                                        className="mt-2 flex items-center gap-2 border-b pb-2"
                                                                    >
                                                                        <Avatar className="size-9 ring-2 ring-red-600 dark:ring-red-400">
                                                                            {member?.foto_url && (
                                                                                <AvatarImage
                                                                                    className="opacity-70 grayscale"
                                                                                    src={
                                                                                        member.foto_url
                                                                                    }
                                                                                    alt={
                                                                                        name
                                                                                    }
                                                                                />
                                                                            )}
                                                                            <AvatarFallback>
                                                                                {name.charAt(
                                                                                    0,
                                                                                )}
                                                                            </AvatarFallback>
                                                                        </Avatar>
                                                                        <div className="min-w-0 flex-1">
                                                                            <p className="text-sm font-semibold text-muted-foreground">
                                                                                {
                                                                                    name
                                                                                }
                                                                            </p>
                                                                            <ScheduledBy
                                                                                name={
                                                                                    person.scheduled_by_name
                                                                                }
                                                                            />
                                                                            {person.response_reason && (
                                                                                <p className="text-xs break-words text-muted-foreground">
                                                                                    {
                                                                                        person.response_reason
                                                                                    }
                                                                                </p>
                                                                            )}
                                                                        </div>
                                                                        <Badge variant="destructive">
                                                                            Ditolak
                                                                        </Badge>
                                                                    </div>
                                                                );
                                                            },
                                                        )}
                                                        {declines.length >
                                                            0 && (
                                                            <p className="mt-3 text-xs font-medium">
                                                                Pengganti
                                                            </p>
                                                        )}
                                                        {assignedLabel ? (
                                                            <div
                                                                className={cn(
                                                                    'mt-2 flex items-center gap-2.5',
                                                                    canScheduleDepartment &&
                                                                        'cursor-grab active:cursor-grabbing',
                                                                )}
                                                                draggable={
                                                                    canScheduleDepartment
                                                                }
                                                                onDragStart={
                                                                    handleMemberDragStart
                                                                }
                                                                onDragEnd={
                                                                    handleMemberDragEnd
                                                                }
                                                                title={
                                                                    canScheduleDepartment
                                                                        ? 'Tarik untuk memindahkan ke posisi lain'
                                                                        : undefined
                                                                }
                                                            >
                                                                <Avatar className="size-9 border">
                                                                    {selectedMember?.foto_url && (
                                                                        <AvatarImage
                                                                            src={
                                                                                selectedMember.foto_url
                                                                            }
                                                                            alt={
                                                                                assignedLabel
                                                                            }
                                                                        />
                                                                    )}
                                                                    <AvatarFallback className="bg-primary/10 text-sm font-bold text-primary">
                                                                        {
                                                                            initial
                                                                        }
                                                                    </AvatarFallback>
                                                                </Avatar>
                                                                <div className="min-w-0 flex-1">
                                                                    <p className="truncate text-sm font-semibold">
                                                                        {
                                                                            assignedLabel
                                                                        }
                                                                    </p>
                                                                    {volunteerAssignment?.scheduled_by_name ? (
                                                                        <ScheduledBy
                                                                            name={
                                                                                volunteerAssignment.scheduled_by_name
                                                                            }
                                                                        />
                                                                    ) : (
                                                                        !canScheduleDepartment && (
                                                                            <p className="text-xs text-muted-foreground">
                                                                                Nama
                                                                                penjadwal
                                                                                belum
                                                                                tercatat.
                                                                            </p>
                                                                        )
                                                                    )}
                                                                    {assignedSub && (
                                                                        <p className="truncate text-[11px] text-muted-foreground">
                                                                            {
                                                                                assignedSub
                                                                            }
                                                                        </p>
                                                                    )}
                                                                </div>
                                                                {canScheduleDepartment && (
                                                                    <Button
                                                                        type="button"
                                                                        variant="ghost"
                                                                        size="icon"
                                                                        aria-label={`Hapus penugasan ${assignedLabel} dari ${role.role_name}`}
                                                                        className="size-8 shrink-0 text-muted-foreground"
                                                                        onClick={(
                                                                            clickEvent,
                                                                        ) => {
                                                                            clickEvent.stopPropagation();
                                                                            clearRoleMember(
                                                                                role.id,
                                                                            );
                                                                        }}
                                                                    >
                                                                        <X className="size-4" />
                                                                    </Button>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <p className="mt-2 rounded-xl border border-dashed px-3 py-2.5 text-xs text-muted-foreground">
                                                                {canScheduleDepartment
                                                                    ? declines.length
                                                                        ? 'Pilih anggota pengganti'
                                                                        : 'Ketuk untuk menugaskan anggota'
                                                                    : 'Belum ada anggota'}
                                                            </p>
                                                        )}
                                                        {assignedLabel &&
                                                            canScheduleDepartment && (
                                                                <div
                                                                    className="mt-2 flex items-center justify-between gap-2 rounded-xl border bg-muted/20 px-2.5 py-2"
                                                                    onClick={(
                                                                        clickEvent,
                                                                    ) =>
                                                                        clickEvent.stopPropagation()
                                                                    }
                                                                >
                                                                    <span className="flex min-w-0 items-center gap-2">
                                                                        <Checkbox
                                                                            id={`attendance-role-${role.id}`}
                                                                            checked={
                                                                                isAttended
                                                                            }
                                                                            onCheckedChange={(
                                                                                checked,
                                                                            ) =>
                                                                                setRoleAttended(
                                                                                    role.id,
                                                                                    checked ===
                                                                                        true,
                                                                                )
                                                                            }
                                                                            aria-label={`Konfirmasi kehadiran ${assignedLabel} pada posisi ${role.role_name}`}
                                                                        />
                                                                        <span
                                                                            title="Konfirmasi bahwa anggota benar-benar hadir"
                                                                            className="truncate text-[11px] leading-snug font-medium text-muted-foreground"
                                                                        >
                                                                            Hadir
                                                                        </span>
                                                                    </span>
                                                                    {!isAccepted && (
                                                                        <Button
                                                                            type="button"
                                                                            size="sm"
                                                                            variant="outline"
                                                                            title={`Terima jadwal ${assignedLabel} atas nama anggota`}
                                                                            disabled={
                                                                                acceptingAssignmentId !==
                                                                                null
                                                                            }
                                                                            className="h-7 shrink-0 gap-1 rounded-full border-primary/30 px-2.5 text-[10px] font-bold text-primary"
                                                                            onClick={(
                                                                                clickEvent,
                                                                            ) => {
                                                                                clickEvent.stopPropagation();
                                                                                acceptRoleAssignment(
                                                                                    role.id,
                                                                                    volunteerAssignment?.id ??
                                                                                        null,
                                                                                    assignedLabel,
                                                                                );
                                                                            }}
                                                                        >
                                                                            <Check className="size-3" />
                                                                            {acceptingAssignmentId ===
                                                                            volunteerAssignment?.id
                                                                                ? 'Menerima...'
                                                                                : 'Terima'}
                                                                        </Button>
                                                                    )}
                                                                </div>
                                                            )}
                                                        {isEditing && (
                                                            <div className="relative mt-2">
                                                                <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                                                                <Input
                                                                    type="search"
                                                                    autoComplete="off"
                                                                    autoFocus
                                                                    aria-label={`Cari anggota untuk posisi ${role.role_name} di ${group.department.name}`}
                                                                    placeholder="Cari nama, email, atau ID anggota..."
                                                                    value={
                                                                        memberQueries[
                                                                            role
                                                                                .id
                                                                        ] ?? ''
                                                                    }
                                                                    onChange={(
                                                                        inputEvent,
                                                                    ) =>
                                                                        setMemberQueries(
                                                                            (
                                                                                current,
                                                                            ) => ({
                                                                                ...current,
                                                                                [role.id]:
                                                                                    inputEvent
                                                                                        .target
                                                                                        .value,
                                                                            }),
                                                                        )
                                                                    }
                                                                    onKeyDown={(
                                                                        keyEvent,
                                                                    ) => {
                                                                        if (
                                                                            keyEvent.key ===
                                                                                'Enter' &&
                                                                            memberOptions[0]
                                                                        ) {
                                                                            keyEvent.preventDefault();
                                                                            setRoleMember(
                                                                                role.id,
                                                                                memberOptions[0]
                                                                                    .idjemaat,
                                                                            );
                                                                        }

                                                                        if (
                                                                            keyEvent.key ===
                                                                            'Escape'
                                                                        ) {
                                                                            setActiveRoleId(
                                                                                null,
                                                                            );
                                                                        }
                                                                    }}
                                                                    onBlur={() =>
                                                                        setActiveRoleId(
                                                                            (
                                                                                current,
                                                                            ) =>
                                                                                current ===
                                                                                role.id
                                                                                    ? null
                                                                                    : current,
                                                                        )
                                                                    }
                                                                    className="h-10 bg-background pr-4 pl-9"
                                                                />
                                                                <div className="absolute top-full right-0 left-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg">
                                                                    {memberOptions.map(
                                                                        (
                                                                            member,
                                                                        ) => (
                                                                            <button
                                                                                key={
                                                                                    member.idjemaat
                                                                                }
                                                                                type="button"
                                                                                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left hover:bg-accent"
                                                                                onMouseDown={(
                                                                                    mouseEvent,
                                                                                ) =>
                                                                                    mouseEvent.preventDefault()
                                                                                }
                                                                                onClick={() =>
                                                                                    setRoleMember(
                                                                                        role.id,
                                                                                        member.idjemaat,
                                                                                    )
                                                                                }
                                                                            >
                                                                                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                                                                                    <Avatar className="size-8 border">
                                                                                        {member.foto_url && (
                                                                                            <AvatarImage
                                                                                                src={
                                                                                                    member.foto_url
                                                                                                }
                                                                                                alt={
                                                                                                    member.namalengkap
                                                                                                }
                                                                                            />
                                                                                        )}
                                                                                        <AvatarFallback className="bg-primary/10 text-xs font-bold text-primary">
                                                                                            {member.namalengkap
                                                                                                .trim()
                                                                                                .charAt(
                                                                                                    0,
                                                                                                )
                                                                                                .toLocaleUpperCase()}
                                                                                        </AvatarFallback>
                                                                                    </Avatar>
                                                                                    <span className="min-w-0 flex-1">
                                                                                        <span className="block truncate text-sm font-medium">
                                                                                            {
                                                                                                member.namalengkap
                                                                                            }
                                                                                        </span>
                                                                                        <span className="block truncate text-xs text-muted-foreground">
                                                                                            {member.email ||
                                                                                                `ID ${member.idjemaat}`}
                                                                                        </span>
                                                                                    </span>
                                                                                </span>
                                                                                {assignments[
                                                                                    role
                                                                                        .id
                                                                                ] ===
                                                                                    member.idjemaat && (
                                                                                    <Check className="size-4 shrink-0 text-primary" />
                                                                                )}
                                                                            </button>
                                                                        ),
                                                                    )}
                                                                    {memberOptions.length ===
                                                                        0 && (
                                                                        <p className="px-3 py-4 text-center text-sm text-muted-foreground">
                                                                            Tidak
                                                                            ada
                                                                            anggota
                                                                            yang
                                                                            cocok.
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {selectedCategory && eventRoles.length > 0 && (
                        <div className="sticky bottom-3 z-20 flex flex-col gap-3 rounded-2xl border bg-background/95 p-4 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-6">
                            <p className="text-sm text-muted-foreground">
                                {scheduledCount} posisi terisi dari{' '}
                                {eventRoles.length}, {attendedCount} kehadiran
                                dikonfirmasi.
                            </p>
                            <Button
                                type="submit"
                                disabled={processing || allowedRolesCount === 0}
                                className="h-11 gap-2 px-6"
                            >
                                <Check className="size-4" />
                                {processing
                                    ? 'Menyimpan jadwal...'
                                    : 'Simpan Penjadwalan'}
                            </Button>
                        </div>
                    )}

                    <Dialog
                        open={copyDialogOpen}
                        onOpenChange={(open) => {
                            setCopyDialogOpen(open);

                            if (!open) {
                                setCopySearch('');
                            }
                        }}
                    >
                        <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-[28px] p-0 [overflow-wrap:anywhere]">
                            <DialogHeader className="border-b border-border/40 bg-gradient-to-br from-primary/10 via-background to-background p-6">
                                <DialogTitle className="text-xl font-black tracking-tight">
                                    {copyDepartment
                                        ? `Salin Jadwal ${copyDepartment.name}`
                                        : 'Salin Jadwal dari Event Lain'}
                                </DialogTitle>
                                <DialogDescription className="text-xs font-medium text-muted-foreground">
                                    Pilih event sumber. Anggota yang sudah
                                    dijadwalkan akan disalin ke{' '}
                                    {selectedEvent.title} berdasarkan departemen
                                    dan nama peran yang sama.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-3 p-6">
                                <div className="relative">
                                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        type="search"
                                        autoComplete="off"
                                        value={copySearch}
                                        onChange={(inputEvent) =>
                                            setCopySearch(
                                                inputEvent.target.value,
                                            )
                                        }
                                        placeholder="Cari judul, kategori, atau tanggal event..."
                                        className="h-10 rounded-xl pl-9"
                                    />
                                </div>

                                {showDepartmentChoices && (
                                    <fieldset className="space-y-2">
                                        <legend className="text-sm font-semibold">
                                            Departemen yang disalin
                                        </legend>
                                        <div className="flex flex-wrap gap-3">
                                            {orderedDepartmentGroups.map(
                                                ({ department }) => (
                                                    <Label
                                                        key={department.id}
                                                        className="flex cursor-pointer items-center gap-2"
                                                    >
                                                        <Checkbox
                                                            checked={
                                                                !excludedCopyDepartments.includes(
                                                                    department.id,
                                                                )
                                                            }
                                                            onCheckedChange={(
                                                                checked,
                                                            ) =>
                                                                setExcludedCopyDepartments(
                                                                    (
                                                                        current,
                                                                    ) =>
                                                                        checked ===
                                                                        true
                                                                            ? current.filter(
                                                                                  (
                                                                                      id,
                                                                                  ) =>
                                                                                      id !==
                                                                                      department.id,
                                                                              )
                                                                            : [
                                                                                  ...current,
                                                                                  department.id,
                                                                              ],
                                                                )
                                                            }
                                                        />
                                                        {department.name}
                                                    </Label>
                                                ),
                                            )}
                                        </div>
                                    </fieldset>
                                )}

                                <div className="flex items-start gap-3 rounded-xl border bg-muted/20 p-3">
                                    <Checkbox
                                        id="copy-overwrite"
                                        checked={copyOverwrite}
                                        onCheckedChange={(checked) =>
                                            setCopyOverwrite(checked === true)
                                        }
                                    />
                                    <div className="space-y-0.5">
                                        <Label
                                            htmlFor="copy-overwrite"
                                            className="cursor-pointer text-sm font-semibold"
                                        >
                                            Timpa posisi yang sudah terisi
                                        </Label>
                                        <p className="text-xs text-muted-foreground">
                                            Jika tidak dicentang, hanya posisi
                                            kosong yang diisi dan anggota yang
                                            sudah ada di event ini dilewati.
                                        </p>
                                    </div>
                                </div>

                                <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
                                    {showDepartmentChoices &&
                                    copyRoles.length === 0 ? (
                                        <p className="text-sm text-muted-foreground">
                                            Centang minimal satu departemen
                                            untuk memilih event sumber.
                                        </p>
                                    ) : copySources.length === 0 ? (
                                        <div className="rounded-2xl border border-dashed border-border/60 p-8 text-center">
                                            <p className="text-sm font-bold text-foreground">
                                                Tidak ada jadwal untuk disalin
                                            </p>
                                            <p className="mt-1 text-xs text-muted-foreground">
                                                Event lain belum memiliki
                                                anggota pada posisi yang cocok,
                                                atau pencarian tidak cocok.
                                            </p>
                                        </div>
                                    ) : (
                                        copySources.map((source) => (
                                            <div
                                                key={source.event.id}
                                                className="flex flex-col gap-3 rounded-2xl border border-border/50 bg-card/60 p-4 transition-colors hover:border-primary/30 hover:bg-primary/[0.03] sm:flex-row sm:items-center sm:justify-between"
                                            >
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-bold text-foreground">
                                                        {source.event.title}
                                                    </p>
                                                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                                                        <span>
                                                            {formatEventDate(
                                                                source.event
                                                                    .date,
                                                            )}
                                                        </span>
                                                        <span className="text-border">
                                                            •
                                                        </span>
                                                        <span>
                                                            {
                                                                source.event
                                                                    .category
                                                            }
                                                        </span>
                                                        <span className="text-border">
                                                            •
                                                        </span>
                                                        <span>
                                                            {
                                                                source.matchedCount
                                                            }{' '}
                                                            posisi cocok
                                                        </span>
                                                    </div>
                                                </div>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    onClick={() =>
                                                        copyScheduleFromEvent(
                                                            source.event,
                                                        )
                                                    }
                                                    className="shrink-0 rounded-xl font-bold"
                                                >
                                                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                                                    Tempel
                                                </Button>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            <DialogFooter className="border-t border-border/40 p-4">
                                <DialogClose asChild>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="font-semibold"
                                    >
                                        Batal
                                    </Button>
                                </DialogClose>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </form>
            )}
        </div>
    );
}
