# Kontrak Mobile API

Dokumen ini adalah sumber kebenaran untuk client native. Backend Laravel saat ini terutama menggunakan route web + Inertia. Route web tidak otomatis menjadi REST API.

## Status Saat Ini

| Area | Status | Catatan |
| --- | --- | --- |
| `routes/api.php` | Tersedia | Endpoint event list dan detail tersedia pada `/api/mobile/v1/events`. |
| Token API | READY | Login native mengeluarkan Bearer token yang disimpan pada `users.api_token`. |
| Login native | READY | `POST /api/mobile/v1/auth/login` menerima email, nomor telepon, atau `member_id`. |
| Self check-in | Tersedia sebagai route web | `POST /attendance/{event}/scan-event`, membutuhkan session cookie dan mengembalikan redirect/flash. |
| Admin scan kartu | Tersedia sebagai route web | `POST /attendance/scan-member`, membutuhkan session admin dan mengembalikan redirect/flash. |

Fitur user yang tersedia melalui web belum otomatis menjadi REST API native. Client React Native hanya boleh memakai endpoint yang berstatus `READY`; endpoint web di bawah adalah referensi alur, bukan kontrak native.

Status `READY` di bawah berarti kontrak native sudah disepakati dan endpoint sudah dibuat. Sampai endpoint tersebut ada, AI tidak boleh memanggilnya dari aplikasi mobile.

## Data Domain

- `User` adalah akun lokal Laravel.
- `member_id` menghubungkan user dengan `idjemaat` dari sistem member eksternal.
- `Event` memiliki tanggal, waktu, lokasi, kategori, tipe absensi, dan dapat memiliki beberapa sesi.
- `Attendance` menyimpan `event_id`, optional `event_session_id`, `member_id`, `scan_time`, `check_out_time`, dan status `Present` atau `Late`.
- Data member eksternal bersifat read-only. Mobile tidak boleh membuat atau mengubah data member secara langsung.

## Target Endpoint Native

Endpoint berikut adalah target kontrak. Tambahkan route/controller/request test di backend sebelum memberi status `READY`.

### Auth

`POST /api/mobile/v1/auth/check-identity` — **READY**. Kirim `{"login":"nama@example.com"}` atau nomor HP saat kolom selesai diisi. Respons 200 berisi `{"data":{"exists":true}}` atau `false` berdasarkan kecocokan email/telepon di tabel pengguna. Format tidak valid menghasilkan 422. Batas 6 permintaan per menit per IP menghasilkan 429 jika terlampaui.

`POST /api/mobile/v1/auth/login`

Request:

```json
{
  "login": "email-atau-nomor-telepon",
  "password": "secret"
}
```

Response `200`:

```json
{
  "data": {
    "user": {
      "id": 1,
      "name": "Nama Member",
      "email": "member@example.com",
      "phone": "081234567890",
      "member_id": "1234567890",
      "role": "jemaat"
    },
    "token": "opaque-token",
    "token_type": "Bearer"
  }
}
```

`POST /api/mobile/v1/auth/logout` - `READY` setelah token API tersedia.

`GET /api/mobile/v1/me` - `READY` setelah token API tersedia. Mengembalikan user yang sedang login dan status `member_id`.

### Events

`GET /api/mobile/v1/events?from=YYYY-MM-DD&to=YYYY-MM-DD&page=1` - **READY** setelah login dengan Bearer token.

Response yang disarankan:

```json
{
  "data": [
    {
      "id": 1,
      "title": "Sunday Service",
      "date": "2026-08-30",
      "time": "09:00:00",
      "location": "Main Hall",
      "address": "Alamat",
      "category": "Ibadah",
      "attendance_type": "volunteer",
      "total_sessions": 1,
      "sessions": []
    }
  ],
  "meta": { "current_page": 1, "last_page": 1, "per_page": 20, "total": 1 }
}
```

`GET /api/mobile/v1/events/{event}` - **READY**, detail event termasuk sessions yang boleh dipilih.

