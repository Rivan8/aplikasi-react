<?php

namespace App\Http\Controllers;

use App\Exports\AttendanceDetailExport;
use App\Exports\AttendanceHistoryExport;
use App\Models\Attendance;
use App\Models\Category;
use App\Models\Department;
use App\Models\Event;
use App\Models\EventGroup;
use App\Models\EventSession;
use App\Models\EventVolunteer;
use App\Models\MemberDetail;
use App\Services\MemberApiService;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;

class AttendanceController extends Controller
{
    public function __construct(private readonly MemberApiService $memberApi) {}

    /**
     * Departemen jemaat: data anggota (member_details) diutamakan, lalu
     * departemen posisi volunteer pada event yang sama (event_volunteers).
     */
    private function departmentColumnSql(): string
    {
        return "COALESCE(departments.name, NULLIF((select min(ev.role_category) from event_volunteers ev where ev.event_id = attendances.event_id and ev.member_id = CAST(attendances.member_id AS CHAR)), ''), 'Tanpa Departemen')";
    }

    /**
     * PDF laporan selalu dikelompokkan per departemen: urutkan baris per
     * departemen (tanpa departemen paling akhir) lalu nama jemaat.
     */
    private function sortRowsByDepartment(array $rows, string $departmentKey, string $nameKey): array
    {
        return collect($rows)
            ->sortBy(function (array $row) use ($departmentKey, $nameKey): string {
                $department = trim((string) ($row[$departmentKey] ?? ''));
                $isUnassigned = $department === ''
                    || mb_strtolower($department) === mb_strtolower('Tanpa Departemen');

                return ($isUnassigned ? 'zzzz' : mb_strtolower($department))
                    .'|'.mb_strtolower((string) ($row[$nameKey] ?? ''));
            })
            ->values()
            ->all();
    }

    private function attendanceStatus(?Event $event, ?EventSession $session, CarbonInterface $scanTime): string
    {
        if (! $event) {
            return 'Present';
        }

        $date = $session?->date ?? $event->date;
        $time = $session?->attendance_start_time
            ?? $session?->start_time
            ?? $event->attendance_start_time
            ?? $event->time;

        if (! $date || ! $time) {
            return 'Present';
        }

        $attendanceStart = Carbon::parse($date.' '.$time);

        return $scanTime->greaterThan($attendanceStart) ? 'Late' : 'Present';
    }

    /**
     * Role pelayanan tiap kehadiran, diambil dari penjadwalan volunteer
     * (event_volunteers) dengan pasangan event + member yang sama.
     */
    private function volunteerRolesByAttendance(Collection $attendances): Collection
    {
        $pairs = $attendances
            ->filter(fn ($attendance) => $attendance->event_id && filled($attendance->member_id))
            ->map(fn ($attendance) => [
                'event_id' => (int) $attendance->event_id,
                'member_id' => (string) $attendance->member_id,
            ])
            ->unique(fn (array $pair) => $pair['event_id'].'|'.$pair['member_id'])
            ->values();

        if ($pairs->isEmpty()) {
            return collect();
        }

        return EventVolunteer::query()
            ->whereIn('event_id', $pairs->pluck('event_id')->unique()->all())
            ->whereIn('member_id', $pairs->pluck('member_id')->unique()->all())
            ->orderBy('role_category')
            ->orderBy('role_name')
            ->get(['event_id', 'member_id', 'role_category', 'role_name', 'scheduler_id', 'scheduled_by_name'])
            ->groupBy(fn (EventVolunteer $volunteer) => $volunteer->event_id.'|'.(string) $volunteer->member_id);
    }

