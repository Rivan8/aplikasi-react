<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_custom_roles', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('role_id')->constrained()->cascadeOnDelete();
            $table->primary(['user_id', 'role_id']);
        });

        // Existing grants may already have been revoked through department access.
        DB::table('user_custom_roles')->insertUsing(['user_id', 'role_id'], DB::table('users')
            ->join('roles', 'roles.id', '=', 'users.role_id')
            ->join('user_department_accesses as access', function ($join) {
                $join->on('access.user_id', '=', 'users.id')
                    ->on('access.department_id', '=', 'roles.department_id');
            })
            ->whereNull('roles.system_key')
            ->select('users.id', 'roles.id'));
    }

    public function down(): void
    {
        Schema::dropIfExists('user_custom_roles');
    }
};
