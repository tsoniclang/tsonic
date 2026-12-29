import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";
import { Piping, pipe, retain } from "./pipe";
import { PipeToOptions, StreamStrategy, TransformStreamTransformer } from "./model";
import { NativeReadableStream, StreamLifetime } from "./read";
import { ReadableStream } from "./readable";
import { demand } from "./source";
import { NativeWritableStream, WritableStreamDefaultController } from "./write";
import { Sink, WritableStream, done, serve } from "./writable";
import { NativeReadableStreamDefaultController, ReadableStreamDefaultController } from "./read";
import { NativeWritableStreamDefaultController } from "./write";

export class NativeTransformStreamDefaultController implements Clone {
    readonly input: NativeWritableStreamDefaultController;
    readonly output: NativeReadableStreamDefaultController;

    constructor(input: NativeWritableStreamDefaultController, output: NativeReadableStreamDefaultController) {
        this.input = input.clone();
        this.output = output.clone();
    }
}

export class TransformStreamDefaultController implements Clone {
    private readonly handle: NativeTransformStreamDefaultController;
    constructor(handle: NativeTransformStreamDefaultController) {
        this.handle = handle.clone();
    }
    enqueue(chunk: owned<uint8[]>): void {
        new ReadableStreamDefaultController(this.handle.output).enqueue(move(chunk));
    }
    terminate(): void {
        new ReadableStreamDefaultController(this.handle.output).close();
        this.handle.input.fail("The transform has ended");
    }
    error(message: string): void {
        new ReadableStreamDefaultController(this.handle.output).error(message);
        this.handle.input.fail(message);
    }
    desiredSize(): int64 | null {
        return new ReadableStreamDefaultController(this.handle.output).desiredSize();
    }
}

async function convert(
    handle: owned<NativeTransformStreamDefaultController>,
    callbacks: owned<Rc<TransformStreamTransformer>>,
    chunk: owned<uint8[]>,
): Task<void> {
    if ((await demand(handle.output.clone(), null, true)) === null) {
        throw new Error("The transform has ended");
    }
    const controller = new TransformStreamDefaultController(handle);
    const transformer: borrow<TransformStreamTransformer> = callbacks.value;
    if (transformer.transform === null) {
        controller.enqueue(move(chunk));
    } else {
        await transformer.transform(move(chunk), controller);
    }
}

async function flush(
    handle: owned<NativeTransformStreamDefaultController>,
    callbacks: owned<Rc<TransformStreamTransformer>>,
): Task<void> {
    const transformer: borrow<TransformStreamTransformer> = callbacks.value;
    if (transformer.flush !== null) {
        await transformer.flush(new TransformStreamDefaultController(handle));
    }
    let guard = handle.output.state.value.lock();
    guard.value.close();
}

class Transform implements Sink {
    readonly handle: NativeTransformStreamDefaultController;
    readonly callbacks: Rc<TransformStreamTransformer>;

    constructor(handle: NativeTransformStreamDefaultController, callbacks: owned<TransformStreamTransformer>) {
        this.handle = handle.clone();
        this.callbacks = new Rc<TransformStreamTransformer>(move(callbacks));
    }

    start(): Task<void> {
        const controller = new TransformStreamDefaultController(this.handle);
        const transformer: borrow<TransformStreamTransformer> = this.callbacks.value;
        if (transformer.start !== null) {
            return transformer.start(controller);
        }
        return done();
    }

    write(chunk: owned<uint8[]>, controller: WritableStreamDefaultController): Task<void> {
        return convert(this.handle.clone(), this.callbacks.clone(), move(chunk));
    }

    close(): Task<void> {
        return flush(this.handle.clone(), this.callbacks.clone());
    }

    abort(reason: string): Task<void> {
        this.fail(reason);
        return done();
    }

    fail(reason: string): void {
        new ReadableStreamDefaultController(this.handle.output).error(reason);
    }
}

export class NativeTransformStream implements Clone {
    readonly input: NativeWritableStream;
    readonly output: NativeReadableStream;

    constructor(
        transformer: owned<TransformStreamTransformer>,
        writable: int64,
        reader: NativeReadableStreamDefaultController,
    ) {
        const writer = new NativeWritableStreamDefaultController(writable);
        const controller = new NativeTransformStreamDefaultController(writer, reader);
        this.input = serve(writer, new Transform(controller, move(transformer)), reader);
        this.output = new NativeReadableStream(reader, this.input.driver, writer);
    }
}

export class TransformStream implements Clone {
    private readonly handle: NativeTransformStream;
    constructor() {
        this.handle = new NativeTransformStream(
            new TransformStreamTransformer(),
            1,
            new NativeReadableStreamDefaultController(0),
        );
    }
    constructor(transformer: owned<TransformStreamTransformer>) {
        this.handle = new NativeTransformStream(move(transformer), 1, new NativeReadableStreamDefaultController(0));
    }
    constructor(
        transformer: owned<TransformStreamTransformer>,
        writableStrategy: StreamStrategy,
        readableStrategy: StreamStrategy,
    ) {
        this.handle = new NativeTransformStream(
            move(transformer),
            writableStrategy.highWaterMark,
            new NativeReadableStreamDefaultController(readableStrategy.highWaterMark),
        );
    }
    readable(): ReadableStream {
        return new ReadableStream(this.handle.output);
    }
    writable(): WritableStream {
        return new WritableStream(this.handle.input);
    }

    pipeFrom(source: NativeReadableStream, lease: owned<Rc<StreamLifetime> | null>): ReadableStream {
        const task = pipe(source, this.handle.input, new PipeToOptions());
        const owner = new Piping(retain(move(task), move(lease)));
        return new ReadableStream(this.handle.output, new Rc<StreamLifetime>(move(owner)));
    }
}