    /**
     * Label pelayanan "Departemen · Posisi" tanpa duplikasi.
     */
    private function volunteerRoleLabels(?Collection $volunteers): array
    {
        return collect($volunteers ?? [])
            ->map(function (EventVolunteer $volunteer): string {
                $category = trim((string) $volunteer->role_category);
                $role = trim((string) $volunteer->role_name);

                return trim($category.($category !== '' && $role !== '' ? ' · ' : '').$role);
            })
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function resolvePerPage(Request $request): int
    {
        $perPage = (int) $request->input('per_page', 15);

        return in_array($perPage, [15, 30, 50, 100], true) ? $perPage : 15;
    }

    /**
     * Halaman riwayat kehadiran (Attendance History)
     */
    public function history(Request $request)
    {
        $view = $request->input('view') === 'departemen' ? 'departemen' : 'jadwal';

        $query = Attendance::with(['event', 'session'])
            ->select('attendances.*')
            ->addSelect('departments.name as department_name')
            ->addSelect(DB::raw('(select min(ev.role_category) from event_volunteers ev where ev.event_id = attendances.event_id and ev.member_id = CAST(attendances.member_id AS CHAR)) as volunteer_department'))
            ->leftJoin('events', 'events.id', '=', 'attendances.event_id')
            ->leftJoin('member_details', 'member_details.member_id', '=', 'attendances.member_id')
            ->leftJoin('departments', 'departments.id', '=', 'member_details.department_id');

        if ($view === 'departemen') {
            $query->orderByRaw($this->departmentColumnSql().' asc')
                ->orderByDesc('attendances.scan_time');
        } else {
            $query->orderByDesc('events.date')
                ->orderByDesc('attendances.scan_time');
        }

        // Filter by event
        if ($request->filled('event_id') && $request->event_id !== 'all') {
            $query->where('attendances.event_id', $request->event_id);
        }

        // Filter by session
        if ($request->filled('event_session_id') && $request->event_session_id !== 'all') {
            $query->where('attendances.event_session_id', $request->event_session_id);
        }

        // Filter by status
        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('attendances.status', $request->status);
        }

        // Filter by date range
        if ($request->filled('date_from')) {
            $query->whereDate('attendances.scan_time', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('attendances.scan_time', '<=', $request->date_to);
        }

        // Search by member name (akan difilter setelah fetch dari external DB)
        $search = $request->input('search');

        $perPage = $this->resolvePerPage($request);

        $attendances = $query->paginate($perPage)->withQueryString();

        $volunteerRoles = $this->volunteerRolesByAttendance($attendances->getCollection());

        // Ambil semua member_id unik dari halaman ini
        $memberIds = $attendances->pluck('member_id')->unique()->values()->toArray();

        // Fetch nama member dari external DB
        $members = [];
        if (! empty($memberIds)) {
            try {
                foreach ($this->memberApi->findMany($memberIds) as $member) {
                    $members[$member['idjemaat']] = [
                        'id' => $member['idjemaat'],
                        'name' => $member['name'],
                        'nik' => $member['nik'],
                        'foto_url' => $member['foto_url'] ?? null,
                    ];
                }
            } catch (\Exception $e) {
                // Jika external DB gagal, tampilkan member_id saja
            }
        }

        // Transform data attendance untuk frontend
        $attendanceLogs = $attendances->through(function ($attendance) use ($members, $view, $volunteerRoles) {
            $memberInfo = $members[$attendance->member_id] ?? null;
            $volunteerDepartment = trim((string) ($attendance->volunteer_department ?? ''));
            $department = $attendance->department_name ?: ($volunteerDepartment !== '' ? $volunteerDepartment : null);
            $serviceRoles = $this->volunteerRoleLabels(
                $volunteerRoles->get($attendance->event_id.'|'.(string) $attendance->member_id),
            );

            if ($view === 'departemen') {
                $groupKey = 'dept-'.Str::slug($department ?? 'tanpa-departemen');
                $groupLabel = $department ?? 'Tanpa Departemen';
                $groupMeta = null;
            } else {
                $groupKey = 'jadwal-'.$attendance->event_id.'-'.($attendance->event_session_id ?? '0');
                $groupLabel = $attendance->event?->title ?? 'Event Dihapus';
                $groupMeta = collect([
                    $attendance->event?->date,
                    $attendance->session?->title,
                    $attendance->event?->location,
                ])->filter()->implode(' • ') ?: null;
            }

            return [
                'id' => $attendance->id,
                'member_id' => $attendance->member_id,
                'member_name' => $memberInfo ? $memberInfo['name'] : 'Member #'.$attendance->member_id,
                'member_nik' => $memberInfo ? $memberInfo['nik'] : null,
                'member_foto_url' => $memberInfo ? ($memberInfo['foto_url'] ?? null) : null,
                'department' => $department,
                'service_roles' => $serviceRoles,
                'event_title' => $attendance->event?->title ?? 'Event Dihapus',
                'session_title' => $attendance->session ? ($attendance->session->title.' ('.$attendance->session->date.')') : null,
                'event_location' => $attendance->event?->location ?? '-',
                'event_date' => $attendance->event?->date ?? null,
                'scan_time' => $attendance->scan_time?->format('d M Y, H:i'),
                'scan_time_raw' => $attendance->scan_time?->toISOString(),
                'check_out_time' => $attendance->check_out_time?->format('d M Y, H:i'),
                'status' => $attendance->status,
                'group_key' => $groupKey,
                'group_label' => $groupLabel,
                'group_meta' => $groupMeta,
            ];
        });

        // Ambil semua events beserta sessions untuk filter dropdown
        $events = Event::with('sessions')->orderBy('date', 'desc')->get();

        return Inertia::render('attendance-history/index', [
            'attendances' => $attendanceLogs,
            'events' => $events,
            'view' => $view,
            'filters' => [
                ...$request->only(['event_id', 'event_session_id', 'status', 'date_from', 'date_to', 'search', 'view']),
                'per_page' => (string) $perPage,
            ],
        ]);
    }

    /**
     * Laporan Detail: rekapitulasi kehadiran member per minggu dalam 1 tahun
     */
    public function reportDetail(Request $request)
    {
        $data = $this->buildReportDetailData($request);
        $perPage = $this->resolvePerPage($request);
        $page = LengthAwarePaginator::resolveCurrentPage();
        $rows = new LengthAwarePaginator(
            $data['rows']->forPage($page, $perPage)->values(),
            $data['rows']->count(),
            $perPage,
            $page,
            ['path' => $request->url(), 'pageName' => 'page'],
        );
        $rows->withQueryString();

        return Inertia::render('attendance-history/detail', [
            'months' => $data['months'],
            'rows' => $rows,
            'summary' => [
                'total_members' => $data['rows']->count(),
                'total_present' => $data['rows']->sum('hadir'),
                'total_late' => $data['rows']->sum('terlambat'),
            ],
            'year' => $data['year'],
            'availableYears' => $this->reportDetailAvailableYears(),
            'groups' => $data['groups'],
            'availableDepartments' => $data['departmentOptions'],
            'filters' => [
                'year' => (string) $data['year'],
                'month' => (string) $data['month'],
                'sort' => $data['sort'],
                'search' => $data['search'],
                'group' => $data['selectedGroup'],
                'departments' => $data['selectedDepartments']->all(),
                'per_page' => (string) $perPage,
            ],
        ]);
    }

    public function exportDetailPdf(Request $request)
    {
        $this->raisePdfMemoryLimit();

        $data = $this->buildReportDetailData($request);

        $monthNames = [1 => 'Jan', 2 => 'Feb', 3 => 'Mar', 4 => 'Apr', 5 => 'Mei', 6 => 'Jun', 7 => 'Jul', 8 => 'Agu', 9 => 'Sep', 10 => 'Okt', 11 => 'Nov', 12 => 'Des'];
        $fullMonthNames = [1 => 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

        // Hanya tampilkan bulan yang benar-benar punya jadwal event; padding 12 bulan
        // membuat tabel membengkak dan memicu kehabisan memori saat render PDF.
        $fullMonths = collect($data['months'])->values()->all();

        $periodLabel = $data['month'] > 0
            ? $fullMonthNames[$data['month']].' '.$data['year']
            : 'Januari – Desember '.$data['year'];

        // PDF selalu dikelompokkan per departemen (sama seperti Laporan Proses).
        $rows = $this->sortRowsByDepartment($data['rows']->all(), 'department', 'name');

        $pdf = Pdf::loadView('exports.attendance-detail', [
            'months' => $fullMonths,
            'rows' => $rows,
            'year' => $data['year'],
            'month' => $data['month'],
            'sort' => 'departemen',
            'periodLabel' => $periodLabel,
            'search' => $data['search'],
            'selectedDepartments' => $data['selectedDepartments']->all(),
            'groupLabel' => $data['selectedGroup'] !== '' ? $data['selectedGroup'] : 'Semua Group',
            'totalJemaat' => $data['rows']->count(),
            'totalHadir' => $data['rows']->sum('hadir'),
            'totalTerlambat' => $data['rows']->sum('terlambat'),
            'monthNames' => $monthNames,
            'generatedAt' => now()->locale('id')->translatedFormat('d M Y, H:i'),
        ])->setPaper('a4', 'landscape');

        $suffix = $data['selectedGroup'] !== '' ? '-'.Str::slug($data['selectedGroup']) : '';
        $suffix .= $data['month'] > 0 ? '-'.$data['month'] : '';

        return $pdf->stream('laporan-detail-absensi-'.$data['year'].$suffix.'.pdf');
    }

    public function exportDetailExcel(Request $request)
    {
        $data = $this->buildReportDetailData($request);

        $rows = $this->sortRowsByDepartment($data['rows']->all(), 'department', 'name');

        $suffix = $data['selectedGroup'] !== '' ? '-'.Str::slug($data['selectedGroup']) : '';
        $suffix .= $data['month'] > 0 ? '-'.$data['month'] : '';

        return Excel::download(
            new AttendanceDetailExport($rows),
            'laporan-detail-absensi-'.$data['year'].$suffix.'.xlsx'
        );
    }

    private function reportDetailAvailableYears()
    {
        $currentYear = now()->year;

        $availableYears = Attendance::query()
            ->selectRaw('YEAR(scan_time) as year')
            ->distinct()
            ->pluck('year');

        if (! $availableYears->contains($currentYear)) {
            $availableYears->push($currentYear);
        }

        return $availableYears->filter()->sortDesc()->values();
    }

    private function buildReportDetailData(Request $request): array
    {
        $currentYear = now()->year;
        $year = (int) $request->input('year', $currentYear);

        if ($year < 2000 || $year > $currentYear + 1) {
            $year = $currentYear;
        }

        $month = (int) $request->input('month', 0);

        if ($month < 0 || $month > 12) {
            $month = 0;
        }

        $sort = $request->input('sort') === 'departemen' ? 'departemen' : 'abjad';

        // Peta kategori event ke group event (categories.group_name -> event_groups.name)
        $categoryGroups = Category::query()
            ->whereNotNull('group_name')
            ->where('group_name', '!=', '')
            ->pluck('group_name', 'name');

        $groups = EventGroup::query()
            ->orderBy('name')
            ->pluck('name')
            ->filter()
            ->values();

        if (! $groups->contains('Umum')) {
            $groups->push('Umum');
        }

        $groups = $groups->unique()->sort()->values();

        $selectedGroup = trim((string) $request->input('group', ''));

        if ($selectedGroup === 'all' || ($selectedGroup !== '' && ! $groups->contains($selectedGroup))) {
            $selectedGroup = '';
        }

        $attendancesQuery = Attendance::with(['event', 'session'])
            ->whereYear('scan_time', $year);

        if ($month > 0) {
            $attendancesQuery->whereMonth('scan_time', $month);
        }

        $attendances = $attendancesQuery
            ->orderBy('scan_time')
            ->get()
            ->filter(function (Attendance $attendance) use ($selectedGroup, $categoryGroups): bool {
                if ($selectedGroup === '') {
                    return true;
                }

                $group = $categoryGroups->get($attendance->event?->category) ?: 'Umum';

                return $group === $selectedGroup;
            })
            ->values();

        $volunteerRoles = $this->volunteerRolesByAttendance($attendances);

        // Kolom: tanggal event unik (per minggu ibadah) tahun terpilih + nama eventnya
        $dateTitles = [];

        foreach ($attendances as $attendance) {
            if (! $attendance->event?->date || ! $attendance->event?->title) {
                continue;
            }

            $date = substr($attendance->event->date, 0, 10);

            if ((int) substr($date, 0, 4) !== $year) {
                continue;
            }

            if ($month > 0 && (int) substr($date, 5, 2) !== $month) {
                continue;
            }

            $dateTitles[$date] ??= $attendance->event->title;
        }

        $eventDates = collect(array_keys($dateTitles))->sort()->values();

        $monthNames = [1 => 'Jan', 2 => 'Feb', 3 => 'Mar', 4 => 'Apr', 5 => 'Mei', 6 => 'Jun', 7 => 'Jul', 8 => 'Agu', 9 => 'Sep', 10 => 'Okt', 11 => 'Nov', 12 => 'Des'];

        $months = $eventDates
            ->groupBy(fn (string $date) => (int) substr($date, 5, 2))
            ->map(function ($dates, $monthNum) use ($monthNames, $year, $dateTitles) {
                return [
                    'month' => (int) $monthNum,
                    'label' => ($monthNames[(int) $monthNum] ?? $monthNum).' '.$year,
                    'weeks' => $dates->values()->map(fn (string $date, int $index) => [
                        'index' => $index + 1,
                        'date' => $date,
                        'day' => (int) substr($date, 8, 2),
                        'event_title' => $dateTitles[$date] ?? null,
                    ])->all(),
                ];
            })
            ->sortBy('month')
            ->values();

        $memberMap = collect($this->memberApi->listAll())
            ->keyBy(fn (array $member) => (string) $member['idjemaat']);

        $departmentMap = collect();
        $memberIds = $attendances->pluck('member_id')->unique()->values();

        if ($memberIds->isNotEmpty()) {
            $departmentMap = MemberDetail::with('department')
                ->whereIn('member_id', $memberIds->all())
                ->get()
                ->mapWithKeys(fn (MemberDetail $detail) => [
                    (string) $detail->member_id => $detail->department?->name,
                ]);
        }

        // Fallback: jemaat tanpa departemen di data anggota memakai departemen
        // posisi volunteer-nya pada event di periode laporan.
        $volunteerDepartmentMap = collect();

        if ($memberIds->isNotEmpty()) {
            $unassignedMemberIds = $memberIds
                ->reject(fn ($id) => filled($departmentMap->get((string) $id)))
                ->values();

            if ($unassignedMemberIds->isNotEmpty()) {
                $departmentNameByKey = Department::query()
                    ->pluck('name')
                    ->mapWithKeys(fn (string $name) => [mb_strtolower(trim($name)) => $name]);

                $eventIds = $attendances->pluck('event_id')->filter()->unique()->values()->all();

                $volunteerDepartmentMap = EventVolunteer::query()
                    ->whereIn('member_id', $unassignedMemberIds->all())
                    ->when($eventIds !== [], fn ($query) => $query->whereIn('event_id', $eventIds))
                    ->whereNotNull('role_category')
                    ->selectRaw('member_id, role_category, count(*) as total')
                    ->groupBy('member_id', 'role_category')
                    ->orderByDesc('total')
                    ->orderBy('role_category')
                    ->get()
                    ->groupBy(fn (EventVolunteer $volunteer) => (string) $volunteer->member_id)
                    ->map(function ($volunteers) use ($departmentNameByKey) {
                        foreach ($volunteers as $volunteer) {
                            $name = $departmentNameByKey->get(mb_strtolower(trim((string) $volunteer->role_category)));

                            if ($name !== null) {
                                return $name;
                            }
                        }

                        return null;
                    });
            }
        }

        // Baris: member unik, status per tanggal event (Late menang bila ada lebih dari 1 sesi)
        $rows = $attendances
            ->groupBy('member_id')
            ->map(function ($items, $memberId) use ($memberMap, $departmentMap, $volunteerDepartmentMap, $volunteerRoles) {
                $cells = [];
                $eventDetails = [];
                $memberRoles = [];
                $hadir = 0;
                $terlambat = 0;

                foreach ($items as $attendance) {
                    $date = $attendance->event?->date ? substr($attendance->event->date, 0, 10) : null;

                    if (! $date) {
                        continue;
                    }

                    if (($cells[$date] ?? null) !== 'Late') {
                        $cells[$date] = $attendance->status;
                    }

                    $attendanceRoles = $this->volunteerRoleLabels(
                        $volunteerRoles->get($attendance->event_id.'|'.(string) $memberId),
                    );
                    $memberRoles = array_merge($memberRoles, $attendanceRoles);

                    // Satu tanggal bisa memuat beberapa service. Simpan detail
                    // per event agar popup & ekspor menampilkan event yang benar.
                    $eventDetails[$date][] = [
                        'title' => $attendance->event?->title ?? 'Event Dihapus',
                        'session' => $attendance->session?->title,
                        'status' => $attendance->status,
                        'scan_time' => $attendance->scan_time?->format('H:i'),
                        'roles' => $attendanceRoles,
                    ];
                }

                foreach ($cells as $status) {
                    if ($status === 'Late') {
                        $terlambat++;
                    } else {
                        $hadir++;
                    }
                }

                $member = $memberMap->get((string) $memberId);

                return [
                    'member_id' => (string) $memberId,
                    'name' => $member['name'] ?? 'Member #'.$memberId,
                    'email' => $member['email'] ?? null,
                    'phone' => $member['phone'] ?? null,
                    'foto_url' => $member['foto_url'] ?? null,
                    'department' => $departmentMap->get((string) $memberId)
                        ?: $volunteerDepartmentMap->get((string) $memberId),
                    'service_roles' => collect($memberRoles)->unique()->sort()->values()->all(),
                    'cells' => $cells,
                    'event_details' => $eventDetails,
                    'hadir' => $hadir,
                    'terlambat' => $terlambat,
                ];
            })
            ->values();

        // Opsi filter mengikuti daftar departemen di halaman Departemen, bukan
        // hanya departemen yang terisi pada periode ini, agar semua pilihan
        // (Frontline, Prayer, Event, dst.) tetap bisa dipilih.
        $departmentOptions = Department::query()
            ->orderBy('name')
            ->pluck('name')
            ->map(fn (string $name) => trim($name))
            ->filter()
            ->unique()
            ->values();

        if ($rows->contains(fn (array $row) => trim((string) ($row['department'] ?? '')) === '')) {
            $departmentOptions->push('Tanpa Departemen');
        }

        $selectedDepartments = $sort === 'departemen'
            ? collect((array) $request->input('departments', []))
                ->filter(fn ($department) => is_string($department) && trim($department) !== '')
                ->map(fn (string $department) => trim($department))
                ->unique()
                ->intersect($departmentOptions)
                ->values()
            : collect();

        $search = trim((string) $request->input('search', ''));

        if ($search !== '') {
            $rows = $rows
                ->filter(fn (array $row) => str_contains(strtolower($row['name']), strtolower($search)))
                ->values();
        }

        if ($selectedDepartments->isNotEmpty()) {
            $rows = $rows
                ->filter(fn (array $row) => $selectedDepartments->contains(
                    trim((string) ($row['department'] ?? '')) ?: 'Tanpa Departemen'
                ))
                ->values();
        }

        $rows = $sort === 'departemen'
            ? $rows
                ->sortBy(fn (array $row) => [
                    $row['department'] ?? 'zzzz',
                    mb_strtolower((string) $row['name']),
                ])
                ->values()
            : $rows->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)->values();

        return [
            'year' => $year,
            'month' => $month,
            'sort' => $sort,
            'months' => $months,
            'rows' => $rows,
            'search' => $search,
            'groups' => $groups,
            'selectedGroup' => $selectedGroup,
            'departmentOptions' => $departmentOptions,
            'selectedDepartments' => $selectedDepartments,
        ];
    }

    public function userHistory(Request $request)
    {
        $memberId = $request->user()->member_id;
        $attendances = $memberId
            ? Attendance::with(['event', 'session'])
                ->where('member_id', $memberId)
                ->orderByDesc('scan_time')
                ->paginate(15)
                ->withQueryString()
            : Attendance::whereKey(0)->paginate(15);

        return Inertia::render('my/attendance-history/index', [
            'attendances' => $attendances->through(fn (Attendance $attendance) => [
                'id' => $attendance->id,
                'event_title' => $attendance->event?->title ?? 'Event Dihapus',
                'event_date' => $attendance->event?->date,
                'event_location' => $attendance->event?->location,
                'session_title' => $attendance->session?->title,
                'scan_time' => $attendance->scan_time?->format('d M Y, H:i'),
                'check_out_time' => $attendance->check_out_time?->format('d M Y, H:i'),
                'status' => $attendance->status,
            ]),
            'memberLinked' => filled($memberId),
        ]);
    }

    public function exportPdf(Request $request)
    {
        $this->raisePdfMemoryLimit();

        $rows = $this->buildAttendanceExportRows($request);
        $rows = $this->sortRowsByDepartment($rows, 'Departemen', 'Nama Jemaat');
        $presentCount = collect($rows)->where('Status', 'Hadir')->count();
        $lateCount = collect($rows)->where('Status', 'Terlambat')->count();
        $eventTitle = $request->filled('event_id') && $request->event_id !== 'all'
            ? Event::whereKey($request->event_id)->value('title')
            : null;

        $pdf = Pdf::loadView('exports.attendance-history', [
            'rows' => $rows,
            'title' => $eventTitle ?: 'Riwayat Kehadiran',
            'presentCount' => $presentCount,
            'lateCount' => $lateCount,
            'generatedAt' => now()->format('d M Y, H:i'),
        ])->setPaper('a4', 'landscape');

        return $pdf->stream('attendance-history.pdf');
    }

    /**
     * Dompdf merender seluruh tabel ke memori; limit default 128M tidak cukup
     * untuk laporan setahun penuh sehingga export gagal tanpa pesan.
     */
    private function raisePdfMemoryLimit(): void
    {
        $limit = ini_get('memory_limit');

        if ($limit === false || $limit === '-1') {
            return;
        }

        $bytes = (int) $limit * match (strtoupper(substr($limit, -1))) {
            'G' => 1024 ** 3,
            'M' => 1024 ** 2,
            'K' => 1024,
            default => 1,
        };

        if ($bytes < 512 * 1024 * 1024) {
            @ini_set('memory_limit', '512M');
        }
    }

    public function exportExcel(Request $request)
    {
        $rows = $this->buildAttendanceExportRows($request);

        return Excel::download(new AttendanceHistoryExport($rows), 'attendance-history.xlsx');
    }

    private function buildAttendanceExportRows(Request $request): array
    {
        $view = $request->input('view') === 'departemen' ? 'departemen' : 'jadwal';

        $query = Attendance::with(['event', 'session'])
            ->select('attendances.*')
            ->addSelect('departments.name as department_name')
            ->addSelect(DB::raw('(select min(ev.role_category) from event_volunteers ev where ev.event_id = attendances.event_id and ev.member_id = CAST(attendances.member_id AS CHAR)) as volunteer_department'))
            ->leftJoin('events', 'events.id', '=', 'attendances.event_id')
            ->leftJoin('member_details', 'member_details.member_id', '=', 'attendances.member_id')
            ->leftJoin('departments', 'departments.id', '=', 'member_details.department_id');

        if ($view === 'departemen') {
            $query->orderByRaw($this->departmentColumnSql().' asc')
                ->orderByDesc('attendances.scan_time');
        } else {
            $query->orderByDesc('events.date')
                ->orderByDesc('attendances.scan_time');
        }

        if ($request->filled('event_id') && $request->event_id !== 'all') {
            $query->where('attendances.event_id', $request->event_id);
        }

        if ($request->filled('event_session_id') && $request->event_session_id !== 'all') {
            $query->where('attendances.event_session_id', $request->event_session_id);
        }

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('attendances.status', $request->status);
        }

        if ($request->filled('date_from')) {
            $query->whereDate('attendances.scan_time', '>=', $request->date_from);
        }
        if ($request->filled('date_to')) {
            $query->whereDate('attendances.scan_time', '<=', $request->date_to);
        }

        $attendances = $query->get();

        $volunteerRoles = $this->volunteerRolesByAttendance($attendances);

        $memberIds = $attendances->pluck('member_id')->unique()->values()->toArray();
        $members = [];

        if (! empty($memberIds)) {
            try {
                foreach ($this->memberApi->findMany($memberIds) as $member) {
                    $members[$member['idjemaat']] = [
                        'name' => $member['name'],
                        'nik' => $member['nik'],
                    ];
                }
            } catch (\Exception $e) {
                // Jika external DB gagal, tampilkan member_id saja
            }
        }

        return $attendances->map(function ($attendance) use ($members, $volunteerRoles) {
            $memberInfo = $members[$attendance->member_id] ?? null;
            $serviceRoles = $this->volunteerRoleLabels(
                $volunteerRoles->get($attendance->event_id.'|'.(string) $attendance->member_id),
            );

            return [
                'ID' => $attendance->id,
                'Nama Jemaat' => $memberInfo ? $memberInfo['name'] : 'Member #'.$attendance->member_id,
                'NIK' => $memberInfo ? $memberInfo['nik'] : '-',
                'Departemen' => $attendance->department_name
                    ?: (trim((string) ($attendance->volunteer_department ?? '')) ?: 'Tanpa Departemen'),
                'Pelayanan' => $serviceRoles === [] ? '-' : implode(', ', $serviceRoles),
                'Event' => $attendance->event?->title ?? 'Event Dihapus',
                'Sesi Kelas' => $attendance->session?->title ? ($attendance->session->title.' ('.$attendance->session->date.')') : '-',
                'Lokasi' => $attendance->event?->location ?? '-',
                'Tanggal Event' => $attendance->event?->date ?? '-',
                'Waktu Scan' => $attendance->scan_time?->format('d M Y, H:i'),
                'Waktu Check-out' => $attendance->check_out_time?->format('d M Y, H:i') ?? '-',
                'Status' => $attendance->status === 'Late' ? 'Terlambat' : 'Hadir',
            ];
        })->toArray();
    }

