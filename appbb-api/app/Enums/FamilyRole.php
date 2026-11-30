<?php

namespace App\Enums;

enum FamilyRole: string
{
    case Owner = 'owner';
    case Admin = 'admin';
    case Caregiver = 'caregiver';

    /**
     * Roles that may manage the family and its members.
     *
     * @return array<int, self>
     */
    public static function managers(): array
    {
        return [self::Owner, self::Admin];
    }

    public function canManageFamily(): bool
    {
        return in_array($this, self::managers(), true);
    }
}
