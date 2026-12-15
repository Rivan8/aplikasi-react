# PRD Attendance Pro

**Acuan produk per 15 Desember 2026.** Dokumen ini menggambarkan kemampuan yang terlihat pada kode di repositori, struktur yang menjalankannya, dan kriteria untuk memeriksa perilaku utama. Status layanan produksi, keberhasilan pengiriman notifikasi, dan hasil pengujian pada perangkat fisik memerlukan verifikasi lingkungan tersendiri.

## 1. Tujuan produk

Attendance Pro membantu tim gereja menyiapkan ibadah, kegiatan, dan kelas, menjalankannya pada hari acara, lalu merekap kehadiran. Event menjadi penghubung antara tim pelayanan, peserta kelas, susunan acara (*rundown*), pesan, dan catatan absensi.

| Kebutuhan pengguna | Hasil yang dapat diamati |
| --- | --- |
| Admin perlu tahu siapa yang akan melayani dan posisi mana yang masih kosong. | Template posisi kategori, penugasan per event, dan respons volunteer tersedia sebelum acara. |
| Volunteer perlu mengetahui kapan, di mana, dan dengan siapa ia bertugas. | Jadwal pribadi memuat detail event dan tim. Volunteer dapat merespons penugasan dan membaca pesan acara. |
| Operator perlu mengikuti urutan pelayanan. | Rundown memuat segmen, item, durasi rencana, serta lagu. Operator dapat berpindah item dan merekam waktu aktual. |
| Petugas perlu mencatat siapa yang benar-benar datang. | Scan atau input manual menghasilkan riwayat per anggota, event, dan sesi. Admin dapat meninjau keterlambatan dan mengekspor hasil. |

Dashboard menyajikan ukuran operasional seperti jumlah event aktif, posisi kosong, dan check-in hari ini. Persentase kehadiran harian dihitung dari jumlah check-in hari ini dibagi total target peserta event hari ini, lalu dibulatkan. Jika target nol, hasilnya nol. Angka ini menghitung catatan absensi, sehingga satu anggota yang hadir di beberapa sesi dapat berkontribusi lebih dari sekali.

## 2. Pengguna dan batas akses

| Pengguna | Kebutuhan dan kewenangan |
| --- | --- |
| Tamu | Membuka halaman sambutan, masuk, mendaftar, atau meminta pengaturan ulang kata sandi. |
| Anggota dengan role sistem `user` | Mengelola akun dan membaca artikel terbit. Akun yang terhubung melalui `member_id` dapat mengakses jadwal pribadi, merespons tugas miliknya, melakukan absensi mandiri, dan melihat riwayat pribadi. |
| Volunteer | Anggota yang mendapat posisi pada event tertentu. Penugasan menentukan tim, pesan, dan detail event pribadi yang relevan. Satu anggota dapat mengisi beberapa posisi. |
| Koordinator departemen | Pengguna yang mendapat hak penjadwalan untuk satu atau beberapa departemen dapat membuka pengelolaan jadwal dan mengisi posisi yang diizinkan template kategori event. |
| Admin | Mengelola data operasional, artikel, jadwal, peserta, absensi, laporan, dan live event. Dapat membuka pengelolaan hak akses dan menambah entri katalog role. |
| Superadmin | Memiliki kemampuan admin serta dapat menetapkan role pengguna, posisi kategori, dan hak penjadwalan departemen. Sistem menjaga agar minimal satu superadmin tetap tersedia. |

Role sistem (`user`, `admin`, `superadmin`), entri katalog role, posisi pelayanan dalam kategori, dan izin penjadwalan departemen memiliki fungsi berbeda. Sebagai contoh, menjadi pemain musik dalam suatu event memberi akses ke tugas pribadi. Untuk menyusun jadwal pemain lain, pengguna memerlukan izin penjadwalan departemen. Lihat [aturan hak akses](docs/hak-akses.md) dan [implementasi pengaturan role](app/Http/Controllers/SettingsController.php).

## 3. Alur operasional

