<?php

use App\Jobs\CheckExpoPushReceipt;
use App\Models\Category;
use App\Models\CategoryRole;
use App\Models\Department;
use App\Models\Event;
use App\Models\EventMessage;
use App\Models\EventVolunteer;
use App\Models\User;
use App\Notifications\Channels\ExpoPushChannel;
use App\Notifications\Channels\FcmPushChannel;
use App\Notifications\EventMessageNotification;
use App\Notifications\VolunteerScheduledNotification;
use App\Services\MemberApiService;
use Illuminate\Notifications\SendQueuedNotifications;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;

it('reads single and batched Expo tickets for a scheduled volunteer', function (bool $batch) {
    Queue::fake();
    $ticket = ['status' => 'ok', 'id' => 'receipt-123'];
    Http::fake(['exp.host/*' => Http::response(['data' => $batch ? [$ticket] : $ticket])]);
    $recipient = User::factory()->create(['expo_push_token' => 'ExpoPushToken[device]']);
    $notification = new VolunteerScheduledNotification(new Event(['title' => 'Latihan']), 'Vocal', 42);

    (new ExpoPushChannel)->send($recipient, $notification);

    Queue::assertPushed(CheckExpoPushReceipt::class);
})->with([false, true]);

it('clears an unregistered Expo token reported in a single ticket', function () {
    Queue::fake();
    Http::fake(['exp.host/*' => Http::response(['data' => ['status' => 'error', 'details' => ['error' => 'DeviceNotRegistered']]])]);
    $recipient = User::factory()->create(['expo_push_token' => 'ExpoPushToken[obsolete]']);

    (new ExpoPushChannel)->send($recipient, new VolunteerScheduledNotification(new Event, 'Vocal', 42));

    expect($recipient->fresh()->expo_push_token)->toBeNull();
    Queue::assertNothingPushed();
});

it('notifies a new role once and preserves existing assignment links on subsequent saves', function (string $screen) {
    Queue::fake();
    $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
    $volunteer = User::factory()->create(['member_id' => fake()->uuid(), 'fcm_token' => 'schedule-device']);
    $category = Category::create(['name' => fake()->uuid()]);
    $department = Department::create(['name' => fake()->uuid()]);
    foreach (['Vocal', 'Keys'] as $role) {
        CategoryRole::create(['category_id' => $category->id, 'department_id' => $department->id, 'role_name' => $role]);
    }
    $details = [
        'title' => 'Sunday Service',
        'category' => $category->name,
        'date' => '2026-12-13',
        'time' => '09:00',
        'expected' => 2,
        'location' => 'Hall',
        'address' => 'Jl. Contoh',
    ];
    $event = Event::create($details);
    $first = ['member_id' => $volunteer->member_id, 'role_category' => $department->name, 'role_name' => 'Vocal'];
    $accepted = $event->volunteers()->create([...$first, 'response_status' => 'accepted']);
    $payload = ['volunteers' => json_encode([$first, [...$first, 'role_name' => 'Keys', 'scheduled_by_name' => 'Client supplied name']])];
    $this->actingAs($admin);
    $save = fn () => $screen === 'scheduler'
        ? $this->post(route('events.volunteers.update', $event), $payload)
        : $this->put(route('events.update', $event), [...$details, ...$payload]);

    $save()->assertSessionHasNoErrors()->assertRedirect();
    $assignmentId = $event->volunteers()->where('role_name', 'Keys')->sole()->id;
    $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
    $save()->assertSessionHasNoErrors()->assertRedirect();

    expect($accepted->fresh()->scheduled_by_name)->toBe($screen === 'scheduler' ? $admin->name : null)
        ->and(EventVolunteer::findOrFail($assignmentId)->scheduled_by_name)->toBe($admin->name)
        ->and($accepted->fresh()->response_status)->toBe('accepted')
        ->and($event->volunteers()->where('role_name', 'Keys')->sole()->id)->toBe($assignmentId);
    $push = Queue::pushed(SendQueuedNotifications::class, fn ($job): bool => $job->channels === [FcmPushChannel::class])->sole();
    $mail = $push->notification->toMail($volunteer);
    expect((string) $mail->render())->toContain('Dijadwalkan oleh '.e($admin->name))
        ->and(view('emails.volunteer-scheduled-text', $mail->viewData)->render())->toContain('Dijadwalkan oleh '.e($admin->name));
    expect($push->notification->toFcm($volunteer)['notification']['body'])->toContain($admin->name);
    expect($push->notifiables->first()->is($volunteer))->toBeTrue()
        ->and($push->notification->toFcm($volunteer)['data']['notificationId'])->toBe((string) (1000000 + $assignmentId));

    $this->actingAs($admin)->patch(route('profile.update'), [
        'name' => 'Penjadwal Baru',
        'email' => $admin->email,
    ])->assertSessionHasNoErrors()->assertRedirect(route('profile.edit'));

    $this->mock(MemberApiService::class)->shouldReceive('listAll')->andReturn([]);
    $response = $this->get(route('event-scheduling.index'))->assertOk();
    $card = collect($response->inertiaProps('events'))->firstWhere('id', $event->id);
    expect(collect($card['volunteers'])->firstWhere('id', $assignmentId)['scheduled_by_name'])->toBe('Penjadwal Baru');
})->with(['scheduler', 'event editor']);

