<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('event_volunteers', function (Blueprint $table) {
            $table->string('scheduled_by_name')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('event_volunteers', function (Blueprint $table) {
            $table->dropColumn('scheduled_by_name');
        });
    }
};
