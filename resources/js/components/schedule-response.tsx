import { useForm } from '@inertiajs/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

export default function ScheduleResponse({
    id,
    role,
}: {
    id: number;
    role: string;
}) {
    const [open, setOpen] = useState(false);
    const form = useForm({ reason: '' });
    const submit = (action: 'accept' | 'decline') => {
        form.post(`/dashboard/volunteer-assignments/${id}/${action}`, {
            preserveScroll: true,
            onSuccess: () => {
                setOpen(false);
                toast.success(
                    action === 'accept'
                        ? 'Jadwal diterima.'
                        : 'Penolakan jadwal terkirim.',
                );
            },
            onError: (errors) =>
                toast.error(
                    Object.values(errors)[0] || 'Respons gagal disimpan.',
                ),
        });
    };

    return (
        <div className="flex flex-wrap gap-2">
            <Button
                type="button"
                size="sm"
                disabled={form.processing}
                onClick={() => submit('accept')}
            >
                Terima
            </Button>
            <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={form.processing}
                onClick={() => setOpen(true)}
            >
                Tolak
            </Button>
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Tolak jadwal {role}</DialogTitle>
                        <DialogDescription>
                            Berikan alasan agar penjadwal dapat mencari
                            pengganti.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-3"
                        onSubmit={(event) => {
                            event.preventDefault();
                            submit('decline');
                        }}
                    >
                        <Label htmlFor={`decline-${id}`}>
                            Alasan penolakan
                        </Label>
                        <textarea
                            id={`decline-${id}`}
                            required
                            minLength={5}
                            maxLength={1000}
                            className="w-full rounded-md border p-2"
                            rows={3}
                            value={form.data.reason}
                            onChange={(event) =>
                                form.setData('reason', event.target.value)
                            }
                        />
                        {form.errors.reason && (
                            <p
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {form.errors.reason}
                            </p>
                        )}
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={
                                    form.processing ||
                                    form.data.reason.trim().length < 5
                                }
                            >
                                Kirim penolakan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