1. **Siapkan data dasar.** Admin membuat departemen dan kategori, menyusun posisi pelayanan per kategori, serta mengaitkan status dan departemen dengan identitas jemaat dari MyESC.
2. **Rencanakan event.** Admin memilih kategori dan tipe absensi, menetapkan waktu, lokasi, dan target kehadiran, lalu menyiapkan sesi kelas atau tim pelayanan. Jadwal latihan dan kegiatan tambahan dapat disimpan bersama event.
3. **Isi posisi dan konfirmasi.** Admin atau koordinator mengisi posisi yang tersedia. Volunteer menerima pemberitahuan, lalu menerima tugas atau menolaknya dengan alasan. Admin dapat menunjuk pengganti. Penugasan pengganti kembali menunggu respons.
4. **Jalankan acara.** Petugas memilih event dan sesi untuk absensi. Pada saat yang sama, operator dapat menjalankan rundown. Penerimaan jadwal mencatat kesediaan bertugas. Kedatangan aktual dicatat melalui absensi.
5. **Rekap.** Anggota memeriksa riwayat pribadi. Admin membandingkan jadwal, kehadiran, keterlambatan, dan waktu pelaksanaan rundown melalui monitor serta laporan.

## 4. Kebutuhan fungsional dan titik masuk

| Modul | Perilaku produk | Titik masuk web |
| --- | --- | --- |
| Akun dan preferensi | Login web memeriksa akun lokal, kemudian dapat menggunakan autentikasi MyESC dan menyinkronkan akun lokal. Fortify menyediakan registrasi, pemulihan kata sandi, dan 2FA. Pengaturan mencakup profil, penghapusan akun, kata sandi, dan tampilan. | `/login`, `/register`, `/settings/profile`, `/settings/security`, `/settings/appearance` |
| Dashboard | Menampilkan ringkasan kehadiran, kesiapan posisi, artikel terbit, dan hingga tiga event mendatang yang relevan. Admin melihat penugasan lintas event. Pengguna dengan identitas anggota melihat tugas, tim, serta pesan event terkait. | `/dashboard` |
| Anggota dan departemen | Cari anggota, urutkan menurut nama atau departemen, lalu perbarui status atau departemen lokal. Pengelola dapat menambah, mengubah, menghapus, dan mengatur urutan departemen untuk penjadwalan. | `/anggota`, `/departments`, `/event-scheduling` |
| Grup, kategori, dan posisi | Kelompokkan kategori event, susun kebutuhan posisi per departemen, dan duplikasi kategori untuk memakai kembali template. | `/categories`, `/event-groups` |
| Event dan kalender | Buat, ubah, atau hapus event. Simpan judul, tanggal, jam, batas waktu absensi, lokasi, alamat, kategori, target, gambar opsional, jadwal latihan, dan jadwal tambahan. Kalender menyediakan pandangan lintas event. | `/events`, `/event-calendar` |
| Kelas dan peserta | Tipe `class_participant` mendukung beberapa sesi. Admin mendaftarkan anggota, menghapus pendaftaran, atau mengubah status menjadi `registered`, `active`, `passed`, atau `dropped`. | Pengelolaan peserta di `/events` |
| Jadwal pelayanan | Tipe default event adalah `volunteer`. Posisi mengikuti template kategori. Simpan anggota, posisi, departemen, respons, dan konfirmasi pelayanan. Akses koordinator dibatasi pada posisi departemennya. | `/event-scheduling`, `/my/events`, `/my/events/{event}`, dashboard |
| Materi musik | Kelola lagu dan beberapa aransemen per lagu. Aransemen memuat antara lain nada dasar, tempo, birama, alur lagu, lirik, tautan video, audio, dan PDF. Item rundown dapat memilih aransemen tertentu. | `/songs`, `/arrangements/{arrangement}/pdf` |
| Rundown dan pelaksanaan | Susun segmen menurut fase dan urutan, lalu tambahkan item serta durasi. Operator memulai acara, maju, mundur, atau menyelesaikannya. Time keeper menampilkan progres. Laporan rundown tersedia di web dan PDF. | `/live-events`, `/live-events/time-keeper`, `/my/events/{event}/live-rundown`, `/events/{event}/rundown-report` |
| Absensi dan monitor | Petugas memindai kartu anggota untuk event terpilih. Anggota memindai QR event untuk dirinya sendiri. Alur scan mendukung check-in dan check-out. Petugas juga dapat mencatat kehadiran manual serta memantau hasil scan. | `/scan-qr`, `/my/scan`, `/manual-attendance`, `/attendance-monitor` |
| Riwayat dan ekspor | Anggota melihat riwayatnya. Admin meninjau log dan rekap detail, termasuk kehadiran per tanggal, departemen, peran pelayanan, dan keterlambatan. Kedua laporan admin mendukung PDF dan Excel. | `/my/attendance-history`, `/attendance-history`, `/attendance-history/detail` |
| Pesan event | Admin mengirim judul, isi, dan lampiran opsional kepada volunteer event. Pesan menyimpan pengirim dan status baca per pengguna. Notifikasi jadwal dan pesan juga tersedia melalui API mobile. | `/event-messages`, dashboard |
| Artikel | Admin menulis, mengedit, menerbitkan, atau menghapus artikel. Anggota membaca artikel terbit dari daftar, halaman detail, dan dashboard. | `/articles`, `/articles/{article}` |
| Administrasi akses | Kelola katalog role, penetapan role global, penugasan posisi kategori, dan akses penjadwalan per departemen. | `/settings/roles` |

