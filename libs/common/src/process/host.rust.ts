import { Mutex } from "../mutex";
import { process, slot } from "../threads";
import { split, startsWith, find, slice, end, trim, isEmpty, toBytes } from "../text";
import { type Endpoint, type File, adopt, intoDescriptor } from "platform:io";
import { linux } from "platform:system/host";
import { statusText, changeMask, invalidSignal } from "platform:process";
import { Slot, register, unregister } from "platform:process/signals";

function linuxMask(): uint32 {
    const text = statusText();
    for (const line of text.split("\n")) {
        if (!line.startsWith("Umask:")) {
            continue;
        }
        const colon = line.find(":");
        if (colon === null) {
            break;
        }
        const digits = line.slice(colon.next() ?? line.end()).trim();
        if (digits.isEmpty()) {
            break;
        }
        let value: uint32 = 0;
        for (const byte of digits.toBytes()) {
            if (byte < 48 || byte > 55 || value > 63) {
                throw new Error("Invalid Linux file mask");
            }
            value = value * 8 + uint32(byte) - 48;
        }
        return value;
    }
    throw new Error("Missing Linux file mask");
}

class MaskLock {}

function createMaskLock(): Mutex<MaskLock> {
    return new Mutex<MaskLock>(new MaskLock());
}

export function fileMask(mask: uint32 | null): uint32 {
    const lock = slot<Mutex<MaskLock>>(process, createMaskLock);
    let guard = lock.value.lock();
    if (mask !== null) {
        return changeMask(mask & 0o777);
    }
    if (linux()) {
        return linuxMask();
    }
    const old = changeMask(0o077);
    changeMask(old);
    return old;
}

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
