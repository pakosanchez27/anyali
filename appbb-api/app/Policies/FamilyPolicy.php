<?php

namespace App\Policies;

use App\Models\Family;
use App\Models\User;

class FamilyPolicy
{
    /**
     * Determine whether the user can view the family.
     */
    public function view(User $user, Family $family): bool
    {
        return $family->membershipFor($user) !== null;
    }

    /**
     * Determine whether the user can edit the family settings.
     */
    public function update(User $user, Family $family): bool
    {
        return $family->roleFor($user)?->canManageFamily() ?? false;
    }

    /**
     * Determine whether the user can invite, edit, or remove caregivers.
     */
    public function manageMembers(User $user, Family $family): bool
    {
        return $family->roleFor($user)?->canManageFamily() ?? false;
    }

    /**
     * Determine whether the user can create, edit, or archive child profiles.
     */
    public function manageChildren(User $user, Family $family): bool
    {
        return $family->roleFor($user)?->canManageFamily() ?? false;
    }

    /**
     * Determine whether the user can permanently delete every care record in the family.
     */
    public function resetData(User $user, Family $family): bool
    {
        return $family->roleFor($user)?->canManageFamily() ?? false;
    }
}
