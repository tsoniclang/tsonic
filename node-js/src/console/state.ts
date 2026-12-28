import { ImplicitlyCopyable } from "lang:capabilities";
import { int64From, uint32From } from "common:numbers/exact";
import { ConsoleState as HostConsoleState, defaultState as jsDefaultState } from "./state-host.js";
// Only scalar state can live beyond a call to a module function.
export class ConsoleState implements ImplicitlyCopyable {
    private readonly handle: HostConsoleState;

    constructor(handle: HostConsoleState) { this.handle = handle; }

    constructor() {
        this.handle = new HostConsoleState();
    }

    depth(): uint32 {
        return uint32From(this.handle.depth());
    }

    setDepth(value: uint32): void {
        this.handle.setDepth(float64(value));
    }

    count(label: string): int64 | null {
        return readInt64OrNull(this.handle.count(label));
    }

    setCount(label: string, value: int64): void {
        this.handle.setCount(label, `${value}`);
    }

    start(label: string): int64 | null {
        return readInt64OrNull(this.handle.start(label));
    }

    setStart(label: string, value: int64 | null): void {
        this.handle.setStart(label, sendInt64OrNull(value));
    }
}

export function defaultState(): ConsoleState {
    return new ConsoleState(jsDefaultState());
}

function readInt64OrNull(item: string | null): int64 | null {
    if (item === null) return null;
    return int64From(item);
}

function sendInt64OrNull(item: int64 | null): string | null {
    if (item === null) return null;
    return `${item}`;
}
