import { Mutex } from "../mutex";
import { process, slot } from "../threads";
import { type Endpoint, type File, adopt, intoDescriptor } from "platform:io";
import { invalidSignal } from "platform:process";
import { Slot, register, unregister } from "platform:process/signals";

// Both ends survive restoration. An earlier handler may still write.
class Signals {
    readonly channels: Mutex<Slot[]>;

    constructor() {
        let entries: Slot[] = [];
        entries.reserve(128);
        for (let i = 0; i < 128; i += 1) {
            entries.push(new Slot());
        }
        this.channels = new Mutex<Slot[]>(move(entries));
    }
}

function createSignals(): Signals {
    return new Signals();
}

function signalFile(number: int32, nativeCode: (error: Error) => int32 | null): File {
    if (number <= 0 || number >= 128) {
        invalidSignal();
    }
    const table = slot<Signals>(process, createSignals);
    let guard = table.value.channels.lock();
    return register(guard.value[uint32(number)], number, nativeCode);
}

export function signalSource(number: int32, nativeCode: (error: Error) => int32 | null): Endpoint {
    return adopt(signalFile(number, nativeCode));
}

export function signalDescriptor(number: int32, nativeCode: (error: Error) => int32 | null): int32 {
    return intoDescriptor(signalFile(number, nativeCode));
}

export function releaseSignal(number: int32): void {
    if (number <= 0 || number >= 128) {
        invalidSignal();
    }
    const table = slot<Signals>(process, createSignals);
    let guard = table.value.channels.lock();
    unregister(guard.value[uint32(number)], number);
}
