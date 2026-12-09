<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'myesc' => [
        'enabled' => filter_var(env('MYESC_MEMBER_API_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
        'auth_url' => env('MYESC_AUTH_API_URL', 'https://admin.myesc.id/Api/Api_authpcs'),
        'auth_password_format' => env('MYESC_AUTH_PASSWORD_FORMAT', 'plain'),
        'scan_url' => env('MYESC_MEMBER_API_URL', 'https://admin.myesc.id/Api/Api_laravel_pcs/scan'),
        'list_url' => env('MYESC_MEMBER_LIST_API_URL', 'https://admin.myesc.id/Api/Api_listjemaat'),
        'api_key' => env('MYESC_MEMBER_API_KEY'),
        'cache_minutes' => env('MYESC_MEMBER_API_CACHE_MINUTES', 10),
        'connect_timeout' => env('MYESC_MEMBER_API_CONNECT_TIMEOUT', 5),
        'timeout' => env('MYESC_MEMBER_API_TIMEOUT', 10),
        'idjemaat_length' => env('MYESC_IDJEMAAT_LENGTH', 10),
        'noaj_length' => env('MYESC_NOAJ_LENGTH', 7),
        'nik_length' => env('MYESC_NIK_LENGTH', 16),
    ],

    'app_links' => [
        'android_sha256' => env('APP_LINKS_ANDROID_SHA256'),
        'apple_app_id' => env('APP_LINKS_APPLE_APP_ID'),
    ],

    'firebase' => [
        'project_id' => env('FIREBASE_PROJECT_ID'),
        'credentials' => env('FIREBASE_CREDENTIALS'),
    ],

];