    // Mode 1: Jemaat buka page scan di HP mereka
    public function showUserScan(Request $request)
    {
        return Inertia::render('my/scan/index', [
            'member_qr' => fn () => $this->memberQr($request),
        ]);
    }

    private function memberQr(Request $request): ?string
    {
        $id = (string) $request->user()->member_id;
        if ($id === '') {
            return null;
        }

        $member = $this->memberApi->findById($id);
        $noaj = trim((string) ($member['noaj'] ?? ''));

        return (string) ($member['idjemaat'] ?? '') === $id && $noaj !== ''
            ? $id.'-'.$noaj
            : null;
    }

    /**
     * Halaman scan kartu member (Admin)
     */
    public function showAdminScan(Request $request)
    {
        $events = Event::with('sessions')->orderBy('date', 'desc')->orderBy('time', 'desc')->get()
            ->filter(fn (Event $event) => $event->isAttendanceWindowOpen())
            ->values();

        $selectedEventId = $request->input('event_id');

        // Event yang sudah lewat dari 3 jam tidak bisa dipilih (termasuk via URL lama)
        if ($selectedEventId && ! $events->firstWhere('id', $selectedEventId)) {
            return redirect()->route('scan-qr', $events->isNotEmpty() ? ['event_id' => $events->first()->id] : []);
        }

        if (! $selectedEventId && $events->isNotEmpty()) {
            $now = now();
            $nearest = $events
                ->map(fn (Event $event) => [
                    'event' => $event,
                    'distance' => $event->date
                        ? abs(Carbon::parse($event->date.' '.($event->time ?? '00:00:00'))->diffInSeconds($now))
                        : null,
                ])
                ->filter(fn (array $item) => $item['distance'] !== null)
                ->sortBy('distance')
                ->first();
            $fallback = $nearest['event'] ?? $events->first();

            return redirect()->route('scan-qr', ['event_id' => $fallback->id]);
        }
        $selectedSessionId = $request->input('event_session_id');
        $selectedEventIdStr = (string) $selectedEventId;

        $recentAttendances = [];
        $totalScanned = 0;
        $roster = [];
        $stats = ['total' => 0, 'checked_in' => 0, 'on_time' => 0, 'late' => 0, 'pending' => 0];

        if ($selectedEventId) {
            $selectedEvent = $events->firstWhere('id', (int) $selectedEventId);
            $selectedSession = $selectedSessionId && $selectedEvent
                ? $selectedEvent->sessions->firstWhere('id', (int) $selectedSessionId)
                : null;

            $query = Attendance::where('event_id', $selectedEventId);

            if ($selectedSessionId) {
                $query->where('event_session_id', $selectedSessionId);
            } else {
                $query->whereNull('event_session_id');
            }

            $attendances = (clone $query)->orderBy('scan_time', 'desc')->get();
            $totalScanned = $attendances->count();

            $volunteers = EventVolunteer::where('event_id', $selectedEventId)
                ->orderBy('role_category')
                ->orderBy('role_name')
                ->get();

            $memberIds = $attendances->pluck('member_id')
                ->merge($volunteers->pluck('member_id'))
                ->filter()
                ->unique()
                ->values();

            $members = [];

            if ($memberIds->isNotEmpty()) {
                try {
                    $members = $this->memberApi->findMany($memberIds);
                } catch (\Throwable) {
                    // Fail silently: nama fallback ke Member #id
                }
            }

            $departmentMap = $memberIds->isEmpty()
                ? collect()
                : MemberDetail::with('department')
                    ->whereIn('member_id', $memberIds->all())
                    ->get()
                    ->mapWithKeys(fn (MemberDetail $detail) => [
                        (string) $detail->member_id => $detail->department?->name,
                    ]);

            $attendanceByMember = $attendances->keyBy(fn (Attendance $attendance) => (string) $attendance->member_id);

            // Satu orang bisa dijadwalkan di beberapa posisi: gabungkan menjadi satu baris.
            $roster = $volunteers
                ->groupBy(fn (EventVolunteer $volunteer) => (string) $volunteer->member_id)
                ->map(function (Collection $assignments, string $memberId) use ($attendanceByMember, $members): array {
                    $attendance = $attendanceByMember->get($memberId);
                    $member = $members[$memberId] ?? null;
                    $categories = $assignments->pluck('role_category')
                        ->map(fn ($value) => trim((string) $value))
                        ->filter()
                        ->unique()
                        ->values();
                    $roles = $assignments->pluck('role_name')
                        ->map(fn ($value) => trim((string) $value))
                        ->filter()
                        ->unique()
                        ->values();
                    $responseStatuses = $assignments->pluck('response_status');

                    return [
                        'id' => 'vol-'.$assignments->first()->id,
                        'member_id' => $memberId,
                        'name' => $member['name'] ?? 'Member #'.$memberId,
                        'foto_url' => $member['foto_url'] ?? null,
                        'role_category' => $categories->implode(', '),
                        'role_name' => $roles->implode(', '),
                        'scheduled_by_name' => $assignments->pluck('scheduled_by_name')->filter()->unique()->implode(', '),
                        'role_categories' => $categories->all(),
                        'is_unscheduled' => false,
                        'response_status' => $responseStatuses->contains('accepted')
                            ? 'accepted'
                            : ($responseStatuses->first(fn ($status) => $status !== 'pending') ?? 'pending'),
                        'scan_time' => $attendance?->scan_time?->format('H:i:s'),
                        'check_out_time' => $attendance?->check_out_time?->format('H:i:s'),
                        'status' => $attendance?->status ?? ($attendance ? 'Present' : null),
                    ];
                })->values();

            if ($roster->isEmpty()) {
                $roster = $attendances->map(function (Attendance $attendance) use ($members, $departmentMap): array {
                    $member = $members[(string) $attendance->member_id] ?? null;
                    $department = $departmentMap->get((string) $attendance->member_id);

                    return [
                        'id' => 'att-'.$attendance->id,
                        'member_id' => (string) $attendance->member_id,
                        'name' => $member['name'] ?? 'Member #'.$attendance->member_id,
                        'foto_url' => $member['foto_url'] ?? null,
                        'role_category' => $department,
                        'role_name' => null,
                        'role_categories' => $department ? [$department] : [],
                        'is_unscheduled' => false,
                        'response_status' => 'registered',
                        'scan_time' => $attendance->scan_time?->format('H:i:s'),
                        'check_out_time' => $attendance->check_out_time?->format('H:i:s'),
                        'status' => $attendance->status ?? 'Present',
                    ];
                })->values();
            } elseif ($volunteers->isNotEmpty()) {
                // Jemaat yang tidak dijadwalkan tetapi tetap scan absen: tampilkan satu baris
                // dengan penanda agar admin tahu mereka di luar jadwal pelayanan.
                $scheduledMemberIds = $volunteers->pluck('member_id')
                    ->map(fn ($id) => (string) $id)
                    ->unique();

                $unscheduledRows = $attendances
                    ->reject(fn (Attendance $attendance) => $scheduledMemberIds->contains((string) $attendance->member_id))
                    ->map(function (Attendance $attendance) use ($members): array {
                        $member = $members[(string) $attendance->member_id] ?? null;

                        return [
                            'id' => 'att-'.$attendance->id,
                            'member_id' => (string) $attendance->member_id,
                            'name' => $member['name'] ?? 'Member #'.$attendance->member_id,
                            'foto_url' => $member['foto_url'] ?? null,
                            'role_category' => '',
                            'role_name' => '',
                            'role_categories' => [],
                            'is_unscheduled' => true,
                            'response_status' => 'unscheduled',
                            'scan_time' => $attendance->scan_time?->format('H:i:s'),
                            'check_out_time' => $attendance->check_out_time?->format('H:i:s'),
                            'status' => $attendance->status ?? 'Present',
                        ];
                    });

                if ($unscheduledRows->isNotEmpty()) {
                    $roster = $roster->concat($unscheduledRows)->values();
                }
            }

            // Statistik tetap dihitung dari volunteer terjadwal, bukan dari baris tambahan di luar jadwal.
            $scheduledRoster = $roster->reject(fn (array $member) => $member['is_unscheduled']);

            $stats = [
                'total' => $scheduledRoster->count(),
                'checked_in' => $scheduledRoster->whereNotNull('scan_time')->count(),
                'on_time' => $scheduledRoster->where('status', 'Present')->count(),
                'late' => $scheduledRoster->where('status', 'Late')->count(),
            ];
            $stats['pending'] = max(0, $stats['total'] - $stats['checked_in']);

            $recentAttendances = $attendances->take(10)->map(function (Attendance $attendance) use ($members, $volunteers, $departmentMap, $selectedEvent, $selectedSession): array {
                $member = $members[(string) $attendance->member_id] ?? null;
                $memberAssignments = $volunteers->filter(
                    fn (EventVolunteer $volunteer) => (string) $volunteer->member_id === (string) $attendance->member_id,
                );
                $categories = $memberAssignments->pluck('role_category')
                    ->map(fn ($value) => trim((string) $value))
                    ->filter()
                    ->unique()
                    ->values();
                $roles = $memberAssignments->pluck('role_name')
                    ->map(fn ($value) => trim((string) $value))
                    ->filter()
                    ->unique()
                    ->values();

                return [
                    'id' => $attendance->id,
                    'member_id' => (string) $attendance->member_id,
                    'name' => $member['name'] ?? 'Member #'.$attendance->member_id,
                    'foto_url' => $member['foto_url'] ?? null,
                    'role_category' => $categories->isNotEmpty()
                        ? $categories->implode(', ')
                        : $departmentMap->get((string) $attendance->member_id),
                    'role_name' => $roles->isNotEmpty() ? $roles->implode(', ') : null,
                    'scheduled_by_name' => $memberAssignments->pluck('scheduled_by_name')->filter()->unique()->implode(', '),
                    'time' => $attendance->scan_time?->format('H:i:s'),
                    'check_out_time' => $attendance->check_out_time?->format('H:i:s'),
                    'status' => $this->attendanceStatus($selectedEvent, $selectedSession, $attendance->scan_time),
                ];
            })->values();
        }

        return Inertia::render('scan-qr/index', [
            'events' => $events,
            'recentScans' => $recentAttendances,
            'totalScanned' => $totalScanned,
            'roster' => $roster,
            'stats' => $stats,
            'filters' => [
                'event_id' => $selectedEventIdStr,
                'event_session_id' => $selectedSessionId,
            ],
        ]);
    }

