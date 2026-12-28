import { Atomic } from "common:atomic";
import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";

import { ReadableSource } from "./contracts";

class ReaderHandle {
    private readonly source: ReadableSource;
    private readonly ended: Atomic<boolean>;

    constructor(source: owned<ReadableSource>) {
        this.source = move(source);
        this.ended = new Atomic<boolean>(false);
    }

    read(): Task<uint8[] | null> {
        return this.source.read();
    }

    markEnd(): void {
        this.ended.store(true);
    }

    @drop
    release(this: mut<ReaderHandle>): void {
        if (this.ended.load()) {
            return;
        }
        try {
            this.source.close();
        } catch {
        }
    }
}

async function* readValues(
    handle: owned<ReaderHandle>
): AsyncSequence<uint8[]> {
    while (true) {
        const chunk = await handle.read();
        if (chunk === null) {
            handle.markEnd();
            return;
        }
        yield move(chunk);
    }
}

export function valuesOf(
    source: owned<ReadableSource>
): AsyncSequence<uint8[]> {
    const handle = new ReaderHandle(move(source));
    return readValues(move(handle));
}
