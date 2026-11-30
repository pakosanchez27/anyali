<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Resources\Api\V1\CareRecordResource;
use App\Models\Child;
use App\Sync\SyncEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class CareRecordController extends ApiController
{
    /** @var array<string, string> */
    public const ROUTE_TYPES = [
        'breastfeeding-sessions' => 'breastfeeding_session',
        'bottle-feedings' => 'bottle_feeding',
        'sleep-sessions' => 'sleep_session',
        'growth-measurements' => 'growth_measurement',
        'diaper-changes' => 'diaper_change',
        'complementary-feedings' => 'complementary_feeding',
        'health-entries' => 'health_entry',
        'milk-lots' => 'milk_lot',
    ];

    public function __construct(private readonly SyncEngine $engine) {}

    public function index(Request $request, Child $child, string $recordType): AnonymousResourceCollection
    {
        $this->membership($child->family, $request);
        $type = $this->type($recordType);
        $validated = $request->validate(['cursor' => ['nullable', 'integer', 'min:0'], 'limit' => ['nullable', 'integer', 'min:1', 'max:100']]);
        $limit = $validated['limit'] ?? 30;

        $records = $child->careRecords()
            ->where('type', $type)
            ->whereNull('voided_at')
            ->when($validated['cursor'] ?? null, fn ($query, int $cursor) => $query->where('id', '<', $cursor))
            ->latest('id')
            ->limit($limit)
            ->get();

        return CareRecordResource::collection($records);
    }

    public function store(Request $request, Child $child, string $recordType): JsonResponse
    {
        $this->membership($child->family, $request);
        $type = $this->type($recordType);
        $request->validate(['id' => ['required', 'uuid']]);

        $operation = [
            'operationId' => (string) Str::uuid7(),
            'familyId' => $child->family->public_id,
            'entityType' => $type,
            'entityId' => $request->string('id')->toString(),
            'action' => 'create',
            'occurredAt' => now()->toISOString(),
            'payload' => [...$request->except('id'), 'childId' => $child->public_id],
        ];
        $result = $this->engine->push($child->family, $request->user(), $operation);

        if ($result['status'] !== 'accepted' && $result['status'] !== 'already_processed') {
            throw ValidationException::withMessages(['record' => 'El registro no cumple las reglas del módulo.']);
        }

        $record = $child->careRecords()->where('public_id', $operation['entityId'])->firstOrFail();

        return (new CareRecordResource($record->loadMissing('child')))->response()->setStatusCode(201);
    }

    public function discard(Request $request, Child $child, string $lotId): CareRecordResource
    {
        $this->membership($child->family, $request);
        $request->validate(['reason' => ['required', 'string', 'min:1', 'max:500']]);

        $result = $this->engine->push($child->family, $request->user(), [
            'operationId' => (string) Str::uuid7(),
            'familyId' => $child->family->public_id,
            'entityType' => 'milk_lot',
            'entityId' => $lotId,
            'action' => 'void',
            'occurredAt' => now()->toISOString(),
            'payload' => ['childId' => $child->public_id, 'discardReason' => $request->string('reason')->toString()],
        ]);

        if ($result['status'] !== 'accepted') {
            throw ValidationException::withMessages(['lotId' => 'El lote no puede descartarse.']);
        }

        return new CareRecordResource($child->careRecords()->where('public_id', $lotId)->firstOrFail()->loadMissing('child'));
    }

    private function type(string $recordType): string
    {
        abort_unless(array_key_exists($recordType, self::ROUTE_TYPES), 404);

        return self::ROUTE_TYPES[$recordType];
    }
}
