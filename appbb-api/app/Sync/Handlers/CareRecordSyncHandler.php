<?php

namespace App\Sync\Handlers;

use App\Enums\SyncAction;
use App\Models\CareRecord;
use App\Models\Child;
use App\Models\ChildPermission;
use App\Models\Family;
use App\Models\User;
use App\Sync\SyncHandler;
use App\Sync\SyncOutcome;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Throwable;

class CareRecordSyncHandler implements SyncHandler
{
    /** @var array<int, string> */
    private const TYPES = [
        'breastfeeding_session', 'bottle_feeding', 'diaper_change', 'complementary_feeding',
        'health_entry', 'medication_treatment', 'medication_administration', 'vaccine_record',
        'pediatric_appointment', 'development_milestone', 'activity_log', 'hygiene_record',
        'toilet_attempt', 'milk_lot', 'sleep_session', 'growth_measurement',
    ];

    public function supports(string $entityType): bool
    {
        return in_array($entityType, self::TYPES, true);
    }

    public function apply(Family $family, User $user, array $operation): SyncOutcome
    {
        $child = $family->children()->where('public_id', $operation['payload']['childId'] ?? null)->active()->first();

        if (! $child instanceof Child || ! $this->canWrite($family, $user, $child, $operation['action'])) {
            return SyncOutcome::rejected();
        }

        $record = $child->careRecords()->where('public_id', $operation['entityId'])->first();

        return match (SyncAction::from($operation['action'])) {
            SyncAction::Create => $this->create($family, $user, $child, $record, $operation),
            SyncAction::Update => $this->update($record, $operation),
            SyncAction::Void => $this->void($record, $operation),
        };
    }

    /** @param array<string, mixed> $operation */
    private function create(Family $family, User $user, Child $child, ?CareRecord $record, array $operation): SyncOutcome
    {
        if ($record instanceof CareRecord) {
            return SyncOutcome::accepted();
        }

        $validator = $this->validator($operation['payload'], (string) $operation['entityType']);

        if ($validator->fails()) {
            return SyncOutcome::rejected();
        }

        try {
            DB::transaction(function () use ($family, $user, $child, $operation, $validator): void {
                $payload = $validator->validated();

                if ($operation['entityType'] === 'milk_lot') {
                    $payload['remainingMl'] ??= $payload['volumeMl'];
                }

                if ($operation['entityType'] === 'bottle_feeding' && ($payload['type'] ?? null) === 'expressed') {
                    $this->consumeMilkLot($child, $payload);
                }

                $family->careRecords()->create([
                    'public_id' => $operation['entityId'],
                    'child_id' => $child->getKey(),
                    'family_member_id' => $family->membershipFor($user)?->getKey(),
                    'type' => $operation['entityType'],
                    'occurred_at' => $operation['occurredAt'],
                    'payload' => $payload,
                ]);
            });
        } catch (\RuntimeException) {
            return SyncOutcome::rejected();
        }

        return SyncOutcome::accepted();
    }

    /** @param array<string, mixed> $operation */
    private function update(?CareRecord $record, array $operation): SyncOutcome
    {
        if (! $record instanceof CareRecord || $record->voided_at !== null) {
            return SyncOutcome::rejected();
        }

        $clientUpdatedAt = $this->clientTimestamp($operation['payload']['updatedAt'] ?? null);

        if ($clientUpdatedAt instanceof Carbon && $record->updated_at->greaterThan($clientUpdatedAt)) {
            return SyncOutcome::conflict($record->type, $record->public_id, $this->version($record));
        }

        $validator = $this->validator($operation['payload'], $record->type);

        if ($validator->fails()) {
            return SyncOutcome::rejected();
        }

        $record->forceFill([
            'occurred_at' => $operation['occurredAt'],
            'payload' => $validator->validated(),
        ])->save();

        return SyncOutcome::accepted();
    }

    /** @param array<string, mixed> $operation */
    private function void(?CareRecord $record, array $operation): SyncOutcome
    {
        if (! $record instanceof CareRecord) {
            return SyncOutcome::rejected();
        }

        if ($record->voided_at === null) {
            $record->forceFill([
                'voided_at' => $operation['occurredAt'],
                'payload' => [...$record->payload, ...$operation['payload']],
            ])->save();
        }

        return SyncOutcome::accepted();
    }

