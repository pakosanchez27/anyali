<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\FamilyRole;
use App\Enums\MemberStatus;
use App\Http\Requests\Api\V1\InvitationCreateRequest;
use App\Http\Requests\Api\V1\MemberUpdateRequest;
use App\Http\Resources\Api\V1\FamilyMemberResource;
use App\Models\Family;
use App\Models\FamilyMember;
use App\Models\User;
use App\Notifications\FamilyInvitationNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;

class FamilyMemberController extends ApiController
{
    public function index(Request $request, Family $family): AnonymousResourceCollection
    {
        $this->membership($family, $request);

        return FamilyMemberResource::collection(
            $family->members()
                ->with(['family.children', 'childPermissions.child'])
                ->orderBy('created_at')
                ->get(),
        );
    }

    public function store(InvitationCreateRequest $request, Family $family): JsonResponse
    {
        $this->membership($family, $request);

        Gate::authorize('manageMembers', $family);

        $member = DB::transaction(function () use ($request, $family): FamilyMember {
            $member = $family->members()->create([
                'email' => strtolower((string) $request->validated('email')),
                'display_name' => null,
                'role' => FamilyRole::from($request->validated('role')),
                'status' => MemberStatus::Invited,
                'invited_at' => now(),
            ]);

            $user = User::query()
                ->whereRaw('LOWER(email) = ?', [$member->email])
                ->first();

            if ($user instanceof User) {
                $member->accept($user);
            }

            $this->grantDefaultPermissions($family, $member, $request->input('childIds', []));

            return $member;
        });

        if ($member->status === MemberStatus::Invited) {
            Notification::route('mail', $member->email)->notify(new FamilyInvitationNotification($family, $member->role, $member->email));
        }

        return (new FamilyMemberResource($this->loadMember($member)))->response()->setStatusCode(201);
    }

    public function update(MemberUpdateRequest $request, Family $family, FamilyMember $member): FamilyMemberResource
    {
        $actor = $this->membership($family, $request);

        Gate::authorize('manageMembers', $family);

        $role = FamilyRole::from($request->validated('role'));

        if (($member->isOwner() || $role === FamilyRole::Owner) && ! $actor->isOwner()) {
            abort(403, 'Solo la persona propietaria puede gestionar el rol de propietario.');
        }

        if ($member->isOwner() && $role !== FamilyRole::Owner && $this->ownerCount($family) <= 1) {
            throw ValidationException::withMessages([
                'role' => 'La familia necesita al menos una persona propietaria.',
            ]);
        }

        $member->forceFill(['role' => $role])->save();

        if ($role !== FamilyRole::Caregiver) {
            $member->childPermissions()->delete();
        }

        return new FamilyMemberResource($this->loadMember($member));
    }

    public function destroy(Request $request, Family $family, FamilyMember $member): Response
    {
        $actor = $this->membership($family, $request);

        Gate::authorize('manageMembers', $family);

        if ($member->isOwner() && $this->ownerCount($family) <= 1) {
            throw ValidationException::withMessages([
                'member' => 'No puedes eliminar a la última persona propietaria.',
            ]);
        }

        if ($member->isOwner() && ! $actor->isOwner()) {
            abort(403, 'Solo la persona propietaria puede eliminar a otra persona propietaria.');
        }

        $member->delete();

        return response()->noContent();
    }

    /**
     * @param  array<int, string>  $childIds
     */
    private function grantDefaultPermissions(Family $family, FamilyMember $member, array $childIds): void
    {
        if ($member->role->canManageFamily() || $childIds === []) {
            return;
        }

        $family->children()
            ->whereIn('public_id', $childIds)
            ->get()
            ->each(fn ($child) => $child->permissions()->updateOrCreate(
                ['family_member_id' => $member->getKey()],
                ['can_view' => true, 'can_create' => false, 'can_edit' => false],
            ));
    }

    private function ownerCount(Family $family): int
    {
        return $family->members()->where('role', FamilyRole::Owner->value)->count();
    }

    private function loadMember(FamilyMember $member): FamilyMember
    {
        return $member->load(['family.children', 'childPermissions.child']);
    }
}
