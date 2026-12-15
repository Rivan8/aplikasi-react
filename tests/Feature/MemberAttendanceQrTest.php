<?php

use App\Models\Attendance;
use App\Models\Event;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Inertia\Testing\AssertableInertia as Assert;

uses(DatabaseTransactions::class);

it('displays the signed-in members QR and accepts that code at the staff scanner', function () {
    config(['cache.default' => 'array']);
    $id = '0123456789';
    $code = $id.'-0000123';
    Cache::put('member-api:'.$id, ['idjemaat' => $id, 'noaj' => '0000123', 'name' => 'Member', 'foto_url' => null]);
    $member = User::factory()->create(['member_id' => $id]);
    $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
    $event = Event::create([
        'title' => 'QR test', 'date' => today()->toDateString(), 'time' => '09:00',
        'location' => 'Hall', 'address' => 'Hall', 'category' => 'Service', 'expected' => 1,
    ]);

    $this->actingAs($member)->get(route('my.scan'))
        ->assertInertia(fn (Assert $page) => $page->component('my/scan/index')->where('member_qr', $code));

    $this->actingAs($admin)->post(route('attendance.scan-member'), ['event_id' => $event->id, 'scan' => $code])
        ->assertSessionHas('success');
    $this->post(route('attendance.scan-member'), [
        'event_id' => $event->id, 'scan' => $code, 'scan_type' => 'check_out',
    ])->assertSessionHas('success');

    expect(Attendance::where('event_id', $event->id)->where('member_id', $id)->sole()->check_out_time)
        ->not->toBeNull();
});

it('omits the QR when the member record has no membership number', function () {
    config(['cache.default' => 'array']);
    $id = '0123456789';
    Cache::put('member-api:'.$id, ['idjemaat' => $id, 'noaj' => null, 'foto_url' => null]);

    $this->actingAs(User::factory()->create(['member_id' => $id]))->get(route('my.scan'))
        ->assertInertia(fn (Assert $page) => $page->where('member_qr', null));
});
