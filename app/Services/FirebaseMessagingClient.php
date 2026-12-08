<?php

namespace App\Services;

use Google\Auth\Credentials\ServiceAccountCredentials;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class FirebaseMessagingClient
{
    private const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

    public function send(string $token, array $message): Response
    {
        $credentialsPath = $this->credentialsPath();
        $credentials = new ServiceAccountCredentials(self::FCM_SCOPE, $credentialsPath);
        $projectId = config('services.firebase.project_id') ?: $credentials->getProjectId();

        if (! is_string($projectId) || $projectId === '') {
            throw new RuntimeException('The Firebase project ID is missing from configuration and service-account credentials.');
        }

        $accessToken = $this->accessToken($credentials, $credentialsPath);

        return Http::acceptJson()
            ->asJson()
            ->withToken($accessToken)
            ->connectTimeout(5)
            ->timeout(10)
            ->post(
                "https://fcm.googleapis.com/v1/projects/{$projectId}/messages:send",
                ['message' => ['token' => $token, ...$message]],
            );
    }

    private function credentialsPath(): string
    {
        $credentialsPath = config('services.firebase.credentials');

        if (! is_string($credentialsPath) || $credentialsPath === '') {
            throw new RuntimeException('FIREBASE_CREDENTIALS is not configured.');
        }

        if (! is_file($credentialsPath) || ! is_readable($credentialsPath)) {
            throw new RuntimeException('The Firebase service-account file is not readable.');
        }

        return $credentialsPath;
    }

    private function accessToken(ServiceAccountCredentials $credentials, string $credentialsPath): string
    {
        $cacheKey = 'firebase_fcm_access_token_'.hash('sha256', $credentialsPath);

        $encryptedToken = Cache::remember($cacheKey, now()->addMinutes(50), function () use ($credentials): string {
            $token = $credentials->fetchAuthToken()['access_token'] ?? null;

            if (! is_string($token) || $token === '') {
                throw new RuntimeException('Google Auth did not return an access token.');
            }

            return Crypt::encryptString($token);
        });

        return Crypt::decryptString($encryptedToken);
    }
}
