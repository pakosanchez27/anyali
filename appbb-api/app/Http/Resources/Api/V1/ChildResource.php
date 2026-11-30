<?php

namespace App\Http\Resources\Api\V1;

use App\Models\Child;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read Child $resource
 */
class ChildResource extends JsonResource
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
            'name' => $this->name,
            'birthDate' => $this->birth_date?->format('Y-m-d'),
            'sex' => $this->sex,
            'feedingMethods' => $this->feeding_methods ?? [],
            'activeModules' => $this->active_modules ?? [],
            'preferences' => $this->preferences ?? Child::DEFAULT_PREFERENCES,
            'archivedAt' => $this->archived_at?->toISOString(),
            'createdAt' => $this->created_at?->toISOString(),
            'updatedAt' => $this->updated_at?->toISOString(),
        ];
    }
}
