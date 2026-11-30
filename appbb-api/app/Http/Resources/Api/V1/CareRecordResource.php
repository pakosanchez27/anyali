<?php

namespace App\Http\Resources\Api\V1;

use App\Models\CareRecord;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

/** @property-read CareRecord $resource */
class CareRecordResource extends JsonResource
{
    public static $wrap = null;

    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $payload = $this->payload;

        if (in_array($this->type, ['breastfeeding_session', 'sleep_session'], true)) {
            $payload['durationSeconds'] = $this->durationSeconds($payload);
        }

        return [
            'id' => $this->public_id,
            'childId' => $this->child->public_id,
            ...$payload,
            'syncState' => 'synced',
            'createdAt' => $this->created_at?->toISOString(),
            'updatedAt' => $this->updated_at?->toISOString(),
            'voidedAt' => $this->voided_at?->toISOString(),
        ];
    }

    /** @param array<string, mixed> $payload */
    private function durationSeconds(array $payload): int
    {
        $startedAt = $payload['startedAt'] ?? null;
        $endedAt = $payload['endedAt'] ?? null;

        if (! is_string($startedAt) || ! is_string($endedAt)) {
            return 0;
        }

        return max(0, Carbon::parse($startedAt)->diffInSeconds(Carbon::parse($endedAt), false));
    }
}
