<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\ForgotPasswordRequest;
use App\Http\Requests\Api\V1\LoginRequest;
use App\Http\Requests\Api\V1\RegisterRequest;
use App\Http\Requests\Api\V1\ResetPasswordRequest;
use App\Http\Resources\Api\V1\UserResource;
use App\Models\FamilyMember;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Foundation\Auth\EmailVerificationRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    public function register(RegisterRequest $request): JsonResponse
    {
        $user = User::query()->create([
            'name' => $request->validated('displayName'),
            'email' => $request->validated('email'),
            'password' => $request->validated('password'),
        ]);

        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        FamilyMember::claimInvitationsFor($user);
        $user->sendEmailVerificationNotification();

        return (new UserResource($user))->response()->setStatusCode(201);
    }

    public function login(LoginRequest $request): Response|JsonResponse
    {
        $credentials = $request->validated();
        $limiterKey = $this->loginLimiterKey($request, $credentials['email']);

        if (RateLimiter::tooManyAttempts($limiterKey, 5)) {
            return $this->tooManyRequestsResponse($limiterKey);
        }

        if (! Auth::guard('web')->attempt($credentials)) {
            RateLimiter::hit($limiterKey, 60);

            if (RateLimiter::tooManyAttempts($limiterKey, 5)) {
                return $this->tooManyRequestsResponse($limiterKey);
            }

            return response()->json([
                'code' => 'INVALID_CREDENTIALS',
                'message' => 'Las credenciales proporcionadas no son válidas.',
                'fields' => ['email' => ['Las credenciales proporcionadas no son válidas.']],
            ], 422);
        }

        RateLimiter::clear($limiterKey);
        $request->session()->regenerate();

        $user = Auth::guard('web')->user();

        if ($user instanceof User) {
            FamilyMember::claimInvitationsFor($user);
        }

        return response()->noContent();
    }

    public function forgotPassword(ForgotPasswordRequest $request): Response
    {
        Password::sendResetLink($request->safe()->only('email'));

        return response()->noContent();
    }

    public function resetPassword(ResetPasswordRequest $request): Response|JsonResponse
    {
        $status = Password::reset($request->safe()->only('email', 'password', 'password_confirmation', 'token'), function (User $user, string $password): void {
            $user->forceFill([
                'password' => Hash::make($password),
                'remember_token' => Str::random(60),
            ])->save();

            DB::table('sessions')->where('user_id', $user->getKey())->delete();
            event(new PasswordReset($user));
        });

        if ($status !== Password::PasswordReset) {
            return response()->json([
                'code' => 'INVALID_PASSWORD_RESET_TOKEN',
                'message' => 'El enlace de recuperación es inválido o ha caducado.',
                'fields' => ['token' => ['El enlace de recuperación es inválido o ha caducado.']],
            ], 422);
        }

        return response()->noContent();
    }

    public function sendVerificationNotification(Request $request): Response
    {
        $request->user()->sendEmailVerificationNotification();

        return response()->noContent();
    }

    public function verifyEmail(EmailVerificationRequest $request): Response
    {
        $request->fulfill();

        return response()->noContent();
    }

    public function logout(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }

    public function me(Request $request): UserResource
    {
        return new UserResource($request->user());
    }

    public function sessions(Request $request): JsonResponse
    {
        $currentSessionId = $request->session()->getId();
        $sessions = DB::table('sessions')
            ->where('user_id', $request->user()->getKey())
            ->orderByDesc('last_activity')
            ->get()
            ->map(fn (object $session): array => [
                'id' => $session->id,
                'deviceName' => $session->user_agent ?: 'Navegador desconocido',
                'ipAddress' => $session->ip_address,
                'lastActiveAt' => now()->setTimestamp($session->last_activity)->toISOString(),
                'current' => $session->id === $currentSessionId,
            ]);

        return response()->json(['data' => $sessions]);
    }

    public function revokeSession(Request $request, string $sessionId): Response
    {
        if ($sessionId === $request->session()->getId()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return response()->noContent();
        }

        $deleted = DB::table('sessions')
            ->where('id', $sessionId)
            ->where('user_id', $request->user()->getKey())
            ->delete();

        abort_unless($deleted, 404);

        return response()->noContent();
    }

    private function loginLimiterKey(Request $request, string $email): string
    {
        return Str::lower($email).'|'.$request->ip();
    }

    private function tooManyRequestsResponse(string $limiterKey): JsonResponse
    {
        $retryAfter = RateLimiter::availableIn($limiterKey);

        return response()->json([
            'code' => 'TOO_MANY_ATTEMPTS',
            'message' => 'Demasiados intentos. Inténtalo de nuevo más tarde.',
        ], 429, ['Retry-After' => $retryAfter]);
    }
}