### Attendance

`POST /api/mobile/v1/events/{event}/attendance`

Headers:

```text
Authorization: Bearer <token>
Accept: application/json
Content-Type: application/json
Idempotency-Key: <unique-request-id>
```

Request:

```json
{
  "event_session_id": 12,
  "scan_type": "check_in"
}
```

`scan_type` hanya boleh `check_in` atau `check_out`. Untuk self check-in, backend mengambil `member_id` dari token, bukan dari body mobile.

Response sukses `201` untuk check-in baru:

```json
{
  "message": "Absensi berhasil dicatat.",
  "data": {
    "id": 100,
    "event_id": 1,
    "event_session_id": 12,
    "member_id": "1234567890",
    "scan_time": "2026-08-30T09:02:00+07:00",
    "check_out_time": null,
    "status": "Present"
  }
}
```

Check-in duplikat harus mengembalikan `409` dengan kode `already_checked_in`. Check-out tanpa check-in harus `422` dengan kode `check_in_required`. User tanpa `member_id` harus `422` dengan kode `member_not_linked`.

`GET /api/mobile/v1/me/attendances?from=YYYY-MM-DD&to=YYYY-MM-DD&page=1` - riwayat absensi user yang sedang login.

### Jadwal User dan Rundown

Target endpoint native:

- `GET /api/mobile/v1/me/schedules` - **READY**. Mengembalikan daftar jadwal pelayanan user beserta `assignment_id` dan `scheduled_by_name` (nama penjadwal saat penugasan dibuat, nullable untuk jadwal lama).
- `POST /api/mobile/v1/me/schedules/{eventVolunteer}/accept` - **READY**. Mengubah status jadwal menjadi `accepted` untuk user yang memiliki assignment tersebut.
- `POST /api/mobile/v1/me/schedules/{eventVolunteer}/decline` - **READY**. Wajib mengirim alasan sebelum status diubah menjadi `declined`; backend menyimpan `response_reason`.

Request decline:

```json
{
  "reason": "Saya sedang sakit dan tidak bisa hadir."
}
```

`reason` wajib berupa string sepanjang 5-1000 karakter. Request tanpa alasan atau dengan alasan yang terlalu pendek mengembalikan `422` dan tidak mengubah status jadwal.
- `GET /api/mobile/v1/events/{event}/rundown` - seluruh segment dan item rundown beserta detail lagu/arrangement.
- `GET /api/mobile/v1/events/{event}/live-rundown` - live session, item aktif, `item_started_at`, `duration_seconds`, dan server time.

Contoh response jadwal:

```json
{
  "data": [
    {
      "assignment_id": 12,
      "event_id": 4,
      "response_status": "pending",
      "response_reason": null,
      "responded_at": null,
      "id": 4,
      "title": "Sunday Service",
      "date": "2026-09-10",
      "time": "09:00:00",
      "location": "Main Hall",
      "address": "Jl. Merdeka 1",
      "category": "Volunteer",
      "attendance_type": "volunteer",
      "total_sessions": 1,
      "sessions": []
    }
  ]
}
```

Contoh response aksi jadwal:

```json
{
  "message": "Jadwal pelayanan berhasil diterima.",
  "data": {
    "assignment_id": 12,
    "event_id": 4,
    "response_status": "accepted",
    "response_reason": null,
    "responded_at": "2026-08-29T10:00:00+00:00"
  }
}
```

Aturan data:

- Halaman jadwal user menampilkan seluruh jadwal, termasuk yang sudah lewat.
- Dashboard `upcoming` hanya menampilkan maksimal tiga event yang belum lewat dan ditugaskan kepada user.
- Item live harus menyediakan `current_segment_index`, `current_item_index`, `item_started_at`, dan `duration_seconds`.
- Detail lagu dapat berisi `arrangement_name`, `keys`, `bpm`, `time_signature`, `song_flow`, `lyrics`, dan `video_url`.
- Perubahan item operator dapat dipantau dengan polling, SSE, atau WebSocket. Web memakai polling lima detik sebagai fallback.

