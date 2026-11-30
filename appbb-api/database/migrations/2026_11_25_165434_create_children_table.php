<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('children', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('family_id')->constrained()->cascadeOnDelete();
            $table->string('name', 120);
            $table->date('birth_date');
            $table->string('sex', 20)->nullable();
            $table->json('feeding_methods');
            $table->json('active_modules');
            $table->json('preferences');
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();

            $table->index(['family_id', 'archived_at']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('children');
    }
};