Rincian operasi HTTP dan middleware tersedia di [rute web](routes/web.php), [rute pengaturan](routes/settings.php), dan [rute API](routes/api.php). Langkah penggunaan antarmuka dijelaskan di [panduan pengguna](docs/panduan-pengguna.md).

## 5. Aturan bisnis dan kriteria penerimaan

| Skenario yang diperiksa | Hasil yang diharapkan dari implementasi |
| --- | --- |
| Koordinator menyimpan perubahan jadwal | Server memeriksa pasangan departemen dan posisi terhadap template kategori dan batas jumlah slot. Penugasan departemen lain tetap tersimpan. |
| Volunteer menolak penugasan dari dashboard | Penugasan harus milik anggota yang masuk. Alasan sepanjang 5–1.000 karakter tersimpan bersama status dan waktu respons. |
| Admin mendaftarkan peserta yang sama dua kali melalui aksi pendaftaran kelas | Pendaftaran kedua untuk event yang sama menghasilkan pemberitahuan bahwa anggota sudah terdaftar. |
| Anggota melakukan scan mandiri melalui web | Akun harus terhubung ke anggota yang dapat dikenali MyESC. Untuk kelas tanpa pilihan sesi eksplisit, sistem mencari sesi event pada tanggal berjalan. |
| Anggota memindai ulang QR secara berurutan | Pemeriksaan menggunakan event, anggota, dan sesi. Check-in kedua memberikan informasi bahwa kehadiran sudah tercatat. Check-out membutuhkan check-in sebelumnya dan menyimpan waktu keluar pada catatan tersebut. |
| Petugas memeriksa status keterlambatan pada alur scan web | Waktu acuan dipilih berurutan dari batas absensi sesi, jam mulai sesi, batas absensi event, lalu jam event. Scan tepat pada batas berstatus `Present`. Sesudah batas berstatus `Late`. |
| Operator menyelesaikan rundown | Sesi live menyimpan progres. Riwayat pelaksanaan segmen dan item menyediakan waktu aktual untuk dibandingkan dengan rencana. |
| Pengguna biasa mencoba membuka artikel draf di web | Draf disembunyikan dari daftar pengguna dan permintaan detail menghasilkan 404. Admin dapat membukanya untuk pengelolaan. |
| Dua volunteer membaca pesan yang sama | Tanda baca disimpan per pasangan pesan dan pengguna, sehingga satu pembaca tidak mengubah status pembaca lain. |

## 6. Arsitektur dan kontrak antarkomponen

**Web.** Browser mengakses rute Laravel. Middleware memeriksa sesi dan hak akses. Controller atau handler langsung di `routes/web.php` mengambil data melalui Eloquent dan layanan anggota, kemudian mengirim nama halaman dan props melalui Inertia v3. React 19 dan TypeScript merender halaman. Vite 8 membangun aset, Tailwind CSS 4 dan komponen Radix membentuk antarmuka. Dashboard dan sebagian manajemen anggota ditangani langsung oleh rute web.

**Mobile.** Laravel juga melayani JSON pada `/api/mobile/v1`. Login dan pemeriksaan identitas dapat diakses sebelum autentikasi. Endpoint lainnya menggunakan Bearer token dengan middleware `auth.mobile`. Direktori `mobile/` berisi layanan TypeScript, tipe data, dan panduan integrasi. Kode layar serta proyek build aplikasi native lengkap berada di luar cakupan isi direktori tersebut.

| Kelompok API mobile | Operasi yang tersedia |
| --- | --- |
| Akun dan perangkat | Login, cek identitas, logout, ambil profil sendiri, daftarkan token push. |
| Event | Daftar dan detail, absensi per event, rundown rencana, dan rundown live. |
| Aktivitas pribadi | Jadwal saya, terima/tolak tugas, dan riwayat kehadiran saya. |
| Komunikasi | Daftar/detail artikel, daftar/detail pesan, tandai pesan dibaca, serta daftar notifikasi dan penandaan baca satu atau semua. |

