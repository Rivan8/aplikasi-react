<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('event_volunteers', function (Blueprint $table) {
            $table->foreignId('scheduler_id')->nullable()->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('event_volunteers', function (Blueprint $table) {
            $table->dropConstrainedForeignId('scheduler_id');
        });
    }
};