    /**
     * Halaman absensi manual: admin mencatatkan kehadiran untuk jemaat
     * yang lupa atau tidak bisa melakukan absen mandiri.
     */
    public function showManualAttendance(Request $request)
    {
        $events = Event::with('sessions')
            ->whereDate('date', '>=', now()->subDays(30)->toDateString())
            ->whereDate('date', '<=', now()->toDateString())
            ->orderByDesc('date')
            ->orderByDesc('time')
            ->get();

        $selectedEventId = $request->input('event_id');

        if ($selectedEventId && ! $events->firstWhere('id', $selectedEventId)) {
            return redirect()->route('manual-attendance', $events->isNotEmpty() ? ['event_id' => $events->first()->id] : []);
        }

        if (! $selectedEventId && $events->isNotEmpty()) {
            return redirect()->route('manual-attendance', ['event_id' => $events->first()->id]);
        }

        $selectedEvent = $events->firstWhere('id', $selectedEventId);
        $selectedSessionId = $request->input('event_session_id');

        if ($selectedSessionId && (! $selectedEvent || ! $selectedEvent->sessions->firstWhere('id', (int) $selectedSessionId))) {
            $selectedSessionId = null;
        }

        $recentAttendances = [];
        $markedMemberIds = [];

        if ($selectedEvent) {
            $query = Attendance::where('event_id', $selectedEvent->id);

            if ($selectedSessionId) {
                $query->where('event_session_id', $selectedSessionId);
            } else {
                $query->whereNull('event_session_id');
            }

            $attendances = (clone $query)->orderByDesc('scan_time')->get();
            $markedMemberIds = $attendances->pluck('member_id')->map(fn ($id) => (string) $id)->values();

            $members = [];
            if ($attendances->isNotEmpty()) {
                try {
                    $members = $this->memberApi->findMany($attendances->pluck('member_id')->unique());
                } catch (\Throwable) {
                    // Jika external DB gagal, tampilkan member_id saja
                }
            }

            $recentAttendances = $attendances->take(30)->map(function (Attendance $attendance) use ($members): array {
                $member = $members[(string) $attendance->member_id] ?? null;

                return [
                    'id' => $attendance->id,
                    'member_id' => (string) $attendance->member_id,
                    'name' => $member['name'] ?? 'Member #'.$attendance->member_id,
                    'foto_url' => $member['foto_url'] ?? null,
                    'time' => $attendance->scan_time?->format('H:i'),
                    'date' => $attendance->scan_time?->format('d M Y'),
                    'status' => $attendance->status,
                ];
            })->values();
        }

        $members = collect($this->memberApi->listAll())
            ->map(fn (array $member): array => [
                'idjemaat' => (string) $member['idjemaat'],
                'name' => $member['name'] ?? $member['namalengkap'] ?? 'Anggota',
                'nik' => $member['nik'] ?? null,
                'foto_url' => $member['foto_url'] ?? null,
            ])
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values();

        return Inertia::render('manual-attendance/index', [
            'events' => $events,
            'members' => $members,
            'recentAttendances' => $recentAttendances,
            'markedMemberIds' => $markedMemberIds,
            'filters' => [
                'event_id' => (string) ($selectedEvent?->id ?? ''),
                'event_session_id' => (string) ($selectedSessionId ?? ''),
            ],
            'breadcrumbs' => [
                ['title' => 'Absensi Manual', 'href' => '/manual-attendance'],
            ],
        ]);
    }

