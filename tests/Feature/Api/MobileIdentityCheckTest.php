<?php

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;

uses(DatabaseTransactions::class);

it('checks an exact email or phone and returns only its existence', function () {
    $user = User::factory()->create(['phone' => '081234567890']);
    foreach ([$user->email, $user->phone] as $login) {
        $this->postJson('/api/mobile/v1/auth/check-identity', ['login' => $login])
            ->assertOk()->assertExactJson(['data' => ['exists' => true]]);
    }
    $this->postJson('/api/mobile/v1/auth/check-identity', ['login' => 'missing@example.test'])
        ->assertOk()->assertExactJson(['data' => ['exists' => false]]);
    $this->postJson('/api/mobile/v1/auth/check-identity', ['login' => ''])
        ->assertUnprocessable();
});

it('checks local and MyESC identities on the web login form', function () {
    config(['services.myesc.enabled' => true, 'cache.default' => 'array']);
    $local = User::factory()->create(['phone' => '081200000001']);
    \Illuminate\Support\Facades\Http::fake(['*' => \Illuminate\Support\Facades\Http::response([
        'status' => 1,
        'data' => [['idjemaat' => '123', 'email' => 'jemaat@example.test', 'nohp' => '0812-0000-0002']],
        'pagination' => [],
    ])]);

    foreach ([$local->email, '0812-0000-0001', 'Jemaat@example.test', '081200000002'] as $identity) {
        $this->postJson('/api/login/check-identity', ['login' => $identity])
            ->assertOk()->assertExactJson(['data' => ['exists' => true]]);
    }

    $this->postJson('/api/login/check-identity', ['login' => 'unknown@example.test'])
        ->assertOk()->assertExactJson(['data' => ['exists' => false]]);
});

it('reports unavailability if the MyESC directory cannot be checked', function () {
    config(['services.myesc.enabled' => true, 'cache.default' => 'array']);
    \Illuminate\Support\Facades\Http::fake(['*' => \Illuminate\Support\Facades\Http::response([], 503)]);
    $this->postJson('/api/login/check-identity', ['login' => 'unknown@example.test'])
        ->assertServiceUnavailable();
});
