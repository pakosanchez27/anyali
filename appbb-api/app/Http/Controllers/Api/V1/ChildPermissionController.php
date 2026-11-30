<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Api\V1\ChildPermissionUpdateRequest;
use App\Http\Resources\Api\V1\ChildPermissionResource;
use App\Models\Child;
use App\Models\Family;
use App\Models\FamilyMember;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ChildPermissionController extends ApiController
{
    public function update(ChildPermissionUpdateRequest $request, Family $family, string $childId, string $memberId): JsonResponse
    {
        $this->membership($family, $request);

        Gate::authorize('manageMembers', $family);

        /** @var Child $child */
        $child = $family->children()->where('public_id', $childId)->firstOrFail();

        /** @var FamilyMember $member */
        $member = $family->members()->where('public_id', $memberId)->firstOrFail();

        if ($member->role->canManageFamily()) {
            throw ValidationException::withMessages([
                'memberId' => 'Las personas administradoras ya tienen acceso completo a los perfiles.',
            ]);
        }

        $permission = $child->permissions()->updateOrCreate(
            ['family_member_id' => $member->getKey()],
            [
                'can_view' => $request->boolean('canView'),
                'can_create' => $request->boolean('canCreate'),
                'can_edit' => $request->boolean('canEdit'),
            ],
        );

        return (new ChildPermissionResource($permission->load(['child.family', 'member'])))
            ->response()
            ->setStatusCode(200);
    }
}
