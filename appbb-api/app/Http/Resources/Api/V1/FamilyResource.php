<?php

namespace App\Http\Resources\Api\V1;

use App\Enums\FamilyRole;
use App\Models\Family;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read Family $resource
 */
class FamilyResource extends JsonResource
{
    public static $wrap = null;

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $role = $this->pivot?->role ?? $this->roleFor($request->user());

        return [
            'id' => $this->public_id,
            'name' => $this->name,
            'timezone' => $this->timezone,
            'countryCode' => $this->country_code,
            'role' => $role instanceof FamilyRole ? $role->value : $role,
            'dataResetAt' => $this->data_reset_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
            'updatedAt' => $this->updated_at?->toISOString(),
        ];
    }
}
