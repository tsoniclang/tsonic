import { setTimeout, setInterval, setImmediate, queueMicrotask } from "js:timers";

export function main(): void {
    const timer = setTimeout(move((): void => {}), 500);
    timer.unref();
    if (timer.hasRef()) throw new Error("unref");
    timer.ref();
    timer.refresh();
    timer.cancel();
    const repeat = setInterval(move((): void => {}), 500);
    repeat.cancel();
    const soon = setImmediate(move((): void => {}));
    soon.cancel();
    if (!timer.cancelled() || !repeat.isClosed() || !soon.cancelled()) throw new Error("cancel");
    queueMicrotask(move((): void => {}));
}
