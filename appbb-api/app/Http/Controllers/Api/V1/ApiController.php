<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Family;
use App\Models\FamilyMember;
use Illuminate\Http\Request;

abstract class ApiController extends Controller
{
    /**
     * Resolve the active membership of the authenticated user or fail with 404.
     */
    protected function membership(Family $family, Request $request): FamilyMember
    {
        $membership = $family->membershipFor($request->user());

        abort_unless($membership instanceof FamilyMember, 404);

        return $membership;
    }
}