it('queues FCM for a replacement volunteer who only has a push token', function () {
    Queue::fake();

    $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
    $replacement = User::factory()->create([
        'email' => '',
        'member_id' => 'replacement-member',
        'fcm_token' => 'replacement-device',
    ]);
    $event = Event::create([
        'title' => 'Sunday Service',
        'date' => '2026-10-01',
        'time' => '09:00',
        'location' => 'Main Hall',
        'address' => 'Jl. Contoh 1',
        'category' => 'Worship',
        'expected' => 10,
    ]);
    $assignment = $event->volunteers()->create([
        'member_id' => 'original-member',
        'role_category' => 'worship',
        'role_name' => 'Vocal',
    ]);

    $this->actingAs($admin)->post(route('dashboard.volunteer-assignments.replace', $assignment), [
        'member_id' => $replacement->member_id,
    ])->assertRedirect();

    Queue::assertPushed(SendQueuedNotifications::class, fn ($job): bool => $job->notification instanceof VolunteerScheduledNotification
        && $job->channels === [FcmPushChannel::class]
        && $job->notifiables->first()->is($replacement)
    );
});

it('sends a schedule notification to an external member without a local account', function () {
    Notification::fake();

    $this->mock(MemberApiService::class, function ($mock): void {
        $mock->shouldReceive('findById')
            ->once()
            ->with('external-member-1')
            ->andReturn(['email' => 'member@example.com']);
    });

    $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);

    $response = $this->actingAs($admin)->post(route('events.store'), [
        'title' => 'Sunday Service',
        'date' => '2026-10-01',
        'time' => '09:00',
        'location' => 'Main Hall',
        'address' => 'Jl. Contoh 1',
        'category' => 'Worship',
        'attendance_type' => 'volunteer',
        'expected' => 10,
        'volunteers' => json_encode([
            [
                'member_id' => 'external-member-1',
                'role_category' => 'worship',
                'role_name' => 'Vocal',
            ],
        ]),
    ]);

    $response->assertRedirect();
    Notification::assertSentOnDemand(VolunteerScheduledNotification::class);
});

it('notifies assigned users when an event message is created', function () {
    Notification::fake();

    $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
    $unassigned = User::factory()->create(['member_id' => 'other-member', 'fcm_token' => 'other-device']);
    $volunteer = User::factory()->create([
        'member_id' => 'message-member-1',
        'expo_push_token' => 'ExponentPushToken[test-token]',
    ]);
    $event = Event::create([
        'title' => 'Sunday Service',
        'date' => '2026-10-01',
        'time' => '09:00',
        'location' => 'Main Hall',
        'address' => 'Jl. Contoh 1',
        'category' => 'Worship',
        'attendance_type' => 'volunteer',
        'expected' => 10,
    ]);
    EventVolunteer::create([
        'event_id' => $event->id,
        'member_id' => $volunteer->member_id,
        'role_category' => 'worship',
        'role_name' => 'Vocal',
    ]);

    $this->actingAs($admin)->post(route('event-messages.store'), [
        'event_id' => $event->id,
        'title' => 'Persiapan pelayanan',
        'body' => 'Mohon hadir 30 menit lebih awal.',
    ])->assertRedirect();

    Notification::assertNotSentTo($admin, EventMessageNotification::class);
    Notification::assertNotSentTo($unassigned, EventMessageNotification::class);
    Notification::assertSentTo($volunteer, EventMessageNotification::class, function ($notification) use ($volunteer, $event) {
        expect($notification->shouldSend($volunteer, FcmPushChannel::class))->toBeTrue();
        $event->volunteers()->where('member_id', $volunteer->member_id)->delete();
        expect($notification->shouldSend($volunteer, FcmPushChannel::class))->toBeFalse();

        return true;
    });
});

it('limits message previews to twenty visible characters', function () {
    $prefix = str_repeat('a', 19).'👩🏽‍🎤';
    expect((new EventMessage(['body' => '<b>'.$prefix.'</b> berikutnya']))->notificationPreview())->toBe($prefix)
        ->and((new EventMessage(['body' => 'Singkat']))->notificationPreview())->toBe('Singkat');
});

