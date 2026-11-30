<?php

namespace App\Models;

use Database\Factories\ChildFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

#[Fillable(['public_id', 'name', 'birth_date', 'sex', 'feeding_methods', 'active_modules', 'preferences', 'archived_at'])]
class Child extends Model
{
    /** @use HasFactory<ChildFactory> */
    use HasFactory;

    /**
     * Default preferences applied to new profiles.
     *
     * @var array{weightUnit: string, lengthUnit: string, timeFormat: string}
     */
    public const DEFAULT_PREFERENCES = [
        'weightUnit' => 'kg',
        'lengthUnit' => 'cm',
        'timeFormat' => 'h24',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $child): void {
            $child->public_id ??= (string) Str::uuid7();
        });
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    /**
     * @param  Builder<Child>  $query
     */
    public function scopeActive(Builder $query): void
    {
        $query->whereNull('archived_at');
    }

    /**
     * @return BelongsTo<Family, $this>
     */
    public function family(): BelongsTo
    {
        return $this->belongsTo(Family::class);
    }

    /**
     * @return HasMany<ChildPermission, $this>
     */
    public function permissions(): HasMany
    {
        return $this->hasMany(ChildPermission::class);
    }

    /** @return HasMany<CareRecord, $this> */
    public function careRecords(): HasMany
    {
        return $this->hasMany(CareRecord::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'birth_date' => 'date:Y-m-d',
            'archived_at' => 'datetime',
            'feeding_methods' => 'array',
            'active_modules' => 'array',
            'preferences' => 'array',
        ];
    }
}
