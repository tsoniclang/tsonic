import { Atomic, Acquire, Release, Relaxed, AcqRel, SeqCst, fence } from "common:atomic";

// Refuse the indicated use. Release success permits only Relaxed failure.
export function main(): void {
    const x = new Atomic<uint32>(0);
    x.compareExchange(0, 1, Release, Acquire);
}