    /** @return array<string, array<int, mixed>> */
    private function rules(string $type): array
    {
        $required = match ($type) {
            'breastfeeding_session' => ['startedAt' => ['required', 'date'], 'endedAt' => ['required', 'date'], 'segments' => ['required', 'array', 'min:1']],
            'bottle_feeding' => ['type' => ['required', 'in:formula,expressed'], 'offeredMl' => ['required', 'integer', 'min:1'], 'consumedMl' => ['required', 'integer', 'min:0'], 'milkLotId' => ['nullable', 'uuid'], 'occurredAt' => ['required', 'date']],
            'diaper_change' => ['type' => ['required', 'in:wet,soiled,mixed'], 'occurredAt' => ['required', 'date']],
            'complementary_feeding' => ['mealType' => ['required', 'in:meal,snack,drink'], 'foodName' => ['required', 'string', 'max:200'], 'occurredAt' => ['required', 'date']],
            'health_entry' => ['episodeTitle' => ['required', 'string', 'max:160'], 'symptoms' => ['required', 'array'], 'occurredAt' => ['required', 'date']],
            'sleep_session' => ['startedAt' => ['required', 'date'], 'endedAt' => ['required', 'date'], 'location' => ['required', 'in:crib,bed,stroller,arms,other']],
            'growth_measurement' => ['weightGrams' => ['required', 'integer', 'min:1'], 'measuredAt' => ['required', 'date']],
            'milk_lot' => ['volumeMl' => ['required', 'integer', 'min:1'], 'remainingMl' => ['nullable', 'integer', 'min:0'], 'extractedAt' => ['required', 'date'], 'expiresAt' => ['required', 'date']],
            'medication_treatment' => ['name' => ['required', 'string', 'max:160'], 'dose' => ['required', 'string', 'max:100']],
            'medication_administration' => ['treatmentId' => ['required', 'uuid'], 'status' => ['required', 'in:given,missed'], 'occurredAt' => ['required', 'date']],
            'vaccine_record' => ['vaccine' => ['required', 'string', 'max:160'], 'status' => ['required', 'string'], 'date' => ['required', 'date']],
            'pediatric_appointment' => ['title' => ['required', 'string', 'max:160'], 'at' => ['required', 'date']],
            'development_milestone' => ['milestone' => ['required', 'string', 'max:300'], 'observedAt' => ['required', 'date']],
            'activity_log' => ['title' => ['required', 'string', 'max:300'], 'occurredAt' => ['required', 'date']],
            'hygiene_record' => ['kind' => ['required', 'string', 'max:100'], 'occurredAt' => ['required', 'date']],
            'toilet_attempt' => ['result' => ['required', 'in:success,accident,attempt'], 'occurredAt' => ['required', 'date']],
        };

        return ['childId' => ['required', 'uuid'], ...$required];
    }

    /** @param array<string, mixed> $payload */
    private function validator(array $payload, string $type): \Illuminate\Contracts\Validation\Validator
    {
        $validator = Validator::make($payload, $this->rules($type));
        $validator->after(function (\Illuminate\Contracts\Validation\Validator $validator) use ($payload, $type): void {
            if ($type === 'bottle_feeding' && isset($payload['consumedMl'], $payload['offeredMl']) && $payload['consumedMl'] > $payload['offeredMl']) {
                $validator->errors()->add('consumedMl', 'No puede superar el volumen ofrecido.');
            }

            if (in_array($type, ['breastfeeding_session', 'sleep_session'], true)
                && isset($payload['startedAt'], $payload['endedAt'])
                && Carbon::parse($payload['endedAt'])->lessThanOrEqualTo(Carbon::parse($payload['startedAt']))) {
                $validator->errors()->add('endedAt', 'Debe ser posterior al inicio.');
            }

            if ($type === 'breastfeeding_session') {
                $this->validateSegments($validator, $payload);
            }
        });

        return $validator;
    }

    /** @param array<string, mixed> $payload */
    private function validateSegments(\Illuminate\Contracts\Validation\Validator $validator, array $payload): void
    {
        $segments = $payload['segments'] ?? [];

        foreach ($segments as $index => $segment) {
            if (! is_array($segment) || ! isset($segment['startedAt'], $segment['endedAt']) || Carbon::parse($segment['endedAt'])->lessThanOrEqualTo(Carbon::parse($segment['startedAt']))) {
                $validator->errors()->add("segments.$index", 'El segmento debe tener un intervalo válido.');
            }
        }

        for ($left = 0; $left < count($segments); $left++) {
            for ($right = $left + 1; $right < count($segments); $right++) {
                if (! is_array($segments[$left]) || ! is_array($segments[$right])) {
                    continue;
                }

                $firstStart = Carbon::parse($segments[$left]['startedAt']);
                $firstEnd = Carbon::parse($segments[$left]['endedAt']);
                $secondStart = Carbon::parse($segments[$right]['startedAt']);
                $secondEnd = Carbon::parse($segments[$right]['endedAt']);

                if ($firstStart->lessThan($secondEnd) && $secondStart->lessThan($firstEnd)) {
                    $validator->errors()->add('segments', 'Los segmentos no pueden solaparse.');
                }
            }
        }
    }

    /** @param array<string, mixed> $payload */
    private function consumeMilkLot(Child $child, array &$payload): void
    {
        $lot = $child->careRecords()
            ->where('type', 'milk_lot')
            ->where('public_id', $payload['milkLotId'] ?? null)
            ->whereNull('voided_at')
            ->lockForUpdate()
            ->first();

        if (! $lot instanceof CareRecord) {
            throw new \RuntimeException('El lote de leche no está disponible.');
        }

        $remaining = (int) ($lot->payload['remainingMl'] ?? $lot->payload['volumeMl']);
        $consumed = (int) $payload['consumedMl'];

        if ($consumed > $remaining) {
            throw new \RuntimeException('El lote no tiene volumen suficiente.');
        }

        $lot->forceFill(['payload' => [...$lot->payload, 'remainingMl' => $remaining - $consumed]])->save();
    }

    private function canWrite(Family $family, User $user, Child $child, string $action): bool
    {
        if ($family->roleFor($user)?->canManageFamily()) {
            return true;
        }

        $permission = ChildPermission::query()
            ->where('child_id', $child->getKey())
            ->where('family_member_id', $family->membershipFor($user)?->getKey())
            ->first();

        return $action === SyncAction::Create->value ? (bool) $permission?->can_create : (bool) $permission?->can_edit;
    }

    /** @return array<string, mixed> */
    private function version(CareRecord $record): array
    {
        return ['id' => $record->public_id, 'updatedAt' => $record->updated_at->toISOString(), ...$record->payload];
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
