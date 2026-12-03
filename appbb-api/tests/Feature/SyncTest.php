<?php

namespace Tests\Feature;

use App\Enums\SyncStatus;
use App\Models\CareRecord;
use App\Models\Child;
use App\Models\ChildPermission;
use App\Models\Family;
use App\Models\FamilyMember;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class SyncTest extends TestCase
{
    use RefreshDatabase;

    public function test_pushing_a_child_operation_is_idempotent(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $operation = $this->childOperation($family, [
            'payload' => ['name' => 'Lucía', 'birthDate' => '2025-06-01'],
        ]);

        $this->actingAsMember($owner)
            ->postJson('/api/v1/sync/push', ['operations' => [$operation]])
            ->assertOk()
            ->assertJsonPath('results.0.operationId', $operation['operationId'])
            ->assertJsonPath('results.0.status', 'accepted');

        $this->assertDatabaseHas('children', ['public_id' => $operation['entityId']]);

        $this->actingAsMember($owner)
            ->postJson('/api/v1/sync/push', ['operations' => [$operation]])
            ->assertOk()
            ->assertJsonPath('results.0.status', 'already_processed');

        $this->assertDatabaseCount('children', 1);
        $this->assertDatabaseCount('sync_operations', 1);
    }

    public function test_unsupported_entity_types_are_recorded_as_rejected(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $operation = $this->childOperation($family, [
            'entityType' => 'diaper_change',
            'payload' => ['type' => 'wet'],
        ]);

        $this->actingAsMember($owner)
            ->postJson('/api/v1/sync/push', ['operations' => [$operation]])
            ->assertOk()
            ->assertJsonPath('results.0.status', 'rejected');

        $this->assertDatabaseHas('sync_operations', [
            'operation_id' => $operation['operationId'],
            'status' => SyncStatus::Rejected->value,
        ]);

        $this->actingAsMember($owner)
            ->getJson('/api/v1/sync/pull?familyId='.$family->public_id)
            ->assertOk()
            ->assertJsonCount(0, 'changes');
    }

    public function test_pushing_a_care_record_persists_and_returns_it_through_sync(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();
        $operation = [
            'operationId' => (string) Str::uuid7(),
            'familyId' => $family->public_id,
            'entityType' => 'diaper_change',
            'entityId' => (string) Str::uuid7(),
            'action' => 'create',
            'occurredAt' => now()->toISOString(),
            'payload' => [
                'childId' => $child->public_id,
                'type' => 'wet',
                'occurredAt' => now()->toISOString(),
            ],
        ];

        $this->actingAsMember($owner)
            ->postJson('/api/v1/sync/push', ['operations' => [$operation]])
            ->assertOk()
            ->assertJsonPath('results.0.status', 'accepted');

        $this->assertDatabaseHas('care_records', [
            'public_id' => $operation['entityId'],
            'type' => 'diaper_change',
            'child_id' => $child->getKey(),
        ]);

        $this->actingAsMember($owner)
            ->getJson('/api/v1/sync/pull?familyId='.$family->public_id)
            ->assertOk()
            ->assertJsonPath('changes.0.payload.childId', $child->public_id);
    }

    public function test_timeline_returns_non_voided_family_records(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();
        CareRecord::factory()->for($family)->for($child)->create([
            'type' => 'growth_measurement',
            'payload' => ['weightGrams' => 6500],
            'occurred_at' => now(),
        ]);

        $this->actingAsMember($owner)
            ->getJson('/api/v1/timeline?familyId='.$family->public_id.'&childId='.$child->public_id)
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.type', 'growth_measurement')
            ->assertJsonPath('data.0.childId', $child->public_id);
    }

    public function test_care_record_endpoints_create_and_list_a_child_record(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();
        $recordId = (string) Str::uuid7();

        $this->actingAsMember($owner)
            ->postJson('/api/v1/children/'.$child->public_id.'/diaper-changes', [
                'id' => $recordId,
                'type' => 'wet',
                'occurredAt' => now()->toISOString(),
            ])
            ->assertCreated()
            ->assertJsonPath('id', $recordId);

        $this->actingAsMember($owner)
            ->getJson('/api/v1/children/'.$child->public_id.'/diaper-changes')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $recordId);
    }

    public function test_breastfeeding_records_include_their_duration(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();
        $startedAt = now()->subMinutes(12);
        $endedAt = now();

        $this->actingAsMember($owner)
            ->postJson('/api/v1/children/'.$child->public_id.'/breastfeeding-sessions', [
                'id' => (string) Str::uuid7(),
                'startedAt' => $startedAt->toISOString(),
                'endedAt' => $endedAt->toISOString(),
                'segments' => [[
                    'id' => (string) Str::uuid7(),
                    'side' => 'left',
                    'startedAt' => $startedAt->toISOString(),
                    'endedAt' => $endedAt->toISOString(),
                ]],
            ])
            ->assertCreated()
            ->assertJsonPath('durationSeconds', 720);
    }

    public function test_bottle_volume_cannot_exceed_the_volume_offered(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();

        $this->actingAsMember($owner)
            ->postJson('/api/v1/children/'.$child->public_id.'/bottle-feedings', [
                'id' => (string) Str::uuid7(),
                'type' => 'formula',
                'offeredMl' => 90,
                'consumedMl' => 100,
                'occurredAt' => now()->toISOString(),
            ])
            ->assertUnprocessable();
    }

    public function test_invalid_child_payloads_are_rejected_without_creating_profiles(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $operation = $this->childOperation($family, [
            'payload' => ['birthDate' => '2025-06-01'],
        ]);

        $this->actingAsMember($owner)
            ->postJson('/api/v1/sync/push', ['operations' => [$operation]])
            ->assertOk()
            ->assertJsonPath('results.0.status', 'rejected');

        $this->assertDatabaseCount('children', 0);
    }

    public function test_a_caregiver_cannot_push_child_changes(): void
    {
        $family = Family::factory()->create();
        $caregiver = User::factory()->create();
        FamilyMember::factory()->caregiver()->for($family)->for($caregiver)->create();
        $operation = $this->childOperation($family, [
            'payload' => ['name' => 'Lucía', 'birthDate' => '2025-06-01'],
        ]);

        $this->actingAsMember($caregiver)
            ->postJson('/api/v1/sync/push', ['operations' => [$operation]])
            ->assertOk()
            ->assertJsonPath('results.0.status', 'rejected');

        $this->assertDatabaseCount('children', 0);
    }

    public function test_a_caregiver_with_write_permission_can_push_care_records(): void
    {
        $family = Family::factory()->create();
        $child = Child::factory()->for($family)->create();
        $caregiver = User::factory()->create();
        $member = FamilyMember::factory()->caregiver()->for($family)->for($caregiver)->create();
        ChildPermission::query()->create([
            'child_id' => $child->getKey(),
            'family_member_id' => $member->getKey(),
            'can_view' => true,
            'can_create' => true,
            'can_edit' => true,
        ]);

        $operation = [
            'operationId' => (string) Str::uuid7(),
            'familyId' => $family->public_id,
            'entityType' => 'bottle_feeding',
            'entityId' => (string) Str::uuid7(),
            'action' => 'create',
            'occurredAt' => now()->toISOString(),
            'payload' => [
                'childId' => $child->public_id,
                'type' => 'formula',
                'offeredMl' => 120,
                'consumedMl' => 90,
                'milkLotId' => null,
                'occurredAt' => now()->toISOString(),
            ],
        ];

        $this->actingAsMember($caregiver)
            ->postJson('/api/v1/sync/push', ['operations' => [$operation]])
            ->assertOk()
            ->assertJsonPath('results.0.status', 'accepted');

        $this->assertDatabaseHas('care_records', [
            'public_id' => $operation['entityId'],
            'type' => 'bottle_feeding',
            'child_id' => $child->getKey(),
        ]);
    }

    public function test_operations_for_a_foreign_family_are_not_found(): void
    {
        [$owner] = $this->ownerWithFamily();
        $foreignFamily = Family::factory()->create();

        $this->actingAsMember($owner)
            ->postJson('/api/v1/sync/push', [
                'operations' => [$this->childOperation($foreignFamily)],
            ])
            ->assertNotFound();
    }

    public function test_pull_returns_accepted_changes_after_the_cursor(): void
    {
        [$owner, $family] = $this->ownerWithFamily();

        $first = $this->childOperation($family, [
            'payload' => ['name' => 'Primera', 'birthDate' => '2025-01-01'],
        ]);
        $second = $this->childOperation($family, [
            'payload' => ['name' => 'Segunda', 'birthDate' => '2025-02-02'],
        ]);

        $this->actingAsMember($owner)
            ->postJson('/api/v1/sync/push', ['operations' => [$first, $second]])
            ->assertOk();

        $initial = $this->actingAsMember($owner)
            ->getJson('/api/v1/sync/pull?familyId='.$family->public_id)
            ->assertOk()
            ->assertJsonCount(2, 'changes')
            ->assertJsonPath('changes.0.entityType', 'child')
            ->assertJsonPath('changes.0.entityId', $first['entityId']);

        $cursor = $initial->json('nextCursor');
        $this->assertNotSame('0', (string) $cursor);

        $this->actingAsMember($owner)
            ->getJson('/api/v1/sync/pull?familyId='.$family->public_id.'&cursor='.$cursor)
            ->assertOk()
            ->assertJsonCount(0, 'changes')
            ->assertJsonPath('nextCursor', (string) $cursor);

        $third = $this->childOperation($family, [
            'payload' => ['name' => 'Tercera', 'birthDate' => '2025-03-03'],
        ]);

        $this->actingAsMember($owner)
            ->postJson('/api/v1/sync/push', ['operations' => [$third]])
            ->assertOk();

        $this->actingAsMember($owner)
            ->getJson('/api/v1/sync/pull?familyId='.$family->public_id.'&cursor='.$cursor)
            ->assertOk()
            ->assertJsonCount(1, 'changes')
            ->assertJsonPath('changes.0.entityId', $third['entityId']);
    }

    public function test_an_outdated_update_returns_a_conflict_with_the_server_version(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create([
            'name' => 'Servidor',
            'updated_at' => now()->addHour(),
        ]);

        $operation = [
            'operationId' => (string) Str::uuid7(),
            'familyId' => $family->public_id,
            'entityType' => 'child',
            'entityId' => $child->public_id,
            'action' => 'update',
            'occurredAt' => now()->toISOString(),
            'payload' => [
                'name' => 'Cliente',
                'updatedAt' => now()->subHour()->toISOString(),
            ],
        ];

        $this->actingAsMember($owner)
            ->postJson('/api/v1/sync/push', ['operations' => [$operation]])
            ->assertOk()
            ->assertJsonPath('results.0.status', 'conflict')
            ->assertJsonPath('results.0.conflict.serverVersion.name', 'Servidor');

        $this->assertSame('Servidor', $child->fresh()->name);
    }

    public function test_pull_requires_a_family_id(): void
    {
        [$owner] = $this->ownerWithFamily();

        $this->actingAsMember($owner)
            ->getJson('/api/v1/sync/pull')
            ->assertUnprocessable()
            ->assertJsonPath('code', 'VALIDATION_ERROR');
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

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function childOperation(Family $family, array $overrides = []): array
    {
        return array_merge([
            'operationId' => (string) Str::uuid7(),
            'familyId' => $family->public_id,
            'entityType' => 'child',
            'entityId' => (string) Str::uuid7(),
            'action' => 'create',
            'occurredAt' => now()->toISOString(),
            'payload' => ['name' => 'Lucía', 'birthDate' => '2025-06-01'],
        ], $overrides);
    }

    private function actingAsMember(User $user): static
    {
        return $this->withoutMiddleware(ValidateCsrfToken::class)
            ->withHeader('Origin', 'http://localhost')
            ->actingAs($user, 'sanctum')
            ->withSession([]);
    }
}
