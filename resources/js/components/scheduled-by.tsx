export default function ScheduledBy({ name }: { name?: string | null }) {
    return name ? (
        <span className="block text-xs font-normal break-words text-muted-foreground">
            Dijadwalkan oleh {name}
        </span>
    ) : null;
}
