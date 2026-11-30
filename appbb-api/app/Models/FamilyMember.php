<?php

namespace App\Models;

use App\Enums\FamilyRole;
use App\Enums\MemberStatus;
use Database\Factories\FamilyMemberFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

#[Fillable(['email', 'display_name', 'role', 'status', 'user_id', 'invited_at', 'accepted_at'])]
class FamilyMember extends Model
{
    /** @use HasFactory<FamilyMemberFactory> */
    use HasFactory;

    protected static function booted(): void
    {
        static::creating(function (self $member): void {
            $member->public_id ??= (string) Str::uuid7();
        });
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    /**
     * @return BelongsTo<Family, $this>
     */
    public function family(): BelongsTo
    {
        return $this->belongsTo(Family::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return HasMany<ChildPermission, $this>
     */
    public function childPermissions(): HasMany
    {
        return $this->hasMany(ChildPermission::class);
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'role' => FamilyRole::class,
            'status' => MemberStatus::class,
            'invited_at' => 'datetime',
            'accepted_at' => 'datetime',
        ];
    }

    public function isActive(): bool
    {
        return $this->status === MemberStatus::Active;
    }

    public function isOwner(): bool
    {
        return $this->role === FamilyRole::Owner;
    }

    public function accept(User $user): void
    {
        $this->forceFill([
            'user_id' => $user->getKey(),
            'status' => MemberStatus::Active,
            'display_name' => $this->display_name ?? $user->name,
            'accepted_at' => now(),
        ])->save();
    }

    /**
     * Links pending invitations to a user that just registered or signed in.
     */
    public static function claimInvitationsFor(User $user): void
    {
        static::query()
            ->whereNull('user_id')
            ->where('status', MemberStatus::Invited)
            ->whereRaw('LOWER(email) = ?', [Str::lower($user->email)])
            ->get()
            ->each(fn (self $member) => $member->accept($user));
    }
}
