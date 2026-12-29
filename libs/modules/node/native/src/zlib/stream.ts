import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";

import { ByteQueue } from "../stream/state";
import { getDefaultHighWaterMark, Duplex, ReadableSource, Transform, WritableSink } from "../stream";
import { Wake } from "common:tasks/completion";
import { Codec as NativeCodec, step } from "common:compression/codec";

class State {
    codec: NativeCodec | null;
    output: ByteQueue;
    readonly limit: uint64;
    failure: string | null;
    ended: boolean;
    closed: boolean;

    constructor(codec: owned<NativeCodec>) {
        this.codec = move(codec);
        this.output = new ByteQueue();
        this.limit = uint64(getDefaultHighWaterMark(false));
        this.failure = null;
        this.ended = false;
        this.closed = false;
    }
}

// A Duplex admits one read and one write. Stop pulling at the byte limit.
class Filter implements ReadableSource, WritableSink, Clone {
    private readonly state: Rc<Mutex<State>>;
    private readonly readers: Wake;
    private readonly writers: Wake;

    constructor(codec: owned<NativeCodec>) {
        this.state = new Rc<Mutex<State>>(new Mutex<State>(new State(move(codec))));
        this.readers = new Wake();
        this.writers = new Wake();
    }

    async read(): Task<uint8[] | null> {
        const self = this.clone();
        while (true) {
            {
                let guard = self.state.value.lock();
                const message = guard.value.failure;
                if (message !== null) {
                    throw new Error(message);
                }
                if (!guard.value.output.isEmpty()) {
                    const data = guard.value.output.take();
                    self.writers.wake();
                    return move(data);
                }
                if (guard.value.ended || guard.value.closed) {
                    return null;
                }
            }
            await self.readers.wait();
        }
    }

    private take(): NativeCodec {
        let guard = this.state.value.lock();
        const codec = replace(guard.value.codec, null);
        if (codec === null) {
            throw new Error("ERR_STREAM_PREMATURE_CLOSE: Premature close");
        }
        return move(codec);
    }

    private async feed(data: owned<uint8[]>, final: boolean): Task<void> {
        const self = this.clone();
        try {
            let codec = await step(self.take(), move(data), final);
            while (true) {
                const chunk = codec.take();
                if (chunk === null) {
                    break;
                }
                while (true) {
                    {
                        let guard = self.state.value.lock();
                        if (guard.value.closed) {
                            return;
                        }
                        if (guard.value.output.isEmpty() || guard.value.output.byteCount() < guard.value.limit) {
                            guard.value.output.push(move(chunk));
                            break;
                        }
                    }
                    await self.writers.wait();
                }
                self.readers.wake();
                codec = await step(move(codec), null, final);
            }
            {
                let guard = self.state.value.lock();
                if (final) {
                    guard.value.ended = true;
                } else if (!guard.value.closed) {
                    guard.value.codec = move(codec);
                }
            }
        } catch (error) {
            {
                let guard = self.state.value.lock();
                guard.value.failure = error.message;
            }
            self.readers.wake();
            throw move(error);
        }
        self.readers.wake();
    }

    write(data: owned<uint8[]>): Task<void> {
        return this.feed(move(data), false);
    }

    end(): Task<void> {
        return this.feed([], true);
    }

    close(): void {
        {
            let guard = this.state.value.lock();
            guard.value.closed = true;
            guard.value.output.clear();
            guard.value.codec = null;
        }
        this.readers.wake();
        this.writers.wake();
    }
}

export function transform(codec: owned<NativeCodec>): Transform {
    const filter = new Filter(move(codec));
    return new Transform(new Duplex(filter.clone(), move(filter)));
}
