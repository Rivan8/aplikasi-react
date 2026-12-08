<?php

use App\Models\Event;
use App\Models\EventVolunteer;
use App\Models\User;
use App\Notifications\Channels\ExpoPushChannel;
use App\Notifications\Channels\FcmPushChannel;
use App\Notifications\EventMessageNotification;
use App\Notifications\VolunteerScheduledNotification;
use App\Services\MemberApiService;
use Illuminate\Notifications\SendQueuedNotifications;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;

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

    Notification::assertSentTo($volunteer, EventMessageNotification::class);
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
        'title' => 'Jadwal pelayanan baru',
        'body' => 'Anda mendapatkan jadwal pelayanan.',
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
        'title' => 'Penjadwalan baru',
        'body' => 'Anda menerima penjadwalan baru.',
        'sound' => 'default',
        'channelId' => 'default',
        'data' => [
            'notificationId' => (string) (1000000 + 321),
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
                'title' => 'Persiapan pelayanan',
                'body' => 'Mohon hadir 30 menit lebih awal.',
            ],
            'data' => [
                'url' => '/messages',
                'category' => 'event_message',
                'event_id' => (string) $event->id,
                'message_id' => (string) $message->id,
                'sender_name' => 'Admin',
                'title' => $message->title,
                'body' => $message->body,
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
                'title' => 'Penjadwalan baru',
                'body' => 'Anda menerima penjadwalan baru.',
            ],
            'data' => [
                'notificationId' => '1000321',
                'title' => 'Penjadwalan baru',
                'body' => 'Anda menerima penjadwalan baru.',
            ],
        ]);
});
