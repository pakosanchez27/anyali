<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Api\V1\ChildCreateRequest;
use App\Http\Requests\Api\V1\ChildUpdateRequest;
use App\Http\Resources\Api\V1\ChildResource;
use App\Models\Child;
use App\Models\Family;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ChildController extends ApiController
{
    public function index(Request $request, Family $family): AnonymousResourceCollection
    {
        $membership = $this->membership($family, $request);

        $query = $family->children()->active()->orderBy('birth_date');

        if (! $membership->role->canManageFamily()) {
            $query->whereIn('id', $membership->childPermissions()
                ->where('can_view', true)
                ->select('child_id'));
        }

        return ChildResource::collection($query->get());
    }

    public function store(ChildCreateRequest $request, Family $family): JsonResponse
    {
        $this->membership($family, $request);

        Gate::authorize('manageChildren', $family);

        $existing = Child::query()->where('public_id', $request->validated('id'))->first();

        if ($existing instanceof Child) {
            if ($existing->family_id !== $family->getKey()) {
                throw ValidationException::withMessages(['id' => 'Ese identificador ya está en uso.']);
            }

            return (new ChildResource($existing->loadMissing('family')))->response()->setStatusCode(201);
        }

        $child = $family->children()->create([
            'public_id' => $request->validated('id'),
            'name' => $request->validated('name'),
            'birth_date' => $request->validated('birthDate'),
            'sex' => $request->validated('sex'),
            'feeding_methods' => $request->input('feedingMethods', []),
            'active_modules' => $request->input('activeModules', []),
            'preferences' => $request->input('preferences', Child::DEFAULT_PREFERENCES),
        ]);

        return (new ChildResource($child->loadMissing('family')))->response()->setStatusCode(201);
    }

    public function update(ChildUpdateRequest $request, Family $family, Child $child): ChildResource
    {
        $this->membership($family, $request);

        Gate::authorize('update', $child);

        $child->fill(array_filter([
            'name' => $request->validated('name'),
            'birth_date' => $request->validated('birthDate'),
            'sex' => $request->validated('sex'),
            'feeding_methods' => $request->has('feedingMethods') ? $request->input('feedingMethods') : null,
            'active_modules' => $request->has('activeModules') ? $request->input('activeModules') : null,
            'preferences' => $request->has('preferences') ? $request->input('preferences') : null,
        ], fn (mixed $value): bool => $value !== null))->save();

        return new ChildResource($child->loadMissing('family'));
    }

    public function destroy(Request $request, Family $family, Child $child): Response
    {
        $this->membership($family, $request);

        Gate::authorize('archive', $child);

        if ($child->archived_at === null) {
            $child->forceFill(['archived_at' => now()])->save();
        }

        return response()->noContent();
    }
}
