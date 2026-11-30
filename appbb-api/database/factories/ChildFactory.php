<?php

namespace Database\Factories;

use App\Models\Child;
use App\Models\Family;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Child>
 */
class ChildFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'family_id' => Family::factory(),
            'name' => fake()->firstName(),
            'birth_date' => fake()->dateTimeBetween('-3 years', 'now')->format('Y-m-d'),
            'sex' => fake()->randomElement(['female', 'male', 'intersex', 'undisclosed']),
            'feeding_methods' => ['breastfeeding'],
            'active_modules' => ['breastfeeding', 'diaper', 'sleep'],
            'preferences' => Child::DEFAULT_PREFERENCES,
            'archived_at' => null,
        ];
    }

    public function archived(): static
    {
        return $this->state(fn (array $attributes): array => [
            'archived_at' => now(),
        ]);
    }
}
