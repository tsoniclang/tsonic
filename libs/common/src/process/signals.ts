import { Atomic } from "../atomic";
import { Mutex } from "../mutex";
import { Rc } from "../rc";
import { executor, slot } from "../threads";
import type { Endpoint } from "platform:io";
import { close } from "../executor/broker";
import { signalSource, releaseSignal as restore } from "./host";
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
    readonly source: Rc<Signal>;
    count: uint32;

    constructor(number: int32) {
        this.source = new Rc<Signal>(new Signal(number));
        this.count = 1;
    }
}

class Subscriptions {
    readonly entries: Mutex<Lease[]>;
    constructor() {
        this.entries = new Mutex<Lease[]>([]);
    }
}

function create(): Subscriptions {
    return new Subscriptions();
}

export function prepareSignal(number: int32): Rc<Signal> | null {
    const state = slot<Subscriptions>(executor, create);
    let guard = state.value.entries.lock();
    for (let i: uint32 = 0; i < guard.value.len(); i += 1) {
        if (guard.value[i].source.value.number === number) {
            guard.value[i].count += 1;
            return null;
        }
    }
    if (guard.value.len() === 4294967295) {
        throw new Error("Too many signal subscriptions");
    }
    guard.value.reserve(1);
    const lease = new Lease(number);
    const source = lease.source.clone();
    guard.value.push(move(lease));
    return move(source);
}

export function releaseSignal(number: int32): void {
    const state = slot<Subscriptions>(executor, create);
    let last: Lease | null = null;
    {
        let guard = state.value.entries.lock();
        for (let i: uint32 = 0; i < guard.value.len(); i += 1) {
            if (guard.value[i].source.value.number !== number) {
                continue;
            }
            guard.value[i].count -= 1;
            if (guard.value[i].count !== 0) {
                return;
            }
            guard.value[i].source.value.live.store(false);
            last = guard.value.remove(i);
            break;
        }
    }
    if (last !== null) {
        try {
            close(last.source.value.port);
        } finally {
            restore(number);
        }
    }
}
