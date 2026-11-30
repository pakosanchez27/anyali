<?php

namespace Database\Factories;

use App\Models\Child;
use App\Models\ChildPermission;
use App\Models\FamilyMember;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ChildPermission>
 */
class ChildPermissionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'child_id' => Child::factory(),
            'family_member_id' => FamilyMember::factory(),
            'can_view' => true,
            'can_create' => false,
            'can_edit' => false,
        ];
    }
}
