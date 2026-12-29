import { TimerHandle, timeoutWait } from "common:timers";

export async function main(): Task<void> {
    const timer = new TimerHandle(
        (): void => {
            throw new Error("Cancelled timer");
        },
        60000,
        false,
    );
    const alias = timer.clone();
    timer.unref();
    if (alias.hasRef()) {
        throw new Error("Stale reference");
    }
    alias.ref();
    timer.refresh();
    alias.close();
    timer.close();
    if (!timer.isClosed() || !alias.cancelled()) {
        throw new Error("Close");
    }
    await timeoutWait(1, true);
}
