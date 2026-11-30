<?php

namespace App\Sync\Handlers;

use App\Enums\SyncAction;
use App\Http\Resources\Api\V1\ChildResource;
use App\Models\Child;
use App\Models\Family;
use App\Models\User;
use App\Sync\SyncHandler;
use App\Sync\SyncOutcome;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Throwable;

class ChildSyncHandler implements SyncHandler
{
    public function supports(string $entityType): bool
    {
        return $entityType === 'child';
    }

    public function apply(Family $family, User $user, array $operation): SyncOutcome
    {
        if (! ($family->roleFor($user)?->canManageFamily() ?? false)) {
            return SyncOutcome::rejected();
        }

        $child = $family->children()
            ->where('public_id', $operation['entityId'])
            ->first();

        return match (SyncAction::from($operation['action'])) {
            SyncAction::Create => $this->createChild($family, $child, $operation),
            SyncAction::Update => $this->updateChild($child, $operation),
            SyncAction::Void => $this->archiveChild($child),
        };
    }

    /**
     * @param  array{entityId: string, payload: array<string, mixed>}  $operation
     */
    private function createChild(Family $family, ?Child $existing, array $operation): SyncOutcome
    {
        if ($existing instanceof Child) {
            return SyncOutcome::accepted();
        }

        if (Child::query()->where('public_id', $operation['entityId'])->exists()) {
            return SyncOutcome::rejected();
        }

        $validator = Validator::make($operation['payload'], $this->createRules());

        if ($validator->fails()) {
            return SyncOutcome::rejected();
        }

        $family->children()->create([
            'public_id' => $operation['entityId'],
            'feeding_methods' => [],
            'active_modules' => [],
            'preferences' => Child::DEFAULT_PREFERENCES,
            ...$this->attributes($validator->validated()),
        ]);

        return SyncOutcome::accepted();
    }

    /**
     * @param  array{payload: array<string, mixed>}  $operation
     */
    private function updateChild(?Child $child, array $operation): SyncOutcome
    {
        if (! $child instanceof Child || $child->archived_at !== null) {
            return SyncOutcome::rejected();
        }

        $clientUpdatedAt = $this->clientTimestamp($operation['payload']['updatedAt'] ?? null);

        if ($clientUpdatedAt instanceof Carbon && $child->updated_at->greaterThan($clientUpdatedAt)) {
            return SyncOutcome::conflict(
                'child',
                $child->public_id,
                (new ChildResource($child->loadMissing('family')))->resolve(),
            );
        }

        $validator = Validator::make($operation['payload'], $this->updateRules());

        if ($validator->fails()) {
            return SyncOutcome::rejected();
        }

        $child->fill($this->attributes($validator->validated()))->save();

        return SyncOutcome::accepted();
    }

    private function archiveChild(?Child $child): SyncOutcome
    {
        if (! $child instanceof Child) {
            return SyncOutcome::rejected();
        }

        if ($child->archived_at === null) {
            $child->forceFill(['archived_at' => now()])->save();
        }

        return SyncOutcome::accepted();
    }

    /**
     * @return array<string, array<mixed>>
     */
    private function createRules(): array
    {
        return [
            'name' => ['required', 'string', 'min:1', 'max:120'],
            'birthDate' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            ...$this->optionalRules(),
        ];
    }

    /**
     * @return array<string, array<mixed>>
     */
    private function updateRules(): array
    {
        return [
            'name' => ['sometimes', 'required', 'string', 'min:1', 'max:120'],
            'birthDate' => ['sometimes', 'required', 'date_format:Y-m-d', 'before_or_equal:today'],
            ...$this->optionalRules(),
        ];
    }

    /**
     * @return array<string, array<mixed>>
     */
    private function optionalRules(): array
    {
        return [
            'sex' => ['sometimes', 'nullable', Rule::in(['female', 'male', 'intersex', 'undisclosed'])],
            'feedingMethods' => ['sometimes', 'array'],
            'feedingMethods.*' => [Rule::in(['breastfeeding', 'formula', 'mixed', 'complementary'])],
            'activeModules' => ['sometimes', 'array'],
            'activeModules.*' => [Rule::in(['breastfeeding', 'bottle', 'diaper', 'sleep', 'growth'])],
            'preferences' => ['sometimes', 'array'],
            'preferences.weightUnit' => ['required_with:preferences', Rule::in(['kg', 'lb'])],
            'preferences.lengthUnit' => ['required_with:preferences', Rule::in(['cm', 'in'])],
            'preferences.timeFormat' => ['required_with:preferences', Rule::in(['h12', 'h24'])],
        ];
    }

    /**
     * @param  array<string, mixed>  $validated
     * @return array<string, mixed>
     */
    private function attributes(array $validated): array
    {
        return array_filter([
            'name' => $validated['name'] ?? null,
            'birth_date' => $validated['birthDate'] ?? null,
            'sex' => $validated['sex'] ?? null,
            'feeding_methods' => $validated['feedingMethods'] ?? null,
            'active_modules' => $validated['activeModules'] ?? null,
            'preferences' => $validated['preferences'] ?? null,
        ], fn (mixed $value): bool => $value !== null);
    }

    private function clientTimestamp(mixed $value): ?Carbon
    {
        if (! is_string($value) || $value === '') {
            return null;
        }

        try {
            return Carbon::parse($value);
        } catch (Throwable) {
            return null;
        }
    }
}
