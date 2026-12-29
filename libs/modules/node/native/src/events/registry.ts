import { eventOwner } from "common:events/program";
import { releaseSignal } from "common:process/signals";
import type { Ticket } from "common:events/registry";
import type { Notice } from "common:events/types";
export { Owner, Ticket } from "common:events/registry";
export { eventOwner } from "common:events/program";

export function privateKey(): int64 {
    return eventOwner().privateKey();
}

export function removal(registration: owned<Ticket>): () => void {
    return move((): void => {
        const number = registration.detach();
        if (number !== null) {
            releaseSignal(number);
        }
    });
}

export function endingListener(before: boolean, listener: owned<(code: int32) => void>): Ticket {
    return eventOwner().endingListener(before, move(listener));
}

export function failureListener(task: boolean, listener: owned<Notice>): Ticket {
    return eventOwner().failureListener(task, move(listener));
}

export function warningListener(listener: owned<Notice>): Ticket {
    return eventOwner().warningListener(move(listener));
}

export function streamListener(fd: int32, drain: boolean, listener: owned<Notice>): Ticket {
    return eventOwner().streamListener(fd, drain, move(listener));
}

export function reportStream(fd: int32, drain: boolean, message: string): void {
    eventOwner().reportStream(fd, drain, message);
}

export function signalListener(number: int32 | null, listener: owned<(number: int32) => void>): Ticket {
    return eventOwner().signalListener(number, move(listener));
}

export function dispatchSignal(number: int32): void {
    eventOwner().dispatchSignal(number);
}

export function privateListener(key: int64, listener: owned<(code: int32) => void>): Ticket {
    return eventOwner().privateListener(key, move(listener));
}

export function dispatchPrivate(key: int64, code: int32): void {
    eventOwner().dispatchPrivate(key, code);
}

export function endPrivate(key: int64): void {
    eventOwner().endPrivate(key);
}