    public function storeManualAttendance(Request $request)
    {
        $data = $request->validate([
            'event_id' => ['required', 'exists:events,id'],
            'event_session_id' => ['nullable', 'exists:event_sessions,id'],
            'member_id' => ['required', 'string'],
            'status' => ['required', 'in:Present,Late'],
            'scan_time' => ['nullable', 'date_format:H:i'],
        ]);

        $event = Event::findOrFail($data['event_id']);
        $sessionId = $data['event_session_id'] ?? null;
        $session = $sessionId ? $event->sessions()->find($sessionId) : null;

        if ($sessionId && ! $session) {
            return back()->with('error', 'Sesi tidak sesuai dengan event yang dipilih.');
        }

        $attendanceDate = $session?->date ?? $event->date ?? now()->toDateString();
        $attendanceTime = $data['scan_time'] ?? now()->format('H:i');
        $scanTime = Carbon::parse($attendanceDate.' '.$attendanceTime);

        $member = $this->memberApi->findById($data['member_id']);

        if (! $member) {
            return back()->with('error', 'Data member tidak ditemukan. Periksa kembali data jemaat.');
        }

        $query = Attendance::where('event_id', $event->id)
            ->where('member_id', $member['idjemaat']);

        if ($sessionId) {
            $query->where('event_session_id', $sessionId);
        } else {
            $query->whereNull('event_session_id');
        }

        if ($query->exists()) {
            return back()->with('info', $member['name'].' sudah tercatat absen untuk event/sesi ini.');
        }

        Attendance::create([
            'event_id' => $event->id,
            'event_session_id' => $sessionId,
            'member_id' => $member['idjemaat'],
            'scan_time' => $scanTime,
            'status' => $data['status'],
        ]);

        $statusLabel = $data['status'] === 'Late' ? 'Terlambat' : 'Hadir';

        return back()->with('success', 'Absensi manual dicatat untuk '.$member['name'].' ('.$statusLabel.', '.$scanTime->format('H:i').').');
    }

