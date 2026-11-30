<?php

namespace App\Http\Resources\Api\V1;

use App\Models\SyncOperation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @property-read SyncOperation $resource
 */
class SyncOperationResource extends JsonResource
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
            'operationId' => $this->operation_id,
            'familyId' => $this->family->public_id,
            'entityType' => $this->entity_type,
            'entityId' => $this->entity_id,
            'action' => $this->action->value,
            'occurredAt' => $this->occurred_at->toISOString(),
            'payload' => $this->payload ?? [],
        ];
    }
}
