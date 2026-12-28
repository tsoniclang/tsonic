import { toBytes } from "common:text";
import { Clone } from "lang:capabilities";
import { Completion } from "./completion";
import { StreamCompletion, WritableSink } from "./contracts";
import { WritableCore } from "./writable-core";

export class Writable implements WritableSink, StreamCompletion, Clone {
    private readonly core: WritableCore;

    constructor(sink: owned<WritableSink>) {
        const completion = new Completion(false, true);
        this.core = new WritableCore(move(sink), completion.clone());
    }

    write(data: owned<uint8[]>): Task<void> {
        return this.core.write(move(data));
    }

    write(data: string): Task<void> {
        const bytes = data.toBytes();
        return this.core.write(move(bytes));
    }

    end(): Task<void> {
        return this.core.end();
    }

    finished(): Task<void> {
        return this.core.finished();
    }

    close(): void {
        this.core.close();
    }

    writableEnded(): boolean {
        return this.core.writableEnded();
    }

    isClosed(): boolean {
        return this.core.isClosed();
    }
}
