<?php

namespace Tests\Feature;

use App\Models\Child;
use App\Models\Family;
use App\Models\FamilyMember;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class ChildProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_manager_creates_a_child_profile_with_default_preferences(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $childId = (string) Str::uuid7();

        $response = $this->actingAsMember($owner)->postJson('/api/v1/families/'.$family->public_id.'/children', [
            'id' => $childId,
            'name' => 'Lucía',
            'birthDate' => '2025-06-01',
            'sex' => 'female',
        ]);

        $response->assertCreated()
            ->assertJsonPath('id', $childId)
            ->assertJsonPath('name', 'Lucía')
            ->assertJsonPath('birthDate', '2025-06-01')
            ->assertJsonPath('preferences', Child::DEFAULT_PREFERENCES)
            ->assertJsonPath('archivedAt', null);

        $this->assertDatabaseHas('children', ['public_id' => $childId, 'name' => 'Lucía']);
    }

    public function test_child_creation_is_idempotent_for_the_same_client_id(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $payload = [
            'id' => (string) Str::uuid7(),
            'name' => 'Mateo',
            'birthDate' => '2024-01-15',
        ];

        $this->actingAsMember($owner)
            ->postJson('/api/v1/families/'.$family->public_id.'/children', $payload)
            ->assertCreated();
        $this->actingAsMember($owner)
            ->postJson('/api/v1/families/'.$family->public_id.'/children', $payload)
            ->assertCreated();

        $this->assertDatabaseCount('children', 1);
    }

    public function test_a_caregiver_only_lists_children_they_can_view(): void
    {
        $family = Family::factory()->create();
        $caregiver = User::factory()->create();
        $member = FamilyMember::factory()->caregiver()->for($family)->for($caregiver)->create();
        $visible = Child::factory()->for($family)->create();
        $hidden = Child::factory()->for($family)->create();
        $visible->permissions()->create([
            'family_member_id' => $member->getKey(),
            'can_view' => true,
        ]);

        $response = $this->actingAsMember($caregiver)
            ->getJson('/api/v1/families/'.$family->public_id.'/children');

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $visible->public_id);

        $this->assertNotSame($visible->public_id, $hidden->public_id);
    }

    public function test_a_caregiver_cannot_create_update_or_archive_children(): void
    {
        $family = Family::factory()->create();
        $caregiver = User::factory()->create();
        $member = FamilyMember::factory()->caregiver()->for($family)->for($caregiver)->create();
        $child = Child::factory()->for($family)->create();
        $child->permissions()->create([
            'family_member_id' => $member->getKey(),
            'can_view' => true,
            'can_create' => true,
            'can_edit' => true,
        ]);

        $this->actingAsMember($caregiver)
            ->postJson('/api/v1/families/'.$family->public_id.'/children', [
                'id' => (string) Str::uuid7(),
                'name' => 'Nuevo',
                'birthDate' => '2025-01-01',
            ])
            ->assertForbidden();

        $this->actingAsMember($caregiver)
            ->patchJson('/api/v1/families/'.$family->public_id.'/children/'.$child->public_id, [
                'name' => 'Editado',
            ])
            ->assertForbidden();

        $this->actingAsMember($caregiver)
            ->deleteJson('/api/v1/families/'.$family->public_id.'/children/'.$child->public_id)
            ->assertForbidden();
    }

    public function test_a_manager_updates_the_profile_modules_and_preferences(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();

        $this->actingAsMember($owner)
            ->patchJson('/api/v1/families/'.$family->public_id.'/children/'.$child->public_id, [
                'name' => 'Lucía Actualizada',
                'activeModules' => ['breastfeeding', 'sleep'],
                'preferences' => [
                    'weightUnit' => 'lb',
                    'lengthUnit' => 'in',
                    'timeFormat' => 'h12',
                ],
            ])
            ->assertOk()
            ->assertJsonPath('name', 'Lucía Actualizada')
            ->assertJsonPath('activeModules', ['breastfeeding', 'sleep'])
            ->assertJsonPath('preferences.weightUnit', 'lb');
    }

    public function test_archiving_a_child_hides_it_from_active_lists(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();

        $this->actingAsMember($owner)
            ->deleteJson('/api/v1/families/'.$family->public_id.'/children/'.$child->public_id)
            ->assertNoContent();

        $this->assertNotNull($child->fresh()->archived_at);

        $this->actingAsMember($owner)
            ->getJson('/api/v1/families/'.$family->public_id.'/children')
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_a_child_from_another_family_is_not_found(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $otherFamily = Family::factory()->create();
        $foreignChild = Child::factory()->for($otherFamily)->create();

        $this->actingAsMember($owner)
            ->patchJson('/api/v1/families/'.$family->public_id.'/children/'.$foreignChild->public_id, [
                'name' => 'Intruso',
            ])
            ->assertNotFound();
    }

    /**
     * @return array{0: User, 1: Family}
     */
    private function ownerWithFamily(): array
    {
        $owner = User::factory()->create();
        $family = Family::factory()->create();
        FamilyMember::factory()->owner()->for($family)->for($owner)->create();

        return [$owner, $family];
    }

    private function actingAsMember(User $user): static
    {
        return $this->withoutMiddleware(ValidateCsrfToken::class)
            ->withHeader('Origin', 'http://localhost')
            ->actingAs($user, 'sanctum')
            ->withSession([]);
    }
}
