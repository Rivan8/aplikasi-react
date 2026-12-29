<?php

namespace App\Notifications;

use App\Models\Event;
use App\Models\User;
use App\Notifications\Channels\ExpoPushChannel;
use App\Notifications\Channels\FcmPushChannel;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Carbon;

class VolunteerScheduledNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public $tries = 3;

    public function __construct(
        private readonly Event $event,
        private readonly string $roleName,
        private readonly int $assignmentId,
        private readonly ?string $schedulerName = null,
    ) {
        $this->afterCommit = true;
    }

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        if (! $notifiable instanceof User) {
            return ['mail'];
        }

        $channels = [];

        if (is_string($notifiable->email) && $notifiable->email !== '') {
            $channels[] = 'mail';
        }

        if (is_string($notifiable->fcm_token) && $notifiable->fcm_token !== '') {
            $channels[] = FcmPushChannel::class;
        } elseif (is_string($notifiable->expo_push_token) && $notifiable->expo_push_token !== '') {
            $channels[] = ExpoPushChannel::class;
        }

        return $channels;
    }

    private function pushContent(): array
    {
        $date = $this->event->date ? Carbon::parse($this->event->date)->locale('id')->translatedFormat('l, j M Y') : null;
        $time = $this->event->time ? substr((string) $this->event->time, 0, 5) : null;

        return [
            'title' => 'Jadwal pelayanan · '.$this->event->title,
            'body' => implode(' · ', array_filter([$this->roleName, $date, $time, ! empty($this->schedulerName) ? 'Dijadwalkan oleh '.$this->schedulerName : null])),
        ];
    }

    private function pushData(): array
    {
        return [
            'category' => 'schedule_pending',
            'notificationId' => (string) (1000000 + $this->assignmentId),
            'event_id' => (string) $this->event->getKey(),
            'assignment_id' => (string) $this->assignmentId,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function toExpo(object $notifiable): array
    {
        return [
            'to' => $notifiable->expo_push_token,
            ...$this->pushContent(),
            'sound' => 'default',
            'channelId' => 'default',
            'badge' => $notifiable->unreadMobileNotificationCount(),
            'data' => $this->pushData(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function toFcm(object $notifiable): array
    {
        $content = $this->pushContent();
        $badge = $notifiable->unreadMobileNotificationCount();

        return [
            'notification' => $content,
            'data' => [...$this->pushData(), ...$content, 'badge' => (string) $badge],
            'android' => [
                'priority' => 'high',
                'notification' => [
                    'channel_id' => 'default',
                    'notification_count' => $badge,
                    'sound' => 'default',
                ],
            ],
            'apns' => [
                'payload' => [
                    'aps' => [
                        'sound' => 'default',
                        'badge' => $badge,
                    ],
                ],
            ],
        ];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $eventDate = $this->event->date
            ? Carbon::parse($this->event->date)->locale('id')->translatedFormat('l, j F Y')
            : '-';
        $eventTime = $this->event->time
            ? date('H:i', strtotime((string) $this->event->time))
            : '-';
        $attendanceTime = $this->event->attendance_start_time
            ? date('H:i', strtotime((string) $this->event->attendance_start_time))
            : $eventTime;

        $data = [
            'name' => $notifiable->name ?? 'Jemaat',
            'eventTitle' => $this->event->title ?: 'Event Pelayanan',
            'roleName' => $this->roleName,
            'schedulerName' => $this->schedulerName ?? null,
            'eventDate' => $eventDate,
            'eventTime' => $eventTime,
            'attendanceTime' => $attendanceTime,
            'eventLocation' => $this->event->location ?: '-',
            'actionUrl' => 'https://pcs.myesc.id/my/events/'.$this->event->getKey(),
        ];

        return (new MailMessage)
            ->subject('Jadwal Pelayanan Baru: '.($this->event->title ?: 'Event Pelayanan'))
            ->view('emails.volunteer-scheduled', $data)
            ->text('emails.volunteer-scheduled-text', $data);
    }
}
