<?php

namespace App\Sync;

use App\Models\Family;
use App\Models\User;

interface SyncHandler
{
    public function supports(string $entityType): bool;

    /**
     * Apply one synchronization operation to the server state.
     *
     * @param  array{operationId: string, familyId: string, entityType: string, entityId: string, action: string, occurredAt: string, payload: array<string, mixed>}  $operation
     */
    public function apply(Family $family, User $user, array $operation): SyncOutcome;
}