    public function showAttendanceMonitor(Request $request)
    {
        $events = Event::with('sessions')->orderBy('date', 'desc')->orderBy('time', 'desc')->get()
            ->filter(fn (Event $event) => $event->isAttendanceWindowOpen())
            ->values();

        $selectedEventId = $request->input('event_id', $events->first()?->id);

        // Event yang sudah lewat dari 3 jam tidak bisa dipilih (termasuk via URL lama)
        if ($selectedEventId && ! $events->firstWhere('id', $selectedEventId)) {
            return redirect()->route('attendance-monitor', $events->isNotEmpty() ? ['event_id' => $events->first()->id] : []);
        }

        $selectedSessionId = $request->input('event_session_id');
        $recentScans = collect();
        $totalScanned = 0;

        if ($selectedEventId) {
            $query = Attendance::where('event_id', $selectedEventId);

            if ($selectedSessionId) {
                $query->where('event_session_id', $selectedSessionId);
            } else {
                $query->whereNull('event_session_id');
            }

            $attendances = (clone $query)->orderBy('scan_time', 'desc')->get();
            $totalScanned = (clone $query)->count();
            $members = $this->memberApi->findMany($attendances->pluck('member_id')->unique());
            $selectedEvent = $events->firstWhere('id', $selectedEventId);
            $rolesByPair = $this->volunteerRolesByAttendance($attendances);

            $recentScans = $attendances->map(function (Attendance $attendance) use ($members, $selectedEvent, $rolesByPair) {
                $member = $members[(string) $attendance->member_id] ?? null;
                $session = $selectedEvent?->sessions->firstWhere('id', $attendance->event_session_id);
                $status = $this->attendanceStatus($selectedEvent, $session, $attendance->scan_time);
                $toleranceTime = $session?->attendance_start_time
                    ?? $session?->start_time
                    ?? $selectedEvent?->attendance_start_time
                    ?? $selectedEvent?->time;
                $toleranceDate = $session?->date ?? $selectedEvent?->date;
                $lateMinutes = 0;

                if ($status === 'Late' && $toleranceTime && $toleranceDate && $attendance->scan_time) {
                    $lateMinutes = max(1, (int) Carbon::parse($toleranceDate.' '.$toleranceTime)
                        ->diffInMinutes($attendance->scan_time));
                }

                $assignments = $rolesByPair->get($attendance->event_id.'|'.(string) $attendance->member_id) ?? collect();
                $categories = $assignments->pluck('role_category')
                    ->map(fn ($value) => trim((string) $value))
                    ->filter()
                    ->unique()
                    ->values();
                $roles = $assignments->pluck('role_name')
                    ->map(fn ($value) => trim((string) $value))
                    ->filter()
                    ->unique()
                    ->values();

                if ($roles->isEmpty()) {
                    $roleLabel = $categories->isNotEmpty() ? $categories->implode(', ') : null;
                } elseif ($categories->count() <= 1) {
                    $roleLabel = trim($roles->implode(', ').($categories->isNotEmpty() ? ' · '.$categories->first() : ''));
                } else {
                    $roleLabel = $assignments
                        ->map(fn (EventVolunteer $volunteer) => trim(trim((string) $volunteer->role_category).' · '.trim((string) $volunteer->role_name)))
                        ->filter()
                        ->unique()
                        ->implode(', ');
                }

                return [
                    'id' => $attendance->id,
                    'member_id' => (string) $attendance->member_id,
                    'name' => $member['name'] ?? 'Member #'.$attendance->member_id,
                    'foto_url' => $member['foto_url'] ?? null,
                    'role_label' => $roleLabel ?: null,
                    'scheduled_by_name' => $assignments->pluck('scheduled_by_name')->filter()->unique()->implode(', '),
                    'time' => $attendance->scan_time?->format('H:i:s'),
                    'check_out_time' => $attendance->check_out_time?->format('H:i:s'),
                    'status' => $status,
                    'late_minutes' => $lateMinutes,
                ];
            })->values();

            $totalVolunteer = EventVolunteer::where('event_id', $selectedEventId)
                ->distinct()
                ->count('member_id');
        }

        return Inertia::render('attendance-monitor/index', [
            'events' => $events,
            'recentScans' => $recentScans,
            'totalScanned' => $totalScanned,
            'totalVolunteer' => $totalVolunteer ?? 0,
            'filters' => [
                'event_id' => (string) $selectedEventId,
                'event_session_id' => (string) ($selectedSessionId ?? ''),
            ],
        ]);
    }

