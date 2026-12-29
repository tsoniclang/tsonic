import { toBytes } from "common:text";
import { Rc } from "common:rc";
import { EventSubscription } from "../events";
import type { WritableSink, StreamCompletion } from "../stream/contracts";
import { Headers } from "./headers";
import { finished, setIdle } from "./handles";
import { Writer, write, flush, inform, deferHead } from "./outgoing";

export class ServerResponseHandle {
    readonly writer: Rc<Writer>;
    constructor(writer: owned<Rc<Writer>>) {
        this.writer = move(writer);
    }
}

export class ServerResponse implements WritableSink, StreamCompletion {
    private readonly handle: ServerResponseHandle;

    constructor(handle: owned<ServerResponseHandle>) {
        this.handle = move(handle);
    }

    setStatusCode(code: uint32): void {
        this.handle.writer.value.status(code);
    }
    statusCode(): uint32 {
        return this.handle.writer.value.status();
    }
    headersSent(): boolean {
        return this.handle.writer.value.sent();
    }
    writableEnded(): boolean {
        return this.handle.writer.value.ended();
    }

    writeHead(statusCode: uint32, headers: Headers): void {
        this.handle.writer.value.head(statusCode, headers);
        deferHead(this.handle.writer);
    }

    writeHead(statusCode: uint32): void {
        this.writeHead(statusCode, new Headers());
    }
    writeContinue(): void {
        inform(this.handle.writer, 100, new Headers());
    }
    writeEarlyHints(headers: Headers): void {
        inform(this.handle.writer, 103, headers);
    }
    close(): void {
        this.handle.writer.value.exchange.value.end(false, false);
    }

    onFinish(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.writer.value.exchange.value.finish.active().add(move(handler));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.writer.value.exchange.value.timeout.active().add(move(handler));
    }

    setHeader(name: string, value: string): void {
        this.handle.writer.value.set(name, value);
    }
    setHeaderValues(name: string, values: string[]): void {
        this.handle.writer.value.setValues(name, values);
    }
    appendHeader(name: string, value: string): void {
        this.handle.writer.value.append(name, value);
    }
    getHeader(name: string): string | null {
        return this.handle.writer.value.first(name);
    }
    getHeaderValues(name: string): string[] {
        return this.handle.writer.value.values(name);
    }
    removeHeader(name: string): void {
        this.handle.writer.value.remove(name);
    }
    flushHeaders(): void {
        flush(this.handle.writer);
    }
    addTrailers(headers: Headers): void {
        this.handle.writer.value.trailers(headers);
    }

    write(data: owned<uint8[]>): Task<void> {
        return write(this.handle.writer.clone(), move(data), false);
    }
    write(data: string): Task<void> {
        return write(this.handle.writer.clone(), data.toBytes(), false);
    }
    end(): Task<void> {
        return write(this.handle.writer.clone(), [], true);
    }
    end(data: string): Task<void> {
        return write(this.handle.writer.clone(), data.toBytes(), true);
    }
    end(data: owned<uint8[]>): Task<void> {
        return write(this.handle.writer.clone(), move(data), true);
    }

    setTimeout(milliseconds: uint32): void {
        setIdle(this.handle.writer.value.exchange, milliseconds);
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.handle.writer.value.exchange.value.errors.active().add(move(handler));
    }
    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.writer.value.exchange.value.close.active().add(move(handler));
    }

    finished(): Task<void> {
        return finished(this.handle.writer.value.exchange.clone());
    }
}
