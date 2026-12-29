<?php

use App\Models\Category;
use App\Models\CategoryRole;
use App\Models\Department;
use App\Models\Event;
use App\Models\Role;
use App\Models\User;
use App\Services\MemberApiService;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    DB::beginTransaction();
});

afterEach(function () {
    DB::rollBack();
});

it('allows admins to view the role catalog without user role administration data', function () {
    $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);

    $this->actingAs($admin)
        ->get(route('settings.roles'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/RoleManagement')
            ->where('can_manage_user_roles', false)
            ->where('users', [])
            ->has('role_catalog')
        );
});

it('allows admins to add a department-linked role to the catalog', function () {
    $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
    $department = Department::create(['name' => 'Role Test '.uniqid()]);
    $roleName = 'Coordinator '.uniqid();

    $this->actingAs($admin)
        ->post(route('settings.roles.store'), [
            'name' => $roleName,
            'department_id' => $department->id,
        ])
        ->assertRedirect();

    $role = Role::where('name', $roleName)->first();

    expect($role)->not->toBeNull()
        ->and($role->department_id)->toBe($department->id)
        ->and($role->system_key)->toBeNull();
});

it('does not allow non-admin users to access or modify the role catalog', function () {
    $user = User::factory()->create(['role' => User::ROLE_USER]);

    $this->actingAs($user)
        ->get(route('settings.roles'))
        ->assertForbidden();

    $this->actingAs($user)
        ->post(route('settings.roles.store'), ['name' => 'Unauthorized role'])
        ->assertForbidden();
});

it('assigns a department-linked catalog role and scopes that users scheduling access', function () {
    $superAdmin = User::factory()->create(['role' => User::ROLE_SUPER_ADMIN]);
    $user = User::factory()->create(['role' => User::ROLE_USER]);
    $department = Department::create(['name' => 'Assigned Role Dept '.uniqid()]);
    $otherDepartment = Department::create(['name' => 'Other Role Dept '.uniqid()]);
    $role = Role::create([
        'name' => 'Scheduler '.uniqid(),
        'department_id' => $department->id,
    ]);
    $user->schedulingDepartments()->attach($otherDepartment->id);

    $this->actingAs($superAdmin)
        ->patch(route('settings.users.role', $user), ['role_id' => $role->id])
        ->assertRedirect();

    expect($user->fresh()->role)->toBe(User::ROLE_USER)
        ->and($user->fresh()->role_id)->toBe($role->id)
        ->and($user->fresh()->schedulingDepartments->modelKeys())->toEqualCanonicalizing([$otherDepartment->id, $department->id]);
});

it('rejects assigning an unlinked custom role to a user', function () {
    $superAdmin = User::factory()->create(['role' => User::ROLE_SUPER_ADMIN]);
    $user = User::factory()->create(['role' => User::ROLE_USER]);
    $role = Role::create(['name' => 'Unlinked '.uniqid()]);

    $this->actingAs($superAdmin)
        ->patch(route('settings.users.role', $user), ['role_id' => $role->id])
        ->assertSessionHasErrors('role');

    expect($user->fresh()->schedulingDepartments)->toBeEmpty();
});