    public function showEventScan(Request $request, Event $event)
    {
        $event->load('sessions');

        return Inertia::render('my/scan/index', [
            'event' => $event,
            'qr_value' => route('attendance.scan-event', $event),
            'member_qr' => fn () => $this->memberQr($request),
        ]);
    }

    public function scanEventQr(Request $request, Event $event)
    {
        $request->validate([
            'scan_type' => 'nullable|in:check_in,check_out',
        ]);

        $user = $request->user();

        if (! $user->member_id) {
            return back()->with('error', 'Akun Anda belum terhubung dengan data jemaat. Silakan hubungi admin.');
        }

        $member = $this->memberApi->findByScan((string) $user->member_id);

        if (! $member) {
            return back()->with('error', 'Data member akun Anda tidak ditemukan. Silakan hubungi admin.');
        }

        $memberScan = (string) $member['idjemaat'];
        if (! empty($member['noaj'])) {
            $memberScan .= (string) $member['noaj'];
        }

        $verifiedMember = $this->memberApi->findByScan($memberScan);
        if (! $verifiedMember) {
            return back()->with('error', 'Kode member akun Anda tidak valid. Silakan hubungi admin.');
        }

        $memberId = (string) $verifiedMember['idjemaat'];

        $sessionId = $request->input('event_session_id');

        // Auto-match session by date if event is class_participant and session not specified
        if (! $sessionId && $event->attendance_type === 'class_participant') {
            $matchedSession = $event->sessions()->whereDate('date', now()->toDateString())->first();
            if ($matchedSession) {
                $sessionId = $matchedSession->id;
            }
        }

        $query = Attendance::where('event_id', $event->id)
            ->where('member_id', $memberId);

        if ($sessionId) {
            $query->where('event_session_id', $sessionId);
        } else {
            $query->whereNull('event_session_id');
        }

        $attendance = $query->first();
        $scanType = $request->input('scan_type', 'check_in');

        if ($scanType === 'check_out') {
            if (! $attendance) {
                return back()->with('error', 'Check-in belum tercatat untuk event/sesi ini.');
            }

            if ($attendance->check_out_time) {
                return back()->with('info', 'Anda sudah melakukan check-out untuk sesi ini.');
            }

            $attendance->update(['check_out_time' => now()]);

            return back()->with('success', 'Check-out berhasil dicatat.');
        }

        if ($attendance) {
            return back()->with('info', 'Anda sudah melakukan check-in untuk sesi ini.');
        }

        $session = $sessionId ? $event->sessions()->find($sessionId) : null;
        $scanTime = now();
        $status = $this->attendanceStatus($event, $session, $scanTime);

        Attendance::create([
            'event_id' => $event->id,
            'event_session_id' => $sessionId,
            'member_id' => $memberId,
            'scan_time' => $scanTime,
            'status' => $status,
        ]);

        $message = $status === 'Late' ? 'Absensi dicatat (Terlambat).' : 'Absensi berhasil dicatat!';

        return back()->with('success', $message);
    }

