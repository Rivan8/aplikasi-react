<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\Department;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class SettingsController extends Controller
{
    public function roles()
    {
        $canManageUserRoles = request()->user()->isSuperAdmin();
        $roleCatalog = Role::with('department')->orderBy('name')->get();
        $users = $canManageUserRoles
            ? User::with(['categoryRoles.category', 'schedulingDepartments', 'customRoles:id,name,department_id'])->orderBy('name')->get()
            : collect();

        $users->each(function (User $user) use ($roleCatalog): void {
            $selectedRoleId = $user->role_id;

            if (! $selectedRoleId) {
                $selectedRoleId = $roleCatalog->firstWhere('system_key', $user->role)?->id;
            }

            $user->setAttribute('access_role_id', $selectedRoleId);
        });

        return Inertia::render('settings/RoleManagement', [
            'categories' => $canManageUserRoles ? Category::with('roles.department')->get() : [],
            'departments' => Department::orderBy('name')->get(),
            'users' => $users,
            'role_catalog' => $roleCatalog,
            'can_manage_user_roles' => $canManageUserRoles,
        ]);
    }

    public function storeRole(Request $request)
    {
        Role::create($this->validateRole($request));

        return back()->with('success', 'Role berhasil ditambahkan.');
    }

    private function validateRole(Request $request, ?Role $role = null): array
    {
        $uniqueName = Rule::unique('roles', 'name');
        if ($role) {
            $uniqueName->ignore($role);
        }

        return $request->validate([
            'name' => ['required', 'string', 'max:100', $uniqueName],
            'department_id' => ['nullable', 'integer', 'exists:departments,id'],
        ]);
    }

    private function roleIsAssigned(Role $role): bool
    {
        return $role->users()->exists()
            || DB::table('user_custom_roles')->where('role_id', $role->id)->exists();
    }

    public function updateRole(Request $request, Role $role)
    {
        abort_if($role->system_key !== null, 403);
        $validated = $this->validateRole($request, $role);

        DB::transaction(function () use ($role, $validated): void {
            $role = Role::whereKey($role->id)->lockForUpdate()->firstOrFail();
            $role->fill($validated);

            if ($role->isDirty('department_id') && $this->roleIsAssigned($role)) {
                throw ValidationException::withMessages([
                    'department_id' => 'Cabut penugasan role dari pengguna sebelum mengganti departemen.',
                ]);
            }

            $role->save();
        });

        return back()->with('success', 'Role berhasil diperbarui.');
    }

    public function destroyRole(Role $role)
    {
        abort_if($role->system_key !== null, 403);

        DB::transaction(function () use ($role): void {
            $role = Role::whereKey($role->id)->lockForUpdate()->firstOrFail();
            if ($this->roleIsAssigned($role)) {
                throw ValidationException::withMessages([
                    'role' => 'Role masih digunakan. Cabut penugasannya sebelum menghapus role.',
                ]);
            }

            $role->delete();
        });

        return back()->with('success', 'Role berhasil dihapus.');
    }

    public function updateUserRole(Request $request, User $user)
    {
        $validated = $request->validate([
            'role_id' => ['required', 'exists:roles,id'],
        ]);
        $role = Role::findOrFail($validated['role_id']);
        $systemRole = $role->system_key;

        if ($user->is($request->user()) && $systemRole !== User::ROLE_SUPER_ADMIN) {
            return back()->withErrors(['role' => 'Anda tidak dapat menurunkan role akun sendiri.']);
        }

        if ($user->isSuperAdmin() && $systemRole !== User::ROLE_SUPER_ADMIN
            && User::where('role', User::ROLE_SUPER_ADMIN)->count() <= 1) {
            return back()->withErrors(['role' => 'Minimal harus ada satu super admin.']);
        }

        DB::transaction(function () use ($user, $role, $systemRole): void {
            $role = Role::whereKey($role->id)->lockForUpdate()->firstOrFail();
            if ($systemRole === null && $role->department_id === null) {
                throw ValidationException::withMessages([
                    'role' => 'Role kustom harus dikaitkan dengan departemen sebelum diberikan kepada pengguna.',
                ]);
            }

            $user = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $user->update([
                'role' => in_array($systemRole, User::ROLES, true)
                    ? $systemRole
                    : User::ROLE_USER,
                'role_id' => $role->id,
            ]);

            if ($systemRole === null) {
                $user->customRoles()->syncWithoutDetaching([$role->id]);
                $user->schedulingDepartments()->syncWithoutDetaching([$role->department_id]);
            } else {
                $user->customRoles()->detach();
                $user->schedulingDepartments()->detach();
            }
        });

        return back()->with('success', 'Role pengguna berhasil diperbarui.');
    }

    public function assignRole(Request $request)
    {
        $request->validate([
            'user_id' => 'required|exists:users,id',
            'category_role_id' => 'required|exists:category_roles,id',
        ]);

        // Cek apakah relasi sudah ada
        $exists = DB::table('user_category_roles')
            ->where('user_id', $request->user_id)
            ->where('category_role_id', $request->category_role_id)
            ->exists();

        if (! $exists) {
            DB::table('user_category_roles')->insert([
                'user_id' => $request->user_id,
                'category_role_id' => $request->category_role_id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        return back()->with('success', 'Peran berhasil ditambahkan.');
    }

    public function assignDepartmentAccess(Request $request)
    {
        $validated = $request->validate([
            'user_id' => ['required', Rule::exists('users', 'id')->where('role', User::ROLE_USER)],
            'department_id' => 'required|exists:departments,id',
        ]);

        $user = User::findOrFail($validated['user_id']);
        $user->schedulingDepartments()->syncWithoutDetaching([$validated['department_id']]);

        return back()->with('success', 'Hak penjadwalan departemen berhasil diberikan.');
    }

    public function removeDepartmentAccess(User $user, Department $department)
    {
        DB::transaction(function () use ($user, $department): void {
            $user = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $roleIds = Role::whereNull('system_key')->where('department_id', $department->id)->pluck('id');
            $user->customRoles()->detach($roleIds);
            $user->schedulingDepartments()->detach($department->id);

            if ($roleIds->contains($user->role_id)) {
                $user->update(['role_id' => $user->customRoles()->orderBy('roles.id')->value('roles.id')
                    ?? Role::where('system_key', $user->role)->value('id')]);
            }
        });

        return back()->with('success', 'Hak penjadwalan departemen berhasil dicabut.');
    }
}
