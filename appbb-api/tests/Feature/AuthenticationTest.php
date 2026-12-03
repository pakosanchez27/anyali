<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_user_can_register_without_receiving_a_verification_notification(): void
    {
        Notification::fake();

        $response = $this->withoutMiddleware(ValidateCsrfToken::class)
            ->withHeader('Origin', 'http://localhost')
            ->withSession([])
            ->postJson('/api/v1/auth/register', [
                'displayName' => 'Ana Pérez',
                'email' => 'ana@example.com',
                'password' => 'password-segura',
                'passwordConfirmation' => 'password-segura',
            ]);

        $response->assertCreated()
            ->assertJsonPath('displayName', 'Ana Pérez')
            ->assertJsonPath('email', 'ana@example.com');
        $this->assertDatabaseHas('users', ['email' => 'ana@example.com', 'name' => 'Ana Pérez']);
        Notification::assertNothingSent();
    }

    public function test_registration_requires_a_confirmed_secure_password(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'displayName' => 'Ana',
            'email' => 'ana@example.com',
            'password' => 'corta',
            'passwordConfirmation' => 'distinta',
        ]);

        $response->assertUnprocessable()
            ->assertJsonPath('code', 'VALIDATION_ERROR')
            ->assertJsonStructure(['fields' => ['password']]);
    }

    public function test_login_uses_the_user_credentials_and_rejects_five_failed_attempts(): void
    {
        $user = User::factory()->create(['email' => 'ana@example.com', 'password' => 'password-segura']);

        for ($attempt = 1; $attempt <= 4; $attempt++) {
            $this->postJson('/api/v1/auth/login', [
                'email' => $user->email,
                'password' => 'password-incorrecta',
            ])->assertUnprocessable()->assertJsonPath('code', 'INVALID_CREDENTIALS');
        }

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password-incorrecta',
        ])->assertTooManyRequests()->assertJsonPath('code', 'TOO_MANY_ATTEMPTS');
    }

    public function test_verification_email_resend_is_disabled(): void
    {
        Notification::fake();
        $user = User::factory()->create();

        $this->withoutMiddleware(ValidateCsrfToken::class)
            ->withHeader('Origin', 'http://localhost')
            ->actingAs($user, 'sanctum')
            ->withSession([])
            ->postJson('/api/v1/auth/email/verification-notification')
            ->assertNoContent();

        Notification::assertNothingSent();
    }

    public function test_password_reset_is_one_time_and_revokes_existing_sessions(): void
    {
        $user = User::factory()->create(['email' => 'ana@example.com']);
        $token = Password::createToken($user);
        DB::table('sessions')->insert([
            'id' => 'other-browser-session',
            'user_id' => $user->getKey(),
            'ip_address' => '127.0.0.1',
            'user_agent' => 'Test browser',
            'payload' => 'payload',
            'last_activity' => now()->timestamp,
        ]);

        $payload = [
            'email' => $user->email,
            'token' => $token,
            'password' => 'new-secure-password',
            'passwordConfirmation' => 'new-secure-password',
        ];

        $this->postJson('/api/v1/auth/password/reset', $payload)->assertNoContent();
        $this->assertTrue(Hash::check('new-secure-password', $user->fresh()->password));
        $this->assertDatabaseMissing('sessions', ['id' => 'other-browser-session']);
        $this->postJson('/api/v1/auth/password/reset', $payload)
            ->assertUnprocessable()
            ->assertJsonPath('code', 'INVALID_PASSWORD_RESET_TOKEN');
    }

    public function test_an_authenticated_user_can_revoke_only_their_own_session(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        DB::table('sessions')->insert([
            [
                'id' => 'current-user-other-session',
                'user_id' => $user->getKey(),
                'ip_address' => '127.0.0.1',
                'user_agent' => 'Other browser',
                'payload' => 'payload',
                'last_activity' => now()->timestamp,
            ],
            [
                'id' => 'another-user-session',
                'user_id' => $otherUser->getKey(),
                'ip_address' => '127.0.0.1',
                'user_agent' => 'Other browser',
                'payload' => 'payload',
                'last_activity' => now()->timestamp,
            ],
        ]);

        $this->withoutMiddleware(ValidateCsrfToken::class)
            ->withHeader('Origin', 'http://localhost')
            ->actingAs($user, 'sanctum')->withSession([])
            ->deleteJson('/api/v1/auth/sessions/current-user-other-session')
            ->assertNoContent();
        $this->assertDatabaseMissing('sessions', ['id' => 'current-user-other-session']);

        $this->withoutMiddleware(ValidateCsrfToken::class)
            ->withHeader('Origin', 'http://localhost')
            ->actingAs($user, 'sanctum')->withSession([])
            ->deleteJson('/api/v1/auth/sessions/another-user-session')
            ->assertNotFound()
            ->assertJsonPath('code', 'NOT_FOUND');
    }

    public function test_private_authentication_routes_require_a_valid_session(): void
    {
        $this->getJson('/api/v1/auth/me')
            ->assertUnauthorized()
            ->assertJsonPath('code', 'UNAUTHENTICATED');

        $this->postJson('/api/v1/auth/logout')
            ->assertUnauthorized()
            ->assertJsonPath('code', 'UNAUTHENTICATED');
    }
}
