<?php

namespace App\Sync;

use App\Enums\SyncStatus;

final class SyncOutcome
{
    /**
     * @param  array{entityType: string, entityId: string, serverVersion: array<string, mixed>}|null  $conflict
     */
    private function __construct(
        public readonly SyncStatus $status,
        public readonly ?array $conflict = null,
    ) {}

    public static function accepted(): self
    {
        return new self(SyncStatus::Accepted);
    }

    public static function rejected(): self
    {
        return new self(SyncStatus::Rejected);
    }

    /**
     * @param  array<string, mixed>  $serverVersion
     */
    public static function conflict(string $entityType, string $entityId, array $serverVersion): self
    {
        return new self(SyncStatus::Conflict, [
            'entityType' => $entityType,
            'entityId' => $entityId,
            'serverVersion' => $serverVersion,
        ]);
    }
}
