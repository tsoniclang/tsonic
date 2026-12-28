import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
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
class Filter implements ReadableSource, WritableSink, Copyable {
    private readonly state: Shared<Mutex<State>>;
    private readonly readers: Wake;
    private readonly writers: Wake;

    constructor(codec: owned<NativeCodec>) {
        this.state = new Shared<Mutex<State>>(new Mutex<State>(new State(move(codec))));
        this.readers = new Wake();
        this.writers = new Wake();
    }

    async read(): Task<uint8[] | null> {
        const self = copy(this);
        while (true) {
            {
                using guard = self.state.value.lock();
                const message = guard.value.failure;
                if (message !== null) throw new Error(message);
                if (!guard.value.output.isEmpty()) {
                    const data = guard.value.output.take();
                    self.writers.wake();
                    return move(data);
                }
                if (guard.value.ended || guard.value.closed) return null;
            }
            await self.readers.wait();
        }
    }

    private take(): NativeCodec {
        using guard = this.state.value.lock();
        const codec = replace(guard.value.codec, null);
        if (codec === null) throw new Error("ERR_STREAM_PREMATURE_CLOSE: Premature close");
        return move(codec);
    }

    private async feed(data: owned<uint8[]>, final: boolean): Task<void> {
        const self = copy(this);
        try {
            let codec = await step(self.take(), move(data), final);
            while (true) {
                const chunk = codec.take();
                if (chunk === null) break;
                while (true) {
                    {
                        using guard = self.state.value.lock();
                        if (guard.value.closed) return;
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
                using guard = self.state.value.lock();
                if (final) guard.value.ended = true;
                else if (!guard.value.closed) guard.value.codec = move(codec);
            }
        } catch (error) {
            {
                using guard = self.state.value.lock();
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
            using guard = this.state.value.lock();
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
    return new Transform(new Duplex(copy(filter), move(filter)));
}
