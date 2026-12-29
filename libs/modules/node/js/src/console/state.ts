import { Copy } from "lang:capabilities";
import { int64From, uint32From } from "common:numbers/exact";
import { ConsoleState as HostConsoleState } from "./state-host.js";
export class ConsoleState implements Copy {
    private readonly handle: HostConsoleState;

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

function readInt64OrNull(item: string | null): int64 | null {
    if (item === null) {
        return null;
    }
    return int64From(item);
}

function sendInt64OrNull(item: int64 | null): string | null {
    if (item === null) {
        return null;
    }
    return `${item}`;
}