**Integrasi anggota.** MySQL menyimpan akun dan transaksi operasional. Jalur login, pencarian, daftar anggota, dan pemindaian memakai HTTP melalui `MemberApiService`. Layanan ini menormalisasi identitas, melakukan pencarian massal, dan memanfaatkan cache. Perubahan status atau departemen jemaat ditulis ke metadata lokal. Panduan awal menyebut model `ExternalMember` dan akses langsung ke tabel jemaat. Untuk menelusuri alur yang dipakai kode saat ini, mulai dari [layanan anggota](app/Services/MemberApiService.php) dan [penyedia autentikasi web](app/Providers/FortifyServiceProvider.php).

**Pengiriman dan berkas.** Notifikasi jadwal dan pesan memakai email sesuai alamat penerima serta push sesuai token perangkat. FCM diprioritaskan jika token FCM tersedia, dengan Expo sebagai pilihan saat hanya ada token Expo. Worker memproses pekerjaan antrean, termasuk pemeriksaan tanda terima Expo. Disk penyimpanan menampung unggahan seperti gambar dan lampiran. Dompdf dan Laravel Excel membentuk berkas laporan. Rute `/.well-known/` menyediakan asosiasi tautan Android dan iOS sesuai konfigurasi aplikasi.

## 7. Model data dan hubungan

| Domain | Tabel utama | Hubungan penting |
| --- | --- | --- |
| Identitas dan akses | `users`, `roles`, `user_category_roles`, `user_department_accesses` | Akun menyimpan role sistem dan referensi katalog. Tabel penghubung memetakan pengguna ke posisi kategori dan departemen yang boleh dijadwalkan. |
| Keanggotaan | `member_details`, `member_statuses`, `departments` | `member_id` menjembatani identitas eksternal dengan akun, metadata, penugasan, peserta, dan absensi lokal. Status dan departemen menjadi referensi metadata. |
| Template | `event_groups`, `categories`, `category_roles` | Kategori memiliki grup dan daftar posisi yang terkait departemen. Event menyimpan nama kategori pada kolom `category`. |
| Perencanaan | `events`, `event_sessions`, `event_participants`, `event_volunteers` | Satu event memiliki banyak sesi, peserta, dan slot penugasan. Jadwal latihan dan jadwal lain disimpan pada event. Respons tugas melekat pada penugasan. |
| Kehadiran | `attendances` | Setiap catatan menghubungkan anggota ke event dan opsional ke sesi, dengan waktu masuk, status, dan waktu keluar. Pendaftaran kelas dan penugasan pelayanan tersimpan terpisah dari kehadiran aktual. |
| Musik dan rundown | `songs`, `song_arrangements`, `event_rundown_segments`, `event_rundown_items` | Event memiliki segmen berurutan. Setiap segmen memiliki item yang dapat merujuk lagu dan aransemen. |
| Eksekusi | `event_live_sessions`, `event_rundown_segment_runs`, `event_rundown_item_runs` | Sesi live melacak posisi aktif. Catatan pelaksanaan menyimpan waktu aktual per segmen dan item. |
| Informasi | `articles`, `event_messages`, `event_message_reads` | Artikel memiliki status publikasi. Pesan memiliki event, pengirim, lampiran opsional, dan rekaman baca per akun. |
| Infrastruktur | Tabel sesi akun, reset kata sandi, cache, dan antrean Laravel | Mendukung sesi login, pemulihan akun, cache, serta pekerjaan latar belakang sesuai driver lingkungan. |

Definisi kolom, kunci, dan evolusi skema dapat ditelusuri melalui [migrasi](database/migrations) dan [model Eloquent](app/Models).

## 8. Peta repositori

