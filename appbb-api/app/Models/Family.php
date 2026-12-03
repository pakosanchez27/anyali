<?php

namespace App\Models;

use App\Enums\FamilyRole;
use App\Enums\MemberStatus;
use Database\Factories\FamilyFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

#[Fillable(['public_id', 'name', 'timezone', 'country_code', 'data_reset_at'])]
class Family extends Model
{
    protected $dateFormat = 'Y-m-d H:i:s.u';

    /** @use HasFactory<FamilyFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::creating(function (self $family): void {
            $family->public_id ??= (string) Str::uuid7();
        });
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    /**
     * @return HasMany<FamilyMember, $this>
     */
    public function members(): HasMany
    {
        return $this->hasMany(FamilyMember::class);
    }

    /**
     * @return HasMany<Child, $this>
     */
    public function children(): HasMany
    {
        return $this->hasMany(Child::class);
    }

    /** @return HasMany<CareRecord, $this> */
    public function careRecords(): HasMany
    {
        return $this->hasMany(CareRecord::class);
    }

    /** @return HasMany<SyncOperation, $this> */
    public function syncOperations(): HasMany
    {
        return $this->hasMany(SyncOperation::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'data_reset_at' => 'datetime',
        ];
    }

    public function membershipFor(User $user): ?FamilyMember
    {
        return $this->members()
            ->where('user_id', $user->getKey())
            ->where('status', MemberStatus::Active)
            ->first();
    }

    public function roleFor(User $user): ?FamilyRole
    {
        return $this->membershipFor($user)?->role;
    }
}
