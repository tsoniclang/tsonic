import { EventSubscription } from "../events";
import type { WritableSink, StreamCompletion } from "../stream/contracts";
import { Headers, snapshotOutgoingHeaders } from "./headers";
import {
    applyHeaderValue,
    applyHeaderValues,
    applyAppendHeader,
    readHeaderFirst,
    readHeaderValues,
    removeHeaderValue,
    applyTrailers,
    checkHeaderWritable
} from "./outgoing";
import {
    ServerResponseHandle,
    readOutgoingFields,
    responseStatusCode,
    setResponseStatusCode,
    guardResponse,
    destroyResponse,
    sendBytes,
    sendText,
    endOutgoing,
    finishedOutgoing,
    writeHead,
    writeEarlyHints,
    onResponseFinish,
    onResponseTimeout,
    onResponseError,
    onResponseClose
} from "./handles";

export class ServerResponse implements WritableSink, StreamCompletion {
    private readonly handle: ServerResponseHandle;

    constructor(handle: owned<ServerResponseHandle>) {
        this.handle = move(handle);
        guardResponse(this.handle.native());
    }

    setStatusCode(code: uint32): void {
        checkHeaderWritable(this.handle.native().asBase());
        setResponseStatusCode(this.handle.native(), code);
    }

    statusCode(): uint32 { return responseStatusCode(this.handle.native()); }
    setHeader(name: string, value: string): void { applyHeaderValue(this.handle.native().asBase(), name, value); }
    setHeaderValues(name: string, values: string[]): void { applyHeaderValues(this.handle.native().asBase(), name, values); }
    appendHeader(name: string, value: string): void { applyAppendHeader(this.handle.native().asBase(), name, value); }
    getHeader(name: string): string | null { return readHeaderFirst(this.handle.native().asBase(), name); }
    getHeaderValues(name: string): string[] { return readHeaderValues(this.handle.native().asBase(), name); }
    removeHeader(name: string): void { removeHeaderValue(this.handle.native().asBase(), name); }
    headersSent(): boolean { return readOutgoingFields(this.handle.native().asBase()).headersSent; }
    writableEnded(): boolean { return readOutgoingFields(this.handle.native().asBase()).writableEnded; }

    writeHead(statusCode: uint32, headers: Headers): void {
        const snapshot = snapshotOutgoingHeaders(headers);
        const native = this.handle.native();
        checkHeaderWritable(native.asBase());
        const { names, values } = move(snapshot);
        writeHead(native, statusCode, names, values);
    }

    writeHead(statusCode: uint32): void {
        const native = this.handle.native();
        checkHeaderWritable(native.asBase());
        let names: string[] = [];
        let values: string[][] = [];
        writeHead(native, statusCode, move(names), move(values));
    }

    writeContinue(): void { this.handle.native().writeContinue(); }

    writeEarlyHints(headers: Headers): void {
        const snapshot = snapshotOutgoingHeaders(headers);
        const { names, values } = move(snapshot);
        writeEarlyHints(this.handle.native(), names, values);
    }

    flushHeaders(): void { this.handle.native().flushHeaders(); }
    addTrailers(headers: Headers): void { applyTrailers(this.handle.native().asBase(), headers); }

    write(data: owned<uint8[]>): Task<void> { return sendBytes(this.handle.native().asBase(), move(data), false); }
    write(data: string): Task<void> { return sendText(this.handle.native().asBase(), data, false); }
    end(): Task<void> { return endOutgoing(this.handle.native().asBase()); }
    end(data: string): Task<void> { return sendText(this.handle.native().asBase(), data, true); }
    end(data: owned<uint8[]>): Task<void> { return sendBytes(this.handle.native().asBase(), move(data), true); }

    close(): void { destroyResponse(this.handle.native()); }
    setTimeout(milliseconds: uint32): void { this.handle.native().setTimeout(float64(milliseconds)); }

    onFinish(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onResponseFinish(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onResponseTimeout(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onResponseError(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onResponseClose(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    finished(): Task<void> { return finishedOutgoing(this.handle.native().asBase()); }
}
