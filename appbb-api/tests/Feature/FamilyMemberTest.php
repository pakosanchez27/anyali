<?php

namespace Tests\Feature;

use App\Enums\MemberStatus;
use App\Models\Child;
use App\Models\Family;
use App\Models\FamilyMember;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class FamilyMemberTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_owner_invites_a_caregiver_with_access_to_selected_children(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();

        $response = $this->actingAsMember($owner)->postJson('/api/v1/families/'.$family->public_id.'/members', [
            'email' => 'Cuidador@Example.com',
            'role' => 'caregiver',
            'childIds' => [$child->public_id],
        ]);

        $response->assertCreated()
            ->assertJsonPath('email', 'cuidador@example.com')
            ->assertJsonPath('role', 'caregiver')
            ->assertJsonPath('status', 'invited')
            ->assertJsonPath('childIds', [$child->public_id]);

        $member = FamilyMember::query()->where('email', 'cuidador@example.com')->firstOrFail();

        $this->assertDatabaseHas('child_permissions', [
            'child_id' => $child->getKey(),
            'family_member_id' => $member->getKey(),
            'can_view' => true,
            'can_create' => false,
            'can_edit' => false,
        ]);
    }

    public function test_an_invitation_is_activated_when_the_matching_user_registers(): void
    {
        Notification::fake();

        [$owner, $family] = $this->ownerWithFamily();

        $this->actingAsMember($owner)
            ->postJson('/api/v1/families/'.$family->public_id.'/members', [
                'email' => 'nueva@example.com',
                'role' => 'caregiver',
            ])
            ->assertCreated()
            ->assertJsonPath('status', 'invited');

        $this->withoutMiddleware(ValidateCsrfToken::class)
            ->withHeader('Origin', 'http://localhost')
            ->withSession([])
            ->postJson('/api/v1/auth/register', [
                'displayName' => 'Nueva Cuidadora',
                'email' => 'nueva@example.com',
                'password' => 'password-segura',
                'passwordConfirmation' => 'password-segura',
            ])
            ->assertCreated();

        $member = FamilyMember::query()->where('email', 'nueva@example.com')->firstOrFail();

        $this->assertSame(MemberStatus::Active, $member->status);
        $this->assertNotNull($member->user_id);
        $this->assertSame('Nueva Cuidadora', $member->display_name);
    }

    public function test_the_same_email_cannot_be_invited_twice(): void
    {
        [$owner, $family] = $this->ownerWithFamily();

        $this->actingAsMember($owner)
            ->postJson('/api/v1/families/'.$family->public_id.'/members', [
                'email' => 'repetida@example.com',
                'role' => 'caregiver',
            ])
            ->assertCreated();

        $this->actingAsMember($owner)
            ->postJson('/api/v1/families/'.$family->public_id.'/members', [
                'email' => 'REPETIDA@example.com',
                'role' => 'caregiver',
            ])
            ->assertUnprocessable()
            ->assertJsonStructure(['fields' => ['email']]);
    }

    public function test_only_owners_and_admins_can_invite_or_change_members(): void
    {
        $family = Family::factory()->create();
        $caregiver = User::factory()->create();
        FamilyMember::factory()->caregiver()->for($family)->for($caregiver)->create();

        $this->actingAsMember($caregiver)
            ->postJson('/api/v1/families/'.$family->public_id.'/members', [
                'email' => 'otra@example.com',
                'role' => 'caregiver',
            ])
            ->assertForbidden();

        $this->actingAsMember($caregiver)
            ->getJson('/api/v1/families/'.$family->public_id.'/members')
            ->assertOk();
    }

    public function test_the_last_owner_cannot_be_demoted_or_removed(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $membership = $family->membershipFor($owner);

        $this->actingAsMember($owner)
            ->patchJson('/api/v1/families/'.$family->public_id.'/members/'.$membership->public_id, [
                'role' => 'admin',
            ])
            ->assertUnprocessable()
            ->assertJsonStructure(['fields' => ['role']]);

        $this->actingAsMember($owner)
            ->deleteJson('/api/v1/families/'.$family->public_id.'/members/'.$membership->public_id)
            ->assertUnprocessable()
            ->assertJsonStructure(['fields' => ['member']]);
    }

    public function test_an_owner_can_promote_a_caregiver_and_removes_their_child_permissions(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();
        $caregiver = User::factory()->create();
        $member = FamilyMember::factory()->caregiver()->for($family)->for($caregiver)->create();
        $child->permissions()->create([
            'family_member_id' => $member->getKey(),
            'can_view' => true,
            'can_create' => true,
            'can_edit' => false,
        ]);

        $this->actingAsMember($owner)
            ->patchJson('/api/v1/families/'.$family->public_id.'/members/'.$member->public_id, [
                'role' => 'admin',
            ])
            ->assertOk()
            ->assertJsonPath('role', 'admin')
            ->assertJsonPath('childIds', [$child->public_id]);

        $this->assertDatabaseMissing('child_permissions', ['family_member_id' => $member->getKey()]);
    }

    public function test_removing_a_member_revokes_their_family_access(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $caregiver = User::factory()->create();
        $member = FamilyMember::factory()->caregiver()->for($family)->for($caregiver)->create();

        $this->actingAsMember($owner)
            ->deleteJson('/api/v1/families/'.$family->public_id.'/members/'.$member->public_id)
            ->assertNoContent();

        $this->actingAsMember($caregiver)
            ->getJson('/api/v1/families/'.$family->public_id)
            ->assertNotFound();
    }

    public function test_child_permissions_are_defined_by_managers_only(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();
        $caregiver = User::factory()->create();
        $member = FamilyMember::factory()->caregiver()->for($family)->for($caregiver)->create();
        $admin = User::factory()->create();
        $adminMember = FamilyMember::factory()->admin()->for($family)->for($admin)->create();

        $this->actingAsMember($owner)
            ->putJson($this->permissionUrl($family, $child, $member), [
                'canView' => true,
                'canCreate' => true,
                'canEdit' => false,
            ])
            ->assertOk()
            ->assertJsonPath('canView', true)
            ->assertJsonPath('canCreate', true)
            ->assertJsonPath('canEdit', false);

        $this->actingAsMember($owner)
            ->putJson($this->permissionUrl($family, $child, $adminMember), [
                'canView' => true,
                'canCreate' => false,
                'canEdit' => false,
            ])
            ->assertUnprocessable();

        $this->actingAsMember($caregiver)
            ->putJson($this->permissionUrl($family, $child, $member), [
                'canView' => false,
                'canCreate' => false,
                'canEdit' => false,
            ])
            ->assertForbidden();
    }

    public function test_permissions_require_view_when_create_or_edit_is_granted(): void
    {
        [$owner, $family] = $this->ownerWithFamily();
        $child = Child::factory()->for($family)->create();
        $member = FamilyMember::factory()->caregiver()->for($family)->for(User::factory())->create();

        $this->actingAsMember($owner)
            ->putJson($this->permissionUrl($family, $child, $member), [
                'canView' => false,
                'canCreate' => true,
                'canEdit' => false,
            ])
            ->assertUnprocessable()
            ->assertJsonStructure(['fields' => ['canView']]);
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

    private function permissionUrl(Family $family, Child $child, FamilyMember $member): string
    {
        return '/api/v1/families/'.$family->public_id.'/children/'.$child->public_id.'/permissions/'.$member->public_id;
    }

    private function actingAsMember(User $user): static
    {
        return $this->withoutMiddleware(ValidateCsrfToken::class)
            ->withHeader('Origin', 'http://localhost')
            ->actingAs($user, 'sanctum')
            ->withSession([]);
    }
}
