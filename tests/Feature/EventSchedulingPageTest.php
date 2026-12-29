<?php

use App\Models\Category;
use App\Models\CategoryRole;
use App\Models\Department;
use App\Models\Event;
use App\Models\EventVolunteer;
use App\Models\User;
use App\Services\MemberApiService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    DB::beginTransaction();
});

afterEach(function () {
    DB::rollBack();
});

it('shows events and category positions on the dedicated scheduling page', function () {
    $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
    $category = Category::create(['name' => 'Scheduling Test '.uniqid()]);
    $department = Department::create(['name' => 'Scheduling Dept '.uniqid()]);
    CategoryRole::create([
        'category_id' => $category->id,
        'department_id' => $department->id,
        'role_name' => 'Vocal',
    ]);
    $event = Event::create([
        'title' => 'Scheduling Page Event',
        'date' => '2026-10-12',
        'time' => '09:00',
        'location' => 'Main Hall',
        'address' => 'Test Address',
        'category' => $category->name,
        'expected' => 10,
    ]);

    $this->mock(MemberApiService::class, function ($mock): void {
        $mock->shouldReceive('listAll')
            ->once()
            ->andReturn([
                [
                    'idjemaat' => 'scheduling-member-1',
                    'namalengkap' => 'Member Scheduling Test',
                    'email' => 'member@example.com',
                ],
            ]);
    });

    $this->actingAs($admin)
        ->get(route('event-scheduling.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('event-scheduling/index')
            ->where('can_manage_events', true)
            ->where('events', fn ($events) => collect($events)->contains(
                fn (array $eventData) => (int) $eventData['id'] === $event->id
                    && $eventData['volunteers'] === [],
            ))
            ->where('categories', fn ($items) => collect($items)->contains(
                fn (array $categoryData) => $categoryData['name'] === $category->name
                    && collect($categoryData['roles'])->contains('role_name', 'Vocal'),
            ))
            ->where('external_members.0.idjemaat', 'scheduling-member-1')
        );
});

it('allows an admin to save event assignments from the dedicated scheduler', function () {
    Notification::fake();

    $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
    $category = Category::create(['name' => 'Scheduling Save '.uniqid()]);
    $department = Department::create(['name' => 'Scheduling Save Dept '.uniqid()]);
    CategoryRole::create([
        'category_id' => $category->id,
        'department_id' => $department->id,
        'role_name' => 'Worship Leader',
    ]);
    $event = Event::create([
        'title' => 'Scheduling Save Event',
        'date' => '2026-10-12',
        'time' => '09:00',
        'location' => 'Main Hall',
        'address' => 'Test Address',
        'category' => $category->name,
        'expected' => 10,
    ]);

    $this->mock(MemberApiService::class, function ($mock): void {
        $mock->shouldReceive('findById')
            ->once()
            ->with('scheduling-member-2')
            ->andReturn(['email' => null]);
    });

    $this->actingAs($admin)
        ->post(route('events.volunteers.update', $event), [
            'volunteers' => json_encode([
                [
                    'member_id' => 'scheduling-member-2',
                    'role_category' => $department->name,
                    'role_name' => 'Worship Leader',
                ],
            ]),
        ])
        ->assertRedirect();

    expect(EventVolunteer::where('event_id', $event->id)
        ->where('member_id', 'scheduling-member-2')
        ->where('role_name', 'Worship Leader')
        ->exists())->toBeTrue();
});

it('only sends positions and assignments from the schedulers departments', function () {
    $user = User::factory()->create(['role' => User::ROLE_USER]);
    $category = Category::create(['name' => 'Scoped scheduling '.uniqid()]);
    $event = Event::create([
        'title' => 'Scoped schedule',
        'date' => '2026-12-15',
        'time' => '09:00',
        'location' => 'Hall',
        'address' => 'Hall',
        'category' => $category->name,
        'expected' => 2,
    ]);

    foreach (['Visual', 'Music'] as $position) {
        $department = Department::create(['name' => $position.' '.uniqid()]);
        CategoryRole::create([
            'category_id' => $category->id,
            'department_id' => $department->id,
            'role_name' => $position,
        ]);
        $event->volunteers()->create([
            'member_id' => '101',
            'role_category' => $department->name,
            'role_name' => $position,
        ]);

        if ($position === 'Visual') {
            $user->schedulingDepartments()->attach($department->id);
            $role = \App\Models\Role::create(['name' => $department->name, 'department_id' => $department->id]);
            $user->customRoles()->attach($role->id);
            $user->update(['role_id' => $role->id]);
        }
    }

    $this->mock(MemberApiService::class)->shouldReceive('listAll')->once()->andReturn([]);

    $this->actingAs($user)->get(route('event-scheduling.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.show_mobile_scheduling_shortcut', true)
            ->where('categories', fn ($items) => collect(collect($items)->firstWhere('id', $category->id)['roles'])
                ->pluck('role_name')->all() === ['Visual'])
            ->where('events', fn ($items) => collect(collect($items)->firstWhere('id', $event->id)['volunteers'])
                ->pluck('role_name')->all() === ['Visual'])
        );
});

it('retains declined assignments through successive replacements in the same slot', function () {
    Notification::fake();
    $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
    $first = User::factory()->create(['role' => User::ROLE_USER, 'member_id' => 'declining-first']);
    $second = User::factory()->create(['role' => User::ROLE_USER, 'member_id' => 'declining-second']);
    $category = Category::create(['name' => 'Replacements '.uniqid()]);
    $department = Department::create(['name' => 'Volunteer '.uniqid()]);
    $position = ['role_name' => 'Vocal', 'role_category' => $department->name];
    CategoryRole::create(['category_id' => $category->id, 'department_id' => $department->id, 'role_name' => 'Vocal']);
    $event = Event::create([
        'title' => 'Replacement test', 'date' => now()->toDateString(), 'time' => '09:00',
        'location' => 'Hall', 'address' => 'Hall', 'category' => $category->name, 'expected' => 3,
    ]);
    $original = $event->volunteers()->create([...$position, 'member_id' => $first->member_id]);
    $this->mock(MemberApiService::class)->shouldReceive('findById')->andReturn(null);
    $this->actingAs($first)->post(route('dashboard.volunteer-assignments.decline', $original), ['reason' => 'Sedang bepergian'])
        ->assertSessionHasNoErrors();

    $save = fn ($member, $parent) => $this->actingAs($admin)->post(route('events.volunteers.update', $event), [
        'volunteers' => json_encode([[...$position, 'member_id' => $member, 'replaces_id' => $parent->id]]),
    ])->assertSessionHasNoErrors();
    $save($second->member_id, $original);
    $save($second->member_id, $original);
    $replacement = $event->volunteers()->where('member_id', $second->member_id)->sole();
    $this->actingAs($second)->post(route('dashboard.volunteer-assignments.decline', $replacement), ['reason' => 'Ada kegiatan lain'])
        ->assertSessionHasNoErrors();
    $third = User::factory()->create(['role' => User::ROLE_USER, 'member_id' => 'third-member']);
    $save($third->member_id, $replacement);
    $active = $event->volunteers()->where('member_id', $third->member_id)->sole();
    $this->actingAs($third)->from(route('my.events'))->post(route('dashboard.volunteer-assignments.accept', $active))
        ->assertRedirect(route('my.events'))->assertSessionHasNoErrors();
    expect($event->volunteers()->count())->toBe(3)
        ->and($original->fresh()->response_reason)->toBe('Sedang bepergian')
        ->and($replacement->fresh()->response_status)->toBe('declined')
        ->and($active->fresh()->response_status)->toBe('accepted')
        ->and($active->replaces_id)->toEqual($replacement->id);

    $this->actingAs($first)->post(route('dashboard.volunteer-assignments.accept', $original))
        ->assertSessionHasErrors('assignment');
});
