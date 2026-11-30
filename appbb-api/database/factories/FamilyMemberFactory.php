<?php

namespace Database\Factories;

use App\Enums\FamilyRole;
use App\Enums\MemberStatus;
use App\Models\Family;
use App\Models\FamilyMember;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<FamilyMember>
 */
class FamilyMemberFactory extends Factory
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
            'user_id' => User::factory(),
            'email' => fake()->unique()->safeEmail(),
            'display_name' => fake()->name(),
            'role' => FamilyRole::Caregiver,
            'status' => MemberStatus::Active,
            'invited_at' => now(),
            'accepted_at' => now(),
        ];
    }

    public function owner(): static
    {
        return $this->state(fn (array $attributes): array => [
            'role' => FamilyRole::Owner,
        ]);
    }

    public function admin(): static
    {
        return $this->state(fn (array $attributes): array => [
            'role' => FamilyRole::Admin,
        ]);
    }

    public function caregiver(): static
    {
        return $this->state(fn (array $attributes): array => [
            'role' => FamilyRole::Caregiver,
        ]);
    }

    public function invited(): static
    {
        return $this->state(fn (array $attributes): array => [
            'user_id' => null,
            'display_name' => null,
            'status' => MemberStatus::Invited,
            'accepted_at' => null,
        ]);
    }
}
