<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EventVolunteer extends Model
{
    /**
     * The database connection that should be used by the model.
     *
     * @var string
     */
    protected $connection = 'mysql';

    protected $with = ['scheduler:id,name'];

    protected $hidden = ['scheduler', 'scheduler_id'];

    protected $fillable = [
        'event_id',
        'replaces_id',
        'role_category',
        'role_name',
        'member_id',
        'response_status',
        'response_reason',
        'responded_at',
        'attendance_confirmed',
        'attendance_confirmed_at',
    ];

    protected $casts = [
        'responded_at' => 'datetime',
        'attendance_confirmed' => 'boolean',
        'attendance_confirmed_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::saving(function (self $assignment): void {
            if (! $assignment->exists || $assignment->isDirty('member_id')) {
                $assignment->recordScheduler(auth()->user());
            }
        });
    }

    public function scheduler(): BelongsTo
    {
        return $this->belongsTo(User::class, 'scheduler_id');
    }

    public function recordScheduler(?User $user): void
    {
        $this->scheduler()->associate($user);
        $this->scheduled_by_name = $user?->name;
    }

    protected function scheduledByName(): Attribute
    {
        return Attribute::get(fn (?string $value) => $this->scheduler?->name ?? $value);
    }

    public function acceptSchedule(): void
    {
        $updated = static::whereKey($this->id)
            ->where('member_id', $this->member_id)
            ->where(fn ($query) => $query->whereNull('response_status')
                ->orWhereNotIn('response_status', ['declined', 'rejected']))
            ->update(['response_status' => 'accepted', 'response_reason' => null, 'responded_at' => now()]);

        if (! $updated && $this->fresh()?->response_status !== 'accepted') {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'assignment' => 'Jadwal ini sudah berubah. Muat ulang jadwal.',
            ]);
        }
    }

    public function event()
    {
        return $this->belongsTo(Event::class);
    }
}
