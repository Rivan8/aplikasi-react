<?php

namespace App\Notifications\Channels;

use App\Models\User;
use App\Services\FirebaseMessagingClient;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Log;

class FcmPushChannel
{
    public function __construct(private readonly FirebaseMessagingClient $client) {}

    public function send(object $notifiable, Notification $notification): void
    {
        $token = $notifiable->fcm_token ?? null;

        if (! is_string($token) || $token === '') {
            return;
        }

        $response = $this->client->send($token, $notification->toFcm($notifiable));

        if ($response->successful()) {
            Log::info('FCM accepted push notification.', [
                'message_id' => $response->json('name'),
                'user_id' => $notifiable instanceof User ? $notifiable->getKey() : null,
            ]);

            return;
        }

        $error = $response->json('error');
        $isUnregistered = collect(data_get($error, 'details', []))
            ->contains(fn ($detail): bool => is_array($detail) && ($detail['errorCode'] ?? null) === 'UNREGISTERED');

        if ($isUnregistered && $notifiable instanceof User) {
            $notifiable->newQuery()
                ->whereKey($notifiable->getKey())
                ->where('fcm_token', $token)
                ->update(['fcm_token' => null]);

            Log::warning('FCM token is no longer registered.', [
                'user_id' => $notifiable->getKey(),
            ]);

            return;
        }

        Log::error('FCM HTTP v1 request failed.', [
            'status' => $response->status(),
            'error_code' => data_get($error, 'status'),
            'message' => data_get($error, 'message'),
            'user_id' => $notifiable instanceof User ? $notifiable->getKey() : null,
        ]);

        $response->throw();
    }
}