### Notifikasi User

`POST /api/mobile/v1/me/push-token` - menyimpan token push perangkat yang sedang login. Token FCM native dan Expo disimpan terpisah.

Request:

```json
{
  "token": "ExponentPushToken[xxx]",
  "token_type": "expo"
}
```

Untuk aplikasi React Native native yang memakai Firebase Cloud Messaging, kirim:

```json
{
  "token": "fcm-device-token",
  "token_type": "fcm"
}
```

`token_type` bernilai `expo` atau `fcm`, dan default-nya `expo` untuk kompatibilitas client lama. Backend menyimpan token FCM pada `users.fcm_token` dan token Expo pada `users.expo_push_token`; token tidak dikembalikan dalam response. Response sukses menyertakan `data.token_type` dan `data.registered: true`.

Untuk notifikasi kategori `schedule_pending`, response selalu menyertakan `assignment_id`, `event_id`, dan `response_status`. Penugasan baru menggunakan `response_status: "pending"`:

```json
{
  "category": "schedule_pending",
  "assignment_id": 12,
  "event_id": 4,
  "response_status": "pending"
}
```

Target endpoint native:

- `GET /api/mobile/v1/me/notifications` - jumlah dan daftar notifikasi user.
- `POST /api/mobile/v1/me/notifications/{notification}/read` - membaca satu notifikasi.
- `POST /api/mobile/v1/me/notifications/read-all` - membaca seluruh notifikasi yang diizinkan.

Semua endpoint notifikasi di atas berstatus **READY** dan menggunakan Bearer token. Push notification menggunakan Expo Push API setelah mobile mendaftarkan `ExponentPushToken`. Notifikasi jadwal yang sudah dibaca tetap muncul dengan `is_read: true`, sedangkan `response_status` tetap menunjukkan `pending`, `accepted`, atau `declined`.

Kategori minimum adalah `schedule_pending` dan `event_message`. Badge dihitung dari status server: jika ada dua notifikasi, membuka satu mengubah total menjadi satu, dan membuka semuanya mengubah total menjadi nol.

### Pesan Event

- `GET /api/mobile/v1/me/messages` - daftar pesan lengkap untuk event yang menugaskan user sebagai volunteer.
- `GET /api/mobile/v1/me/messages/{eventMessage}` - detail pesan lengkap.
- `POST /api/mobile/v1/me/messages/{eventMessage}/read` - menandai pesan sebagai sudah dibaca.

Request wajib mengirim `Authorization: Bearer <token>` dan `Accept: application/json`.

`title` adalah topik/percakapan. Satu topik dapat berisi lebih dari satu pesan, sehingga mobile sebaiknya mengelompokkan pesan berdasarkan `event_id` + `title` (case-insensitive) dan mengurutkan `created_at` menaik di dalam thread. Setiap pesan membawa `sender_name`, `body`, dan `created_at` (waktu pengiriman).

Response `200`:

```json
{
  "data": [
    {
      "id": 15,
      "event_id": 59,
      "event_title": "Sunday Service 1&2",
      "title": "Persiapan Pelayanan Minggu",
      "body": "Update: soundcheck dipindah ke pukul 06.30.",
      "sender_name": "QA Admin Pesan",
      "attachment": null,
      "is_read": false,
      "created_at": "2026-11-10T14:52:47+07:00"
    }
  ],
  "meta": {
    "current_page": 1,
    "last_page": 1,
    "per_page": 20,
    "total": 1
  }
}
```

`sender_name` selalu berupa string; pesan lama tanpa pengirim mengembalikan `"Admin"`. `created_at` memakai format ISO 8601 dan boleh `null` hanya untuk data lama yang tidak memiliki timestamp.

Notifikasi dengan kategori `event_message` juga menyertakan `sender_name` di samping `title`, `description`, `body`, dan `created_at`, sehingga layar notifikasi mobile dapat menampilkan pengirim tanpa request tambahan.

