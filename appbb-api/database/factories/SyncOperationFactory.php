<?php

namespace Database\Factories;

use App\Enums\SyncAction;
use App\Enums\SyncStatus;
use App\Models\Family;
use App\Models\SyncOperation;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<SyncOperation>
 */
class SyncOperationFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'operation_id' => (string) Str::uuid7(),
            'family_id' => Family::factory(),
            'family_member_id' => null,
            'entity_type' => 'child',
            'entity_id' => (string) Str::uuid7(),
            'action' => SyncAction::Create,
            'occurred_at' => now(),
            'payload' => [],
            'status' => SyncStatus::Accepted,
        ];
    }
}
