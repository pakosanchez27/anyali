<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Api\V1\SyncPushRequest;
use App\Models\Family;
use App\Sync\SyncEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SyncController extends ApiController
{
    public function __construct(private readonly SyncEngine $engine) {}

    public function push(SyncPushRequest $request): JsonResponse
    {
        /** @var array<int, array<string, mixed>> $operations */
        $operations = $request->validated('operations');
        $families = [];
        $results = [];

        foreach ($operations as $operation) {
            $familyId = (string) $operation['familyId'];

            $families[$familyId] ??= $request->user()
                ->activeFamilies()
                ->where('families.public_id', $familyId)
                ->first();

            /** @var Family|null $family */
            $family = $families[$familyId];

            abort_unless($family instanceof Family, 404);

            $results[] = $this->engine->push($family, $request->user(), $operation);
        }

        return response()->json(['results' => $results]);
    }

    public function pull(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'familyId' => ['required', 'uuid'],
            'cursor' => ['nullable', 'string', 'max:64'],
        ]);

        /** @var Family|null $family */
        $family = $request->user()
            ->activeFamilies()
            ->where('families.public_id', $validated['familyId'])
            ->first();

        abort_unless($family instanceof Family, 404);

        return response()->json($this->engine->pull($family, $validated['cursor'] ?? null));
    }
}