    public function scanMemberQr(Request $request)
    {
        $request->validate([
            'event_id' => 'required|exists:events,id',
            'event_session_id' => 'nullable|exists:event_sessions,id',
            'scan' => 'required|string',
            'scan_type' => 'nullable|in:check_in,check_out',
        ]);

        $scan = trim((string) $request->scan);
        $member = $this->memberApi->findByScan($scan);

        if (! $member) {
            return back()->with('error', 'QR Code tidak dikenali. Pastikan kartu/QR jemaat valid, atau masukkan ID jemaat/NIK secara manual. (Kode: '.$scan.')');
        }

        $sessionId = $request->input('event_session_id');
        $event = Event::find($request->event_id);

        $scanResult = fn (string $type, string $action, ?string $time, ?string $status): array => [
            'type' => $type,
            'action' => $action,
            'name' => $member['name'],
            'photo' => $member['foto_url'] ?? null,
            'status' => $status,
            'time' => $time,
            'event' => $event->title,
        ];

        if (! $sessionId && $event->attendance_type === 'class_participant') {
            $matchedSession = $event->sessions()->whereDate('date', now()->toDateString())->first();
            if ($matchedSession) {
                $sessionId = $matchedSession->id;
            }
        }

        $query = Attendance::where('event_id', $request->event_id)
            ->where('member_id', $member['idjemaat']);

        if ($sessionId) {
            $query->where('event_session_id', $sessionId);
        } else {
            $query->whereNull('event_session_id');
        }

        $attendance = $query->first();
        $scanType = $request->input('scan_type', 'check_in');

        if ($scanType === 'check_out') {
            if (! $attendance) {
                return back()->with('error', $member['name'].' belum tercatat check-in untuk sesi/event ini.');
            }

            if ($attendance->check_out_time) {
                return back()
                    ->with('info', $member['name'].' sudah tercatat check-out untuk sesi/event ini.')
                    ->with('scan_result', $scanResult('info', 'check_out', $attendance->check_out_time?->toIso8601String(), $attendance->status));
            }

            $checkOutTime = now();
            $attendance->update(['check_out_time' => $checkOutTime]);

            return back()
                ->with('success', 'Check-out berhasil dicatat untuk '.$member['name'])
                ->with('scan_result', $scanResult('success', 'check_out', $checkOutTime->toIso8601String(), $attendance->status));
        }

        if ($attendance) {
            return back()
                ->with('info', $member['name'].' sudah tercatat check-in untuk sesi/event ini.')
                ->with('scan_result', $scanResult('info', 'check_in', $attendance->scan_time?->toIso8601String(), $attendance->status));
        }

        $session = $sessionId ? $event->sessions()->find($sessionId) : null;
        $scanTime = now();
        $status = $this->attendanceStatus($event, $session, $scanTime);

        Attendance::create([
            'event_id' => $request->event_id,
            'event_session_id' => $sessionId,
            'member_id' => $member['idjemaat'],
            'scan_time' => $scanTime,
            'status' => $status,
        ]);

        $message = $status === 'Late'
            ? 'Absensi berhasil dicatat untuk '.$member['name'].' (Terlambat).'
            : 'Kehadiran berhasil dicatat untuk '.$member['name'];

        return back()
            ->with('success', $message)
            ->with('scan_result', $scanResult('success', 'check_in', $scanTime->toIso8601String(), $status));
    }
}
