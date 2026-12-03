<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CareRecordController;
use App\Http\Controllers\Api\V1\ChildController;
use App\Http\Controllers\Api\V1\ChildPermissionController;
use App\Http\Controllers\Api\V1\FamilyController;
use App\Http\Controllers\Api\V1\FamilyMemberController;
use App\Http\Controllers\Api\V1\SyncController;
use App\Http\Controllers\Api\V1\TimelineController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/login', [AuthController::class, 'login']);
    Route::post('/auth/password/forgot', [AuthController::class, 'forgotPassword'])->middleware('throttle:6,1');
    Route::post('/auth/password/reset', [AuthController::class, 'resetPassword'])->middleware('throttle:6,1');

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::post('/auth/email/verification-notification', [AuthController::class, 'sendVerificationNotification'])->middleware('throttle:6,1');
        Route::get('/auth/email/verify/{id}/{hash}', [AuthController::class, 'verifyEmail'])->middleware(['signed', 'throttle:6,1'])->name('verification.verify');
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::get('/auth/sessions', [AuthController::class, 'sessions']);
        Route::delete('/auth/sessions/{sessionId}', [AuthController::class, 'revokeSession']);

        Route::get('/families', [FamilyController::class, 'index']);
        Route::post('/families', [FamilyController::class, 'store']);

        Route::scopeBindings()->group(function (): void {
            Route::get('/families/{family}', [FamilyController::class, 'show']);
            Route::patch('/families/{family}', [FamilyController::class, 'update']);
            Route::delete('/families/{family}/records', [FamilyController::class, 'resetRecords']);

            Route::get('/families/{family}/members', [FamilyMemberController::class, 'index']);
            Route::post('/families/{family}/members', [FamilyMemberController::class, 'store']);
            Route::patch('/families/{family}/members/{member}', [FamilyMemberController::class, 'update']);
            Route::delete('/families/{family}/members/{member}', [FamilyMemberController::class, 'destroy']);

            Route::get('/families/{family}/children', [ChildController::class, 'index']);
            Route::post('/families/{family}/children', [ChildController::class, 'store']);
            Route::patch('/families/{family}/children/{child}', [ChildController::class, 'update']);
            Route::delete('/families/{family}/children/{child}', [ChildController::class, 'destroy']);

            Route::put('/families/{family}/children/{childId}/permissions/{memberId}', [ChildPermissionController::class, 'update']);
        });

        Route::post('/sync/push', [SyncController::class, 'push']);
        Route::get('/sync/pull', [SyncController::class, 'pull']);
        Route::get('/timeline', [TimelineController::class, 'index']);

        Route::get('/children/{child}/{recordType}', [CareRecordController::class, 'index'])
            ->whereIn('recordType', array_keys(CareRecordController::ROUTE_TYPES));
        Route::post('/children/{child}/{recordType}', [CareRecordController::class, 'store'])
            ->whereIn('recordType', array_keys(CareRecordController::ROUTE_TYPES));
        Route::post('/children/{child}/milk-lots/{lotId}/discard', [CareRecordController::class, 'discard']);
    });
});
