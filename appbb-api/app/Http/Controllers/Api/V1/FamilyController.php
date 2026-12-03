<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\FamilyRole;
use App\Enums\MemberStatus;
use App\Http\Requests\Api\V1\FamilyCreateRequest;
use App\Http\Requests\Api\V1\FamilyUpdateRequest;
use App\Http\Resources\Api\V1\FamilyResource;
use App\Models\Family;
use App\Models\FamilyMember;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class FamilyController extends ApiController
{
    public function index(Request $request): AnonymousResourceCollection
    {
        return FamilyResource::collection(
            $request->user()->activeFamilies()->orderBy('families.name')->get(),
        );
    }

    public function store(FamilyCreateRequest $request): JsonResponse
    {
        $existing = Family::query()->where('public_id', $request->validated('id'))->first();

        if ($existing instanceof Family) {
            if (! $existing->membershipFor($request->user()) instanceof FamilyMember) {
                throw ValidationException::withMessages(['id' => 'Ese identificador ya está en uso.']);
            }

            return (new FamilyResource($existing))->response()->setStatusCode(201);
        }

        $family = DB::transaction(function () use ($request): Family {
            $family = Family::query()->create([
                'public_id' => $request->validated('id'),
                'name' => $request->validated('name'),
                'timezone' => $request->validated('timezone'),
                'country_code' => $request->validated('countryCode'),
            ]);

            $family->members()->create([
                'user_id' => $request->user()->getKey(),
                'email' => $request->user()->email,
                'display_name' => $request->user()->name,
                'role' => FamilyRole::Owner,
                'status' => MemberStatus::Active,
                'invited_at' => now(),
                'accepted_at' => now(),
            ]);

            return $family;
        });

        return (new FamilyResource($family))->response()->setStatusCode(201);
    }

    public function show(Request $request, Family $family): FamilyResource
    {
        $this->membership($family, $request);

        return new FamilyResource($family);
    }

    public function update(FamilyUpdateRequest $request, Family $family): FamilyResource
    {
        $this->membership($family, $request);

        Gate::authorize('update', $family);

        $family->fill(array_filter([
            'name' => $request->validated('name'),
            'timezone' => $request->validated('timezone'),
            'country_code' => $request->validated('countryCode'),
        ], fn (mixed $value): bool => $value !== null))->save();

        return new FamilyResource($family);
    }

    /**
     * Permanently delete every care record in the family and reset the sync change log.
     */
    public function resetRecords(Request $request, Family $family): JsonResponse
    {
        $this->membership($family, $request);

        Gate::authorize('resetData', $family);

        $resetAt = DB::transaction(function () use ($family) {
            $lockedFamily = Family::query()->whereKey($family->getKey())->lockForUpdate()->firstOrFail();
            $resetAt = now();
            $lockedFamily->careRecords()->delete();
            $lockedFamily->syncOperations()->where('entity_type', '!=', 'child')->delete();
            $lockedFamily->forceFill(['data_reset_at' => $resetAt->format('Y-m-d H:i:s.u')])->save();

            return $lockedFamily->fresh()->data_reset_at;
        });

        return response()->json(['resetAt' => $resetAt->toISOString()]);
    }
}
