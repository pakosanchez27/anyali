<?php

namespace Tests\Feature;

use App\Enums\FamilyRole;
use App\Models\CareRecord;
use App\Models\Child;
use App\Models\Family;
use App\Models\FamilyMember;
use App\Models\SyncOperation;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class FamilyTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_user_creates_a_family_and_becomes_its_owner(): void
    {
        $user = User::factory()->create();
        $familyId = (string) Str::uuid7();

        $response = $this->actingAsMember($user)->postJson('/api/v1/families', [
            'id' => $familyId,
            'name' => 'Familia Sánchez',
            'timezone' => 'America/Mexico_City',
            'countryCode' => 'MX',
        ]);

        $response->assertCreated()
            ->assertJsonPath('id', $familyId)
            ->assertJsonPath('name', 'Familia Sánchez')
            ->assertJsonPath('countryCode', 'MX')
            ->assertJsonPath('role', 'owner');

        $family = Family::query()->where('public_id', $familyId)->firstOrFail();

        $this->assertDatabaseHas('family_members', [
            'family_id' => $family->getKey(),
            'user_id' => $user->getKey(),
            'role' => FamilyRole::Owner->value,
        ]);
    }

    public function test_family_creation_is_idempotent_for_the_same_client_id(): void
    {
        $user = User::factory()->create();
        $payload = [
            'id' => (string) Str::uuid7(),
            'name' => 'Familia Rivera',
            'timezone' => 'America/Mexico_City',
            'countryCode' => 'MX',
        ];

        $this->actingAsMember($user)->postJson('/api/v1/families', $payload)->assertCreated();
        $this->actingAsMember($user)->postJson('/api/v1/families', $payload)->assertCreated();

        $this->assertDatabaseCount('families', 1);
        $this->assertDatabaseCount('family_members', 1);
    }

    public function test_a_user_only_lists_the_families_where_they_are_an_active_member(): void
    {
        $user = User::factory()->create();
        $ownFamily = Family::factory()->create(['name' => 'Propia']);
        FamilyMember::factory()->owner()->for($ownFamily)->for($user)->create();

        $invitedFamily = Family::factory()->create(['name' => 'Invitada']);
        FamilyMember::factory()->invited()->for($invitedFamily)->create([
            'email' => $user->email,
        ]);

        Family::factory()->create(['name' => 'Ajena']);

        $response = $this->actingAsMember($user)->getJson('/api/v1/families');

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Propia')
            ->assertJsonPath('data.0.role', 'owner');
    }

    public function test_an_outsider_gets_not_found_for_a_family_they_do_not_belong_to(): void
    {
        $outsider = User::factory()->create();
        $family = Family::factory()->create();

        $this->actingAsMember($outsider)
            ->getJson('/api/v1/families/'.$family->public_id)
            ->assertNotFound()
            ->assertJsonPath('code', 'NOT_FOUND');

        $this->actingAsMember($outsider)
            ->patchJson('/api/v1/families/'.$family->public_id, ['name' => 'Intruso'])
            ->assertNotFound();
    }

    public function test_a_caregiver_cannot_update_family_settings_but_an_admin_can(): void
    {
        $family = Family::factory()->create();
        $caregiver = User::factory()->create();
        FamilyMember::factory()->caregiver()->for($family)->for($caregiver)->create();

        $this->actingAsMember($caregiver)
            ->patchJson('/api/v1/families/'.$family->public_id, ['name' => 'Sin permiso'])
            ->assertForbidden();

        $admin = User::factory()->create();
        FamilyMember::factory()->admin()->for($family)->for($admin)->create();

        $this->actingAsMember($admin)
            ->patchJson('/api/v1/families/'.$family->public_id, [
                'name' => 'Familia Actualizada',
                'timezone' => 'America/Tijuana',
            ])
            ->assertOk()
            ->assertJsonPath('name', 'Familia Actualizada')
            ->assertJsonPath('timezone', 'America/Tijuana')
            ->assertJsonPath('role', 'admin');
    }

    public function test_only_a_manager_can_reset_every_family_record(): void
    {
        $family = Family::factory()->create();
        $child = Child::factory()->for($family)->create();
        $owner = User::factory()->create();
        FamilyMember::factory()->owner()->for($family)->for($owner)->create();
        CareRecord::factory()->for($family)->for($child)->create();
        SyncOperation::factory()->for($family)->create(['entity_type' => 'diaper_change']);

        $caregiver = User::factory()->create();
        FamilyMember::factory()->caregiver()->for($family)->for($caregiver)->create();

        $this->actingAsMember($caregiver)
            ->deleteJson('/api/v1/families/'.$family->public_id.'/records')
            ->assertForbidden();

        $this->assertDatabaseCount('care_records', 1);

        $response = $this->actingAsMember($owner)
            ->deleteJson('/api/v1/families/'.$family->public_id.'/records')
            ->assertOk()
            ->assertJsonStructure(['resetAt']);

        $this->assertDatabaseCount('care_records', 0);
        $this->assertDatabaseCount('sync_operations', 0);
        $this->assertSame($response->json('resetAt'), $family->fresh()->data_reset_at?->toISOString());
        $this->assertDatabaseHas('children', ['id' => $child->id]);
        $this->assertDatabaseHas('family_members', ['family_id' => $family->id, 'user_id' => $caregiver->id]);

        $oldOperation = [
            'operationId' => (string) Str::uuid7(),
            'familyId' => $family->public_id,
            'entityType' => 'diaper_change',
            'entityId' => (string) Str::uuid7(),
            'action' => 'create',
            'occurredAt' => now()->subMinute()->toISOString(),
            'payload' => ['childId' => $child->public_id, 'type' => 'wet', 'occurredAt' => now()->toISOString()],
        ];
        $this->actingAsMember($owner)->postJson('/api/v1/sync/push', ['operations' => [$oldOperation]])
            ->assertOk()->assertJsonPath('results.0.status', 'rejected');
        $this->assertDatabaseMissing('care_records', ['public_id' => $oldOperation['entityId']]);
    }

    public function test_family_creation_validates_the_contract_payload(): void
    {
        $user = User::factory()->create();

        $this->actingAsMember($user)->postJson('/api/v1/families', [
            'id' => 'no-es-uuid',
            'name' => '',
            'timezone' => 'Planeta Equivocado',
            'countryCode' => 'MEX',
        ])->assertUnprocessable()
            ->assertJsonPath('code', 'VALIDATION_ERROR')
            ->assertJsonStructure(['fields' => ['id', 'name', 'timezone', 'countryCode']]);
    }

    private function actingAsMember(User $user): static
    {
        return $this->withoutMiddleware(ValidateCsrfToken::class)
            ->withHeader('Origin', 'http://localhost')
            ->actingAs($user, 'sanctum')
            ->withSession([]);
    }
}
