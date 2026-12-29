import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { isEmpty, toBytes } from "common:text";
import { AsyncSequence } from "lang:sequences";

import { uint32From } from "common:numbers/exact";
import {
    HostHeaderSnapshot_Object,
    finishedStream,
    http2Stream,
    onStreamClose,
    onStreamError,
    onStreamResponse as jsOnStreamResponse,
    onStreamTimeout,
    onStreamTrailers as jsOnStreamTrailers,
    onStreamWantTrailers,
    streamId as jsStreamId,
} from "./channel-host.js";
export { additionalHeaders, respond, sendTrailers } from "./channel-host.js";
import { EventSubscription } from "../events";
import {
    NativePort,
    NativeStream,
    StreamReader,
    adoptNative,
    closeNative,
    endNative,
    writeNative,
} from "../stream/platform";
import { StreamPlatform } from "./handles";
import { StringDecoder } from "../string_decoder";
import { HeaderSnapshot } from "../http/headers";

function closeStreamWithCode(stream: StreamPlatform, code: uint32): void {
    if (!stream.closed() && !stream.destroyed()) {
        stream.close(float64(code));
    }
}
function setStreamTimeout(stream: StreamPlatform, milliseconds: uint32): void {
    stream.setTimeout(float64(milliseconds));
}
function streamId(stream: StreamPlatform): uint32 {
    return uint32From(jsStreamId(stream));
}

function onStreamResponse(
    stream: StreamPlatform,
    sink: owned<(headers: owned<HeaderSnapshot>) => void>,
): origins<() => void, sink> {
    const stored = move(sink);
    return jsOnStreamResponse(
        stream,
        move(headers => stored(readHeaderSnapshot(headers))),
    );
}
function onStreamTrailers(
    stream: StreamPlatform,
    sink: owned<(headers: owned<HeaderSnapshot>) => void>,
): origins<() => void, sink> {
    const stored = move(sink);
    return jsOnStreamTrailers(
        stream,
        move(headers => stored(readHeaderSnapshot(headers))),
    );
}

async function* streamValues(port: owned<NativePort>, reader: owned<StreamReader>): AsyncSequence<uint8[]> {
    let complete = false;
    try {
        while (true) {
            const chunk = await reader.read();
            if (chunk === null) {
                complete = true;
                return;
            }
            yield move(chunk);
        }
    } finally {
        if (!complete) {
            closeNative(port);
        }
    }
}

export class Http2StreamCore {
    private readonly native: StreamPlatform;
    private readonly port: NativePort;
    private readonly reader: StreamReader;
    private readonly decoder: Rc<Mutex<StringDecoder>>;

    constructor(native: StreamPlatform) {
        this.native = native;
        const port = adoptNative(http2Stream(native), true);
        this.port = port.clone();
        this.reader = new StreamReader(move(port));
        this.decoder = new Rc<Mutex<StringDecoder>>(new Mutex<StringDecoder>(new StringDecoder()));
    }

    read(): Task<uint8[] | null> {
        return this.reader.read();
    }

    async readText(): Task<string | null> {
        const reader = this.reader.clone();
        const decoder = this.decoder.clone();
        const chunk = await reader.read();
        if (chunk === null) {
            let tail = "";
            {
                let guard = decoder.value.lock();
                tail = guard.value.end();
            }
            if (tail.isEmpty()) {
                return null;
            }
            return tail;
        }
        let text = "";
        {
            let guard = decoder.value.lock();
            text = guard.value.write(chunk);
        }
        return text;
    }

    write(data: owned<uint8[]>): Task<void> {
        return writeNative(this.port, move(data));
    }

    writeText(data: string): Task<void> {
        const bytes = data.toBytes();
        return writeNative(this.port, move(bytes));
    }

    end(): Task<void> {
        return endNative(this.port);
    }

    async endText(data: string): Task<void> {
        const port = this.port.clone();
        const bytes = data.toBytes();
        await writeNative(port, move(bytes));
        await endNative(port);
    }

    async endBytes(data: owned<uint8[]>): Task<void> {
        const port = this.port.clone();
        await writeNative(port, move(data));
        await endNative(port);
    }

    close(): void {
        closeNative(this.port);
    }

    closeWithCode(code: uint32): void {
        try {
            closeStreamWithCode(this.native, code);
        } finally {
            closeNative(this.port);
        }
    }

    id(): uint32 {
        return streamId(this.native);
    }
    closed(): boolean {
        return this.native.closed();
    }
    destroyed(): boolean {
        return this.native.destroyed();
    }
    setTimeout(milliseconds: uint32): void {
        setStreamTimeout(this.native, milliseconds);
    }

    values(): AsyncSequence<uint8[]> {
        return streamValues(this.port.clone(), this.reader.clone());
    }

    finished(): Task<void> {
        return finishedStream(this.native);
    }
}

export function subscribeStreamResponse(
    stream: StreamPlatform,
    sink: owned<(headers: owned<HeaderSnapshot>) => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onStreamResponse(stream, move(sink)));
}

export function subscribeStreamTrailers(
    stream: StreamPlatform,
    sink: owned<(headers: owned<HeaderSnapshot>) => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onStreamTrailers(stream, move(sink)));
}

export function subscribeStreamWantTrailers(
    stream: StreamPlatform,
    sink: owned<() => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onStreamWantTrailers(stream, move(sink)));
}

export function subscribeStreamTimeout(
    stream: StreamPlatform,
    sink: owned<() => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onStreamTimeout(stream, move(sink)));
}

export function subscribeStreamError(
    stream: StreamPlatform,
    sink: owned<(error: Error) => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onStreamError(stream, move(sink)));
}

export function subscribeStreamClose(
    stream: StreamPlatform,
    sink: owned<() => void>,
): origins<EventSubscription, sink> {
    return new EventSubscription(onStreamClose(stream, move(sink)));
}

function readHeaderSnapshot(item: HostHeaderSnapshot_Object): HeaderSnapshot {
    return {
        names: item.names(),
        values: item.values(),
    };
}