| Lokasi | Tanggung jawab dan isi |
| --- | --- |
| `routes/` | `web.php` untuk web dan alur operasional, `settings.php` untuk akun, `api.php` untuk mobile, `console.php` untuk perintah Artisan. |
| `app/Http/` | Controller operasional, controller khusus `Api/` dan `Settings/`, middleware sesi/role/token/Inertia, serta request validasi pengaturan. |
| `app/Models/`, `app/Services/` | Entitas dan relasi Eloquent, integrasi MyESC, dan klien Firebase Messaging. |
| `app/Actions/Fortify/`, `app/Concerns/`, `app/Providers/` | Pembuatan akun, reset kata sandi, aturan validasi bersama, konfigurasi autentikasi dan bootstrap layanan. |
| `app/Notifications/`, `app/Jobs/`, `app/Exports/` | Pesan jadwal dan event, kanal FCM/Expo, pemeriksaan receipt, serta pembentukan ekspor absensi. |
| `bootstrap/`, `config/` | Registrasi rute, middleware, provider, endpoint kesehatan `/up`, serta konfigurasi database, layanan, antrean, penyimpanan, dan autentikasi. |
| `database/` | Migrasi, factory pengguna, dan seeder untuk anggota, role, serta lagu. |
| `resources/js/pages/` | Halaman Inertia dikelompokkan menurut fitur pada bagian 4. `my/` memuat halaman pribadi, `auth/` dan `settings/` memuat alur akun. |
| `resources/js/app.tsx`, `components/`, `layouts/`, `hooks/`, `lib/`, `types/` di bawah `resources/js/` | Titik masuk React, navigasi dan komponen UI, kerangka halaman, perilaku bersama, utilitas, serta kontrak TypeScript. `actions/`, `routes/`, dan `wayfinder/` mendukung pemanggilan rute dari frontend. |
| `resources/css/`, `resources/views/` | Gaya aplikasi, shell Blade untuk Inertia, template email, dan tampilan ekspor PDF. |
| `mobile/` | Layanan dan tipe untuk artikel, pesan, notifikasi, serta jadwal. Kontrak server dapat diperiksa di [rute mobile](routes/api.php). |
| `public/`, `storage/` | Titik masuk HTTP, ikon, gambar, hasil build, akses berkas publik, serta penyimpanan Laravel untuk berkas dan log runtime. |
| `tests/`, `.github/workflows/` | Pengujian Pest tingkat fitur dan unit, serta workflow pemeriksaan lint dan tes. |
| `docs/`, `PROJECT_MAP.md`, `AGENTS.md` | Panduan pengguna, hak akses, kontrak mobile, peta proyek, dan konvensi pengembangan. |
| Root dan direktori pendukung | `artisan`, manifest dan lockfile Composer/npm/pnpm, konfigurasi Vite, TypeScript, ESLint, Prettier, Pint, dan PHPUnit. Root juga memuat berkas SQL, catatan implementasi, dan `scratch/`. Dependensi lokal berada di `vendor/` dan `node_modules/`. |

## 9. Operasi dan verifikasi

| Keperluan | Perintah atau sumber |
| --- | --- |
| Menyiapkan lingkungan pengembangan baru | `composer setup` memasang dependensi, menyiapkan environment dan app key, menjalankan migrasi pada database terkonfigurasi, menautkan storage, lalu membangun frontend. |
| Menjalankan aplikasi lokal | `composer dev` menjalankan server web pada port 8000, listener antrean, dan Vite. |
| Membangun aset | `npm run build` menghasilkan build produksi. |
| Memeriksa perubahan | `composer test` menjalankan pemeriksaan Pint dan tes Laravel. `composer ci:check` menambahkan ESLint, Prettier, dan pemeriksaan tipe TypeScript. |
| Menelusuri bukti pengujian | [Tes fitur](tests/Feature) mencakup autentikasi, pengaturan, dashboard, akses dan penjadwalan, detail event pribadi, app links, serta kontrak mobile. [Tes unit](tests/Unit) mencakup kanal FCM. |

Untuk penerimaan operasional, gunakan satu event pelayanan dan satu kelas dengan dua sesi sebagai contoh. Pada event pelayanan, ikuti satu penugasan dari pengisian slot hingga respons, scan masuk/keluar, dan ekspor. Pada kelas, periksa bahwa kehadiran anggota pada sesi pertama dan kedua muncul sebagai catatan yang berbeda. Pengiriman email/push, kamera QR, tautan perangkat, dan hasil ekspor perlu diperiksa melalui kanal sebenarnya agar penerimaan mencakup pengalaman pengguna akhir.

**Catatan verifikasi email.** Konfigurasi Fortify mengaktifkan fitur verifikasi email dan banyak rute menggunakan middleware `verified`. Model `User` saat ini belum mengimplementasikan `MustVerifyEmail`. Apabila verifikasi email menjadi syarat penerimaan produk, uji secara eksplisit akses akun yang belum terverifikasi. Lihat [konfigurasi Fortify](config/fortify.php) dan [model pengguna](app/Models/User.php).