it('accumulates custom roles and removes only the revoked department', function () {
    $admin = User::factory()->create(['role' => User::ROLE_SUPER_ADMIN]);
    $user = User::factory()->create(['role' => User::ROLE_USER]);
    $category = Category::create(['name' => 'Multi-role '.uniqid()]);
    $roles = collect();
    foreach (['Visual', 'Prayer', 'Music', 'Kids'] as $position) {
        $department = Department::create(['name' => $position.' '.uniqid()]);
        CategoryRole::create([
            'category_id' => $category->id,
            'department_id' => $department->id,
            'role_name' => $position,
        ]);
        if ($position !== 'Kids') {
            $role = Role::create(['name' => $department->name, 'department_id' => $department->id]);
            $roles->push($role);
            $this->actingAs($admin)->patch(route('settings.users.role', $user), ['role_id' => $role->id])
                ->assertSessionHasNoErrors();
        }
    }

    $this->actingAs($admin)->patch(route('settings.users.role', $user), ['role_id' => $roles->last()->id])
        ->assertSessionHasNoErrors();

    expect($user->fresh()->customRoles->modelKeys())->toEqualCanonicalizing($roles->pluck('id')->all());
    $memberApi = $this->mock(MemberApiService::class);
    $memberApi->shouldReceive('listAll')->once()->andReturn([]);
    $memberApi->shouldReceive('findById')->andReturn(null);
    $this->actingAs($user->fresh())->get(route('event-scheduling.index'))
        ->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.show_mobile_scheduling_shortcut', true)
            ->where('categories', fn ($items) => collect(collect($items)->firstWhere('id', $category->id)['roles'])
                ->pluck('role_name')->sort()->values()->all() === ['Music', 'Prayer', 'Visual']));

    $event = Event::create([
        'title' => 'Multi-department service', 'date' => '2026-12-15', 'time' => '10:00',
        'location' => 'Hall', 'address' => 'Hall', 'category' => $category->name, 'expected' => 3,
    ]);
    $assignments = $category->roles()->with('department')->get()->map(fn ($position) => [
        'member_id' => 'test-multi-role', 'role_name' => $position->role_name, 'role_category' => $position->department->name,
    ]);
    $this->post(route('events.volunteers.update', $event), ['volunteers' => $assignments->toJson()])
        ->assertSessionHasErrors('volunteers');
    $this->post(route('events.volunteers.update', $event), [
        'volunteers' => $assignments->where('role_name', '!=', 'Kids')->values()->toJson(),
    ])->assertSessionHasNoErrors();
    expect($event->volunteers()->pluck('role_name')->all())->toEqualCanonicalizing(['Visual', 'Prayer', 'Music']);

    $this->actingAs($admin)->delete(route('settings.department-access.remove', [$user, $roles->last()->department_id]))
        ->assertSessionHasNoErrors();

    expect($user->fresh()->customRoles->modelKeys())->toEqualCanonicalizing($roles->take(2)->pluck('id')->all())
        ->and($user->fresh()->schedulingDepartments->modelKeys())->toEqualCanonicalizing($roles->take(2)->pluck('department_id')->all());
});

it('allows an admin to edit and delete a custom catalog role', function () {
    $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
    $role = Role::create(['name' => 'Custom '.uniqid()]);
    $department = Department::create(['name' => 'Department '.uniqid()]);
    $changes = ['name' => 'Edited '.uniqid(), 'department_id' => $department->id];

    $this->patch(route('settings.roles.update', $role), $changes)->assertSessionHasNoErrors();
    $this->assertDatabaseHas('roles', ['id' => $role->id, ...$changes]);
    $this->delete(route('settings.roles.destroy', $role))->assertSessionHasNoErrors();
    $this->assertDatabaseMissing('roles', ['id' => $role->id]);
});

it('protects system roles and denies catalog changes by ordinary users', function () {
    $role = Role::where('system_key', User::ROLE_ADMIN)->firstOrFail();
    $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
    $this->patch(route('settings.roles.update', $role), ['name' => 'Changed'])->assertForbidden();
    $this->delete(route('settings.roles.destroy', $role))->assertForbidden();

    $role = Role::create(['name' => 'Custom '.uniqid()]);
    $this->actingAs(User::factory()->create(['role' => User::ROLE_USER]));
    $this->patch(route('settings.roles.update', $role), ['name' => 'Changed'])->assertForbidden();
    $this->delete(route('settings.roles.destroy', $role))->assertForbidden();
});

it('allows renaming assigned roles but protects their department and assignments', function () {
    $this->actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
    $department = Department::create(['name' => 'Assigned '.uniqid()]);
    $role = Role::create(['name' => 'Coordinator '.uniqid(), 'department_id' => $department->id]);
    $user = User::factory()->create();
    $user->customRoles()->attach($role);
    $name = 'Updated '.uniqid();
    $this->patch(route('settings.roles.update', $role), ['name' => $name])->assertSessionHasNoErrors();
    $this->patch(route('settings.roles.update', $role), ['name' => $name, 'department_id' => null])
        ->assertSessionHasErrors('department_id');
    $this->delete(route('settings.roles.destroy', $role))->assertSessionHasErrors('role');
    expect($role->fresh()->name)->toBe($name)
        ->and($role->fresh()->department_id)->toBe($department->id)
        ->and($user->customRoles()->whereKey($role->id)->exists())->toBeTrue();
});
