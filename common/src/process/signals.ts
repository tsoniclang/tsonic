import { Mutex, Atomic } from "lang:threads";
import { slot, executor } from "platform:loop";
import { type Endpoint, close } from "platform:io";
import { signalSource, releaseSignal as restore } from "platform:process";
import { nativeCode } from "./native-code";

export class Signal {
    readonly number: int32;
    readonly port: Endpoint;
    readonly live: Atomic<boolean>;

    constructor(number: int32) {
        this.number = number;
        this.live = new Atomic<boolean>(true);
        this.port = signalSource(number, nativeCode);
    }
}

class Lease {
    readonly source: Shared<Signal>;
    count: uint32;

    constructor(number: int32) {
        this.source = new Shared<Signal>(new Signal(number));
        this.count = 1;
    }
}

class Subscriptions {
    readonly entries: Mutex<Lease[]>;
    constructor() { this.entries = new Mutex<Lease[]>([]); }
}

function create(): Subscriptions { return new Subscriptions(); }

export function prepareSignal(number: int32): Shared<Signal> | null {
    const state = slot<Subscriptions>(executor, create);
    using guard = state.value.entries.lock();
    for (let i: uint32 = 0; i < guard.value.count; i += 1) {
        if (guard.value[i].source.value.number === number) {
            guard.value[i].count += 1;
            return null;
        }
    }
    if (guard.value.count === 4294967295) throw new Error("Too many signal subscriptions");
    guard.value.reserve(guard.value.count + 1);
    const lease = new Lease(number);
    const source = copy(lease.source);
    guard.value.add(move(lease));
    return move(source);
}

export function releaseSignal(number: int32): void {
    const state = slot<Subscriptions>(executor, create);
    let last: Lease | null = null;
    {
        using guard = state.value.entries.lock();
        for (let i: uint32 = 0; i < guard.value.count; i += 1) {
            if (guard.value[i].source.value.number !== number) continue;
            guard.value[i].count -= 1;
            if (guard.value[i].count !== 0) return;
            guard.value[i].source.value.live.store(false);
            last = guard.value.remove(i);
            break;
        }
    }
    if (last !== null) {
        try { close(last.source.value.port); }
        finally { restore(number); }
    }
}
