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
