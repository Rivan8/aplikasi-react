<?php

use App\Notifications\Channels\FcmPushChannel;
use App\Services\FirebaseMessagingClient;
use GuzzleHttp\Psr7\Response as GuzzleResponse;
use Illuminate\Http\Client\Response;
use Illuminate\Notifications\Notification;
use Tests\TestCase;

uses(TestCase::class);

it('sends an FCM notification for a registered device token', function () {
    $notifiable = (object) ['fcm_token' => 'fcm-device-token'];
    $notification = new class extends Notification
    {
        public function toFcm(object $notifiable): array
        {
            return [
                'notification' => ['title' => 'Pesan pelayanan'],
                'data' => ['url' => '/messages'],
            ];
        }
    };
    $client = Mockery::mock(FirebaseMessagingClient::class);

    $client->shouldReceive('send')
        ->once()
        ->with('fcm-device-token', Mockery::on(
            fn (array $message): bool => $message['notification']['title'] === 'Pesan pelayanan'
                && $message['data']['url'] === '/messages',
        ))
        ->andReturn(new Response(new GuzzleResponse(200)));

    (new FcmPushChannel($client))->send($notifiable, $notification);
});

it('skips sending when the user has no FCM token', function () {
    $notifiable = (object) [];
    $notification = new class extends Notification
    {
        public function toFcm(object $notifiable): array
        {
            return [];
        }
    };
    $client = Mockery::mock(FirebaseMessagingClient::class);
    $client->shouldNotReceive('send');

    (new FcmPushChannel($client))->send($notifiable, $notification);
});
