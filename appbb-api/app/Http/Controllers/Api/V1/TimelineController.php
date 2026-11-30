<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\CareRecord;
use App\Models\Family;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TimelineController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'familyId' => ['required', 'uuid'],
            'childId' => ['nullable', 'uuid'],
            'type' => ['nullable', 'string', 'max:60'],
            'cursor' => ['nullable', 'integer', 'min:0'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        /** @var Family|null $family */
        $family = $request->user()->activeFamilies()->where('families.public_id', $validated['familyId'])->first();
        abort_unless($family instanceof Family, 404);

        $limit = $validated['limit'] ?? 30;
        $records = CareRecord::query()
            ->with('child:id,public_id')
            ->whereBelongsTo($family)
            ->whereNull('voided_at')
            ->when($validated['childId'] ?? null, fn ($query, string $childId) => $query->whereHas('child', fn ($childQuery) => $childQuery->where('public_id', $childId)))
            ->when($validated['type'] ?? null, fn ($query, string $type) => $query->where('type', $type))
            ->when($validated['cursor'] ?? null, fn ($query, int $cursor) => $query->where('id', '<', $cursor))
            ->orderByDesc('id')
            ->limit($limit)
            ->get();

        return response()->json([
            'data' => $records->map(fn (CareRecord $record): array => [
                'id' => $record->public_id,
                'familyId' => $family->public_id,
                'childId' => $record->child->public_id,
                'type' => $record->type,
                'occurredAt' => $record->occurred_at->toISOString(),
                'payload' => $record->payload,
                'syncState' => 'synced',
            ])->all(),
            'nextCursor' => $records->count() === $limit ? (string) $records->last()->getKey() : null,
        ]);
    }
}
