<?php

namespace App\Models;

use App\Enums\SyncAction;
use App\Enums\SyncStatus;
use Database\Factories\SyncOperationFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['operation_id', 'family_id', 'family_member_id', 'entity_type', 'entity_id', 'action', 'occurred_at', 'payload', 'status'])]
class SyncOperation extends Model
{
    /** @use HasFactory<SyncOperationFactory> */
    use HasFactory;

    /**
     * @return BelongsTo<Family, $this>
     */
    public function family(): BelongsTo
    {
        return $this->belongsTo(Family::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'action' => SyncAction::class,
            'status' => SyncStatus::class,
            'occurred_at' => 'datetime',
            'payload' => 'array',
        ];
    }
}
