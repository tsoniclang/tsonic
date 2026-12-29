import { TimerHandle, timeoutWait } from "common:timers";

// Refuse the indicated use. Clone the handle before transferring its only owner.
function consume(x: owned<TimerHandle>): void {
    x.close();
}
export function main(): void {
    const t = new TimerHandle((): void => {}, 1, false);
    consume(move(t));
    t.refresh();
}
