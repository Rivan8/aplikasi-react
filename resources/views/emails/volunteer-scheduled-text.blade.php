Halo {{ $name }},

Anda mendapat jadwal pelayanan baru. Berikut detailnya:

Event   : {{ $eventTitle }}
Peran   : {{ $roleName }}
@if(!empty($schedulerName))
Dijadwalkan oleh {{ $schedulerName }}
@endif
Tanggal : {{ $eventDate }}
Waktu   : {{ $eventTime }}
Lokasi  : {{ $eventLocation }}

Wajib hadir dan melakukan absen kehadiran sebelum pukul : {{ $attendanceTime }}
Doa Persiapan pukul : {{ $attendanceTime }}

Buka jadwal Anda di {{ $actionUrl }}
Silakan terima atau tolak penugasan ini melalui halaman Event Saya.

Email ini dikirim otomatis oleh ESC Planning Center. Mohon tidak membalas email ini.
