<?php

namespace App\Notifications;

use App\Enums\FamilyRole;
use App\Models\Family;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class FamilyInvitationNotification extends Notification
{
    use Queueable;

    public function __construct(private readonly Family $family, private readonly FamilyRole $role, private readonly string $email) {}

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /**
     * Get the mail representation of the notification.
     */
    public function toMail(object $notifiable): MailMessage
    {
        $registrationUrl = rtrim((string) env('FRONTEND_URL', config('app.url')), '/').'/registro?'.http_build_query(['email' => $this->email]);
        $role = $this->role === FamilyRole::Admin ? 'administradora' : 'cuidadora';

        return (new MailMessage)
            ->subject('Invitación a la familia '.$this->family->name.' en Anyalí')
            ->greeting('¡Te invitaron a Anyalí!')
            ->line('Te invitaron a colaborar como '.$role.' en la familia '.$this->family->name.'.')
            ->line('Crea una cuenta o inicia sesión con este mismo correo para aceptar la invitación automáticamente.')
            ->action('Crear mi cuenta', $registrationUrl)
            ->line('Si no esperabas esta invitación, puedes ignorar este correo.');
    }

    /**
     * Get the array representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toArray(object $notifiable): array
    {
        return ['familyId' => $this->family->public_id, 'role' => $this->role->value];
    }
}
