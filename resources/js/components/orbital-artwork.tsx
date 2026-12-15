import { Pause, Play } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';

// Both public pages render the same orbit. Carry its pose across the Inertia swap.
const playback = { seconds: 0, paused: false };

const circle = Math.PI * 2;
const strands = Array.from({ length: 32 }, (_, strand) => {
    const phase = (strand / 32) * circle;

    return Array.from({ length: 157 }, (_, step) => {
        const t = (step / 156) * circle;
        const radius =
            0.69 + 0.24 * Math.cos(3 * t) + 0.105 * Math.cos(phase + 3 * t);

        return [
            radius * Math.cos(2 * t),
            radius * Math.sin(2 * t),
            0.36 * Math.sin(3 * t) + 0.105 * Math.sin(phase + 3 * t),
        ];
    });
});

export default function OrbitalArtwork() {
    const canvas = useRef<HTMLCanvasElement>(null);
    const [paused, setPaused] = useState(() => playback.paused);

    useLayoutEffect(() => {
        const element = canvas.current;
        const ctx = element?.getContext('2d');

        if (!element || !ctx) {
            return;
        }

        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        let width = 0;
        let height = 0;
        let frame = 0;
        let previous = 0;
        let visible = true;

        function draw() {
            if (!ctx) {
                return;
            }

            const t = playback.seconds;
            const angle = t * 0.28 + 0.45;
            const tilt = 0.65 + Math.sin(t * 0.25) * 0.22;
            const scale = Math.min(width * 0.415, height * 0.423);
            const x = width * 0.5;
            const y = height * 0.5;

            ctx.clearRect(0, 0, width, height);
            ctx.lineWidth = 0.8;
            ctx.strokeStyle = 'rgba(247,187,134,.32)';
            ctx.beginPath();
            ctx.ellipse(x, y, scale * 1.17, scale * 0.51, -0.48, 0, circle);
            ctx.stroke();

            strands.forEach((points, strand) => {
                ctx.beginPath();
                points.forEach(([a, b, c], index) => {
                    const u = a * Math.cos(angle) - b * Math.sin(angle);
                    const v = a * Math.sin(angle) + b * Math.cos(angle);
                    const depth = v * Math.sin(tilt) + c * Math.cos(tilt);
                    const perspective = scale / (1 - depth * 0.21);
                    const px = x + u * perspective;
                    const py =
                        y +
                        (v * Math.cos(tilt) - c * Math.sin(tilt)) * perspective;

                    if (index === 0) {
                        ctx.moveTo(px, py);
                    } else {
                        ctx.lineTo(px, py);
                    }
                });
                const glow =
                    (1 + Math.cos((strand / 32) * circle - t * 1.6)) / 2;
                ctx.strokeStyle =
                    strand < 8
                        ? `rgba(128,226,222,${0.3 + glow * 0.65})`
                        : `rgba(255,${Math.round(104 + glow * 116)},${Math.round(45 + glow * 124)},${0.27 + glow * 0.72})`;
                ctx.lineWidth = 0.7 + glow * 0.85;
                ctx.stroke();
            });

            for (let i = 0; i < 3; i++) {
                const orbit = t * 0.65 + (i * circle) / 3;
                const u = scale * 1.17 * Math.cos(orbit);
                const v = scale * 0.51 * Math.sin(orbit);
                ctx.beginPath();
                ctx.arc(
                    x + u * Math.cos(-0.48) - v * Math.sin(-0.48),
                    y + u * Math.sin(-0.48) + v * Math.cos(-0.48),
                    2.4,
                    0,
                    circle,
                );
                ctx.fillStyle = '#fff1d6';
                ctx.fill();
            }
        }

        function tick(time: number) {
            playback.seconds += previous
                ? Math.min((time - previous) / 1000, 0.05)
                : 0;
            previous = time;
            draw();
            frame = requestAnimationFrame(tick);
        }
        function refresh() {
            cancelAnimationFrame(frame);
            previous = 0;
            draw();

            if (!paused && visible && !document.hidden && !motion.matches) {
                frame = requestAnimationFrame(tick);
            }
        }

        const resizeCanvas = () => {
            const pixelRatio = Math.min(window.devicePixelRatio, 2);
            width = element.clientWidth;
            height = element.clientHeight;
            element.width = Math.round(width * pixelRatio);
            element.height = Math.round(height * pixelRatio);
            ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
            refresh();
        };
        resizeCanvas();
        const resize = new ResizeObserver(resizeCanvas);
        const observer = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            refresh();
        });
        resize.observe(element);
        observer.observe(element);
        motion.addEventListener('change', refresh);
        document.addEventListener('visibilitychange', refresh);

        return () => {
            cancelAnimationFrame(frame);
            resize.disconnect();
            observer.disconnect();
            motion.removeEventListener('change', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [paused]);

    return (
        <div className="relative isolate h-full w-full [view-transition-name:esc-orbit]">
            <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_48%,#83431f50,transparent_64%)]"
            />
            <canvas
                ref={canvas}
                aria-hidden="true"
                className="absolute inset-0 size-full"
            />
            <button
                type="button"
                aria-label={paused ? 'Putar animasi' : 'Jeda animasi'}
                title={paused ? 'Putar animasi' : 'Jeda animasi'}
                onClick={() => {
                    playback.paused = !paused;
                    setPaused(playback.paused);
                }}
                className="absolute right-2 bottom-2 grid size-10 place-items-center rounded-full border border-white/20 bg-black/50 text-stone-200 hover:bg-white/15 motion-reduce:hidden"
            >
                {paused ? (
                    <Play className="size-4" />
                ) : (
                    <Pause className="size-4" />
                )}
            </button>
        </div>
    );
}
