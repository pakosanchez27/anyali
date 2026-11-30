<?php

namespace Database\Factories;

use App\Models\CareRecord;
use App\Models\Child;
use App\Models\Family;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<CareRecord>
 */
class CareRecordFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'public_id' => fake()->uuid(),
            'family_id' => Family::factory(),
            'child_id' => Child::factory(),
            'type' => 'diaper_change',
            'occurred_at' => now(),
            'payload' => ['type' => 'wet'],
        ];
    }
}
