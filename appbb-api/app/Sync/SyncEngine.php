<?php

namespace App\Sync;

use App\Enums\SyncStatus;
use App\Http\Resources\Api\V1\SyncOperationResource;
use App\Models\Family;
use App\Models\SyncOperation;
use App\Models\User;
use App\Sync\Handlers\CareRecordSyncHandler;
use App\Sync\Handlers\ChildSyncHandler;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class SyncEngine
{
    /**
     * @var array<int, SyncHandler>
     */
    private readonly array $handlers;

    public function __construct(ChildSyncHandler $childHandler, CareRecordSyncHandler $careRecordHandler)
    {
        $this->handlers = [$childHandler, $careRecordHandler];
    }

    /**
     * Apply a single client operation and report its result.
     *
     * @param  array<string, mixed>  $operation
     * @return array{operationId: string, status: string, conflict?: array<string, mixed>}
     */
    public function push(Family $family, User $user, array $operation): array
    {
        return DB::transaction(function () use ($family, $user, $operation): array {
            $lockedFamily = Family::query()->whereKey($family->getKey())->lockForUpdate()->firstOrFail();

            return $this->pushLocked($lockedFamily, $user, $operation);
        });
    }

    private function pushLocked(Family $family, User $user, array $operation): array
    {
        $operationId = (string) $operation['operationId'];
        $existing = $this->existingOperation($family, $operationId);

        if ($existing instanceof SyncOperation) {
            $status = $existing->status === SyncStatus::Accepted
                ? SyncStatus::AlreadyProcessed
                : $existing->status;

            return ['operationId' => $operationId, 'status' => $status->value];
        }

        if ($operation['entityType'] !== 'child' && $family->data_reset_at !== null && Carbon::parse((string) $operation['occurredAt'])->lessThanOrEqualTo($family->data_reset_at)) {
            $this->record($family, $user, $operation, SyncStatus::Rejected);

            return ['operationId' => $operationId, 'status' => SyncStatus::Rejected->value];
        }

        $handler = $this->handlerFor((string) $operation['entityType']);

        if (! $handler instanceof SyncHandler) {
            $this->record($family, $user, $operation, SyncStatus::Rejected);

            return ['operationId' => $operationId, 'status' => SyncStatus::Rejected->value];
        }

        $outcome = $handler->apply($family, $user, $operation);

        $this->record($family, $user, $operation, $outcome->status);

        return [
            'operationId' => $operationId,
            'status' => $outcome->status->value,
            ...($outcome->conflict === null ? [] : ['conflict' => $outcome->conflict]),
        ];
    }

    /**
     * Return every accepted change after the cursor.
     *
     * @return array{changes: array<int, array<string, mixed>>, nextCursor: string, resetAt: string|null}
     */
    public function pull(Family $family, ?string $cursor, int $limit = 200): array
    {
        $after = max(0, (int) $cursor);

        $operations = SyncOperation::query()
            ->with('family')
            ->where('family_id', $family->getKey())
            ->where('status', SyncStatus::Accepted)
            ->where('id', '>', $after)
            ->orderBy('id')
            ->limit($limit)
            ->get();

        return [
            'changes' => SyncOperationResource::collection($operations)->resolve(),
            'nextCursor' => (string) ($operations->last()?->getKey() ?? $after),
            'resetAt' => $family->data_reset_at?->toISOString(),
        ];
    }

    private function existingOperation(Family $family, string $operationId): ?SyncOperation
    {
        return SyncOperation::query()
            ->where('family_id', $family->getKey())
            ->where('operation_id', $operationId)
            ->first();
    }

    private function handlerFor(string $entityType): ?SyncHandler
    {
        foreach ($this->handlers as $handler) {
            if ($handler->supports($entityType)) {
                return $handler;
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $operation
     */
    private function record(Family $family, User $user, array $operation, SyncStatus $status): void
    {
        SyncOperation::query()->create([
            'operation_id' => $operation['operationId'],
            'family_id' => $family->getKey(),
            'family_member_id' => $family->membershipFor($user)?->getKey(),
            'entity_type' => $operation['entityType'],
            'entity_id' => $operation['entityId'],
            'action' => $operation['action'],
            'occurred_at' => $operation['occurredAt'],
            'payload' => $operation['payload'],
            'status' => $status,
        ]);
    }
}
