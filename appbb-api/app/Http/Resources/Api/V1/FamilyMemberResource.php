<?php

namespace App\Http\Resources\Api\V1;

use App\Enums\FamilyRole;
use App\Models\FamilyMember;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read FamilyMember $resource
 */
class FamilyMemberResource extends JsonResource
{
    public static $wrap = null;

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->public_id,
            'familyId' => $this->family->public_id,
            'email' => $this->email,
            'displayName' => $this->display_name,
            'role' => $this->role instanceof FamilyRole ? $this->role->value : $this->role,
            'status' => $this->status->value,
            'childIds' => $this->accessibleChildIds(),
            'createdAt' => $this->created_at?->toISOString(),
        ];
    }

    /**
     * @return array<int, string>
     */
    private function accessibleChildIds(): array
    {
        if ($this->role instanceof FamilyRole && $this->role->canManageFamily()) {
            return $this->family->children
                ->whereNull('archived_at')
                ->pluck('public_id')
                ->all();
        }

        return $this->childPermissions
            ->filter(fn ($permission): bool => $permission->can_view
                && $permission->child !== null
                && $permission->child->archived_at === null)
            ->map(fn ($permission): string => $permission->child->public_id)
            ->values()
            ->all();
    }
}