it('builds a visible Expo payload for event messages', function () {
    $event = Event::create([
        'title' => 'Sunday Service',
        'date' => '2026-10-01',
        'time' => '09:00',
        'location' => 'Main Hall',
        'address' => 'Jl. Contoh 1',
        'category' => 'Worship',
        'attendance_type' => 'volunteer',
        'expected' => 10,
    ]);
    $message = $event->messages()->create([
        'title' => 'Jadwal pelayanan baru',
        'body' => 'Anda mendapatkan jadwal pelayanan.',
    ]);
    $user = User::factory()->create([
        'expo_push_token' => 'ExponentPushToken[test-token]',
    ]);

    expect((new EventMessageNotification($message))->toExpo($user))->toMatchArray([
        'to' => 'ExponentPushToken[test-token]',
        'title' => 'Pesan masuk · Jadwal pelayanan baru',
        'body' => 'Anda mendapatkan jad',
        'sound' => 'default',
        'channelId' => 'default',
        'data' => [
            'url' => '/messages',
            'category' => 'event_message',
            'event_id' => $event->id,
            'message_id' => $message->id,
            'sender_name' => 'Admin',
        ],
    ]);
});

it('builds a visible Expo payload for volunteer schedules', function () {
    $event = Event::create([
        'title' => 'Sunday Service',
        'date' => '2026-10-01',
        'time' => '09:00',
        'location' => 'Main Hall',
        'address' => 'Jl. Contoh 1',
        'category' => 'Worship',
        'attendance_type' => 'volunteer',
        'expected' => 10,
    ]);
    $user = User::factory()->create([
        'expo_push_token' => 'ExponentPushToken[test-token]',
    ]);

    expect((new VolunteerScheduledNotification($event, 'Vocal', 321))->toExpo($user))->toMatchArray([
        'to' => 'ExponentPushToken[test-token]',
        'title' => 'Jadwal pelayanan · Sunday Service',
        'body' => 'Vocal · Kamis, 1 Okt 2026 · 09:00',
        'sound' => 'default',
        'channelId' => 'default',
        'data' => [
            'notificationId' => (string) (1000000 + 321),
            'category' => 'schedule_pending',
            'assignment_id' => '321',
            'event_id' => (string) $event->id,
        ],
    ]);
});

it('selects FCM and builds a data payload for event messages', function () {
    $event = Event::create([
        'title' => 'Sunday Service',
        'date' => '2026-10-01',
        'time' => '09:00',
        'location' => 'Main Hall',
        'address' => 'Jl. Contoh 1',
        'category' => 'Worship',
        'attendance_type' => 'volunteer',
        'expected' => 10,
    ]);
    $message = $event->messages()->create([
        'title' => 'Persiapan pelayanan',
        'body' => 'Mohon hadir 30 menit lebih awal.',
    ]);
    $user = User::factory()->create([
        'fcm_token' => 'fcm-device-token',
        'expo_push_token' => 'ExponentPushToken[legacy-token]',
    ]);
    $notification = new EventMessageNotification($message);

    expect($notification->via($user))->toContain(FcmPushChannel::class)
        ->and($notification->via($user))->not->toContain(ExpoPushChannel::class)
        ->and($notification->toFcm($user))->toMatchArray([
            'notification' => [
                'title' => 'Pesan masuk · Persiapan pelayanan',
                'body' => 'Mohon hadir 30 menit',
            ],
            'data' => [
                'url' => '/messages',
                'category' => 'event_message',
                'event_id' => (string) $event->id,
                'message_id' => (string) $message->id,
                'badge' => '0',
                'sender_name' => 'Admin',
                'title' => 'Pesan masuk · Persiapan pelayanan',
                'body' => 'Mohon hadir 30 menit',
            ],
        ]);
});

it('selects FCM for volunteer schedule notifications', function () {
    $event = Event::create([
        'title' => 'Sunday Service',
        'date' => '2026-10-01',
        'time' => '09:00',
        'location' => 'Main Hall',
        'address' => 'Jl. Contoh 1',
        'category' => 'Worship',
        'attendance_type' => 'volunteer',
        'expected' => 10,
    ]);
    $user = User::factory()->create(['fcm_token' => 'fcm-device-token']);
    $notification = new VolunteerScheduledNotification($event, 'Vocal', 321);

    expect($notification->via($user))->toContain(FcmPushChannel::class)
        ->and($notification->toFcm($user))->toMatchArray([
            'notification' => [
                'title' => 'Jadwal pelayanan · Sunday Service',
                'body' => 'Vocal · Kamis, 1 Okt 2026 · 09:00',
            ],
            'data' => [
                'notificationId' => '1000321',
                'badge' => '0',
                'category' => 'schedule_pending',
                'assignment_id' => '321',
                'event_id' => (string) $event->id,
                'title' => 'Jadwal pelayanan · Sunday Service',
                'body' => 'Vocal · Kamis, 1 Okt 2026 · 09:00',
            ],
        ]);
});
