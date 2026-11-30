<?php

namespace App\Http\Resources\Api\V1;

use App\Models\ChildPermission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read ChildPermission $resource
 */
class ChildPermissionResource extends JsonResource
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
            'familyId' => $this->child->family->public_id,
            'childId' => $this->child->public_id,
            'memberId' => $this->member->public_id,
            'canView' => $this->can_view,
            'canCreate' => $this->can_create,
            'canEdit' => $this->can_edit,
        ];
    }
}
