<?php

namespace App\Policies;

use App\Models\Child;
use App\Models\User;

class ChildPolicy
{
    /**
     * Determine whether the user can edit the child profile and its preferences.
     */
    public function update(User $user, Child $child): bool
    {
        return $child->family->roleFor($user)?->canManageFamily() ?? false;
    }

    /**
     * Determine whether the user can archive the child profile.
     */
    public function archive(User $user, Child $child): bool
    {
        return $child->family->roleFor($user)?->canManageFamily() ?? false;
    }
}