### Avatar User

`GET /api/mobile/v1/me` sebaiknya menyediakan field `avatar` nullable. Client memakai foto jika tersedia dan fallback ke inisial jika kosong/gagal. Mobile tidak boleh memanggil service member eksternal langsung atau menyimpan API key server.

## Error Format

Semua endpoint native harus mengembalikan JSON konsisten:

```json
{
  "message": "Penjelasan untuk user atau logika UI.",
  "code": "validation_error",
  "errors": {
    "event_session_id": ["Sesi tidak valid."]
  }
}
```

Kode minimum:

| HTTP | Code | Arti |
| --- | --- | --- |
| 401 | `unauthenticated` | Token tidak ada atau tidak valid. |
| 403 | `forbidden` | User tidak memiliki akses. |
| 404 | `not_found` | Event atau sesi tidak ditemukan. |
| 409 | `already_checked_in` | Absensi check-in sudah ada. |
| 422 | `validation_error` / domain code | Input atau kondisi bisnis tidak valid. |
| 429 | `too_many_requests` | Terlalu banyak request. |
| 5xx | `server_error` | Kesalahan server; jangan tampilkan detail internal. |

## Aturan Keamanan

- Gunakan Laravel Sanctum token atau mekanisme token resmi lain untuk client native.
- Jangan gunakan `MYESC_MEMBER_API_KEY` pada mobile.
- Validasi role dan kepemilikan data di server.
- Rate-limit login dan absensi.
- Gunakan HTTPS pada production.
- Jangan menaruh password, token, atau response sensitif di log.
- Backend tetap melakukan pengecekan member melalui `MemberApiService`.

## Mapping Route Web Lama

Route berikut berguna untuk memahami alur lama, tetapi bukan kontrak REST native:

| Route | Pemilik | Perilaku |
| --- | --- | --- |
| `GET /my/scan` | user login | Merender halaman Inertia scanner. |
| `POST /attendance/{event}/scan-event` | user login | Self check-in/check-out, redirect dengan flash message. |
| `GET /scan-qr` | admin | Merender scanner kartu admin. |
| `POST /attendance/scan-member` | admin | Scan kartu/NIK, redirect dengan flash message. |
| `GET /events` | user login | Merender dashboard event Inertia, bukan JSON API. |
| `GET /my/events` | user login | Merender seluruh pelayanan user, termasuk jadwal yang sudah lewat, bukan JSON API. |
| `GET /my/events/{event}/live-rundown` | user login | Merender presentasi live rundown, bukan JSON API. |
| `POST /notifications/schedules/read` | user/jemaat | Menyimpan jadwal pending yang sudah dibuka pada session web. |
| `POST /notifications/messages/read` | user/jemaat | Menandai pesan event user melalui `EventMessageRead`. |

### Panduan UI Native

- Bottom navigation mobile: Beranda, Event, Absensi di tengah, Riwayat, Profil.
- Tombol Absensi harus lebih menonjol dan konten diberi padding safe-area agar tidak tertutup.
- Modal rundown: timer tetap di header, daftar item dapat di-scroll, item aktif diberi highlight.
- Timer item berformat `MM:SS`; overtime menggunakan warna merah dan awalan `-`.
- Screen Wake Lock adalah kemampuan opsional perangkat dan harus memiliki fallback.

## Checklist Menambah Endpoint

1. Tambahkan route di `routes/api.php` dengan prefix `/api/mobile/v1`.
2. Gunakan middleware token API dan middleware role yang sesuai.
3. Buat Form Request untuk validasi.
4. Kembalikan JSON Resource atau response JSON yang konsisten.
5. Gunakan transaction dan idempotency untuk mutasi absensi.
6. Tambahkan Feature Test untuk sukses, unauthorized, invalid input, duplicate, dan member belum terhubung.
7. Ubah status endpoint dari target menjadi `READY` setelah test lulus.
8. Update tipe response dan service pada client mobile.
