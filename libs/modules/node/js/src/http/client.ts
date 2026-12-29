import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { observeTask } from "../events/transport";
import type { ClientRequest as NodeClientRequest, IncomingMessage as NodeIncomingMessage } from "http";
import type { Duplex as NodeDuplex } from "stream";
import { EventSubscription } from "../events";
import type { WritableSink, StreamCompletion } from "../stream/contracts";
import type { Duplex } from "../stream";
import { Headers } from "./headers";
import type { RequestOptions } from "./options";
import { RequestState, ResponseWait, cancelResponseWait, ResponseHandlerEntry, removeResponseHandler } from "./state";
import { IncomingMessage } from "./incoming";
import { duplexFromNative } from "./upgrade";
import { Wake } from "common:tasks/completion";
import {
    applyHeaderValue,
    applyHeaderValues,
    applyAppendHeader,
    readHeaderFirst,
    readHeaderValues,
    removeHeaderValue,
    applyTrailers,
} from "./outgoing";
import {
    AgentSlot,
    globalAgentInstance,
    ClientRequestHandle,
    observeRequest,
    IncomingMessageHandle,
    destroyIncoming,
    destroyRequest,
    destroyDuplex,
    abortRequest,
    emitRequestError,
    createRequestNative,
    requestUrlNative,
    outgoingRequest as outgoing,
    sendBytes,
    sendText,
    endOutgoing,
    finishedOutgoing,
    onRequestResponse,
    onRequestInformation,
    onRequestUpgrade,
    onRequestTimeout,
    onRequestAbort,
    onRequestError,
    onRequestClose,
} from "./handles";

export class ClientRequest implements WritableSink, StreamCompletion {
    private readonly handle: ClientRequestHandle;
    private readonly state: Rc<Mutex<RequestState>>;

    constructor(handle: owned<ClientRequestHandle>) {
        this.handle = move(handle);
        this.state = new Rc<Mutex<RequestState>>(new Mutex<RequestState>(new RequestState()));
        const native = this.handle.native();
        const arrived = this.state.clone();
        onRequestResponse(
            native,
            move((response: NodeIncomingMessage): void => {
                deliverResponse(native, arrived.clone(), response);
            }),
        );
        const failed = this.state.clone();
        onRequestError(
            native,
            move((error: Error): void => {
                markRequestFailure(failed.clone(), error.message.clone(), false);
            }),
        );
        const ended = this.state.clone();
        onRequestClose(
            native,
            move((): void => {
                markRequestFailure(
                    ended.clone(),
                    "ERR_STREAM_PREMATURE_CLOSE: Request closed before a response arrived",
                    false,
                );
            }),
        );
    }

    setHeader(name: string, value: string): void {
        applyHeaderValue(outgoing(this.handle.native()), name, value);
    }
    setHeaderValues(name: string, values: string[]): void {
        applyHeaderValues(outgoing(this.handle.native()), name, values);
    }
    appendHeader(name: string, value: string): void {
        applyAppendHeader(outgoing(this.handle.native()), name, value);
    }
    getHeader(name: string): string | null {
        return readHeaderFirst(outgoing(this.handle.native()), name);
    }
    getHeaderValues(name: string): string[] {
        return readHeaderValues(outgoing(this.handle.native()), name);
    }
    removeHeader(name: string): void {
        removeHeaderValue(outgoing(this.handle.native()), name);
    }
    flushHeaders(): void {
        this.handle.native().flushHeaders();
    }
    addTrailers(headers: Headers): void {
        applyTrailers(outgoing(this.handle.native()), headers);
    }

    setNoDelay(noDelay: boolean): void {
        this.handle.native().setNoDelay(noDelay);
    }

    setSocketKeepAlive(enable: boolean, initialDelay: uint32): void {
        this.handle.native().setSocketKeepAlive(enable, float64(initialDelay));
    }

    write(data: owned<uint8[]>): Task<void> {
        return sendBytes(outgoing(this.handle.native()), move(data), false);
    }
    write(data: string): Task<void> {
        return sendText(outgoing(this.handle.native()), data, false);
    }
    end(): Task<void> {
        return endOutgoing(outgoing(this.handle.native()));
    }
    end(data: string): Task<void> {
        return sendText(outgoing(this.handle.native()), data, true);
    }
    end(data: owned<uint8[]>): Task<void> {
        return sendBytes(outgoing(this.handle.native()), move(data), true);
    }
    abort(): void {
        const aborted = abortRequest(this.handle.native());
        const message = aborted ? "ECONNRESET: The request was aborted" : "ERR_STREAM_PREMATURE_CLOSE: Premature close";
        markRequestFailure(this.state.clone(), message, true);
    }
    close(): void {
        markRequestFailure(this.state.clone(), "ERR_STREAM_PREMATURE_CLOSE: Premature close", true);
        destroyRequest(this.handle.native());
    }
    setTimeout(milliseconds: uint32): void {
        this.handle.native().setTimeout(float64(milliseconds));
    }

    async response(): Task<IncomingMessage> {
        const state = this.state.clone();
        let waiting = false;
        while (true) {
            const wake = new Wake();
            let id: uint64 = 0;
            let found: IncomingMessageHandle | null = null;
            let failure: string | null = null;
            {
                let guard = state.value.lock();
                const storedFailure = guard.value.failure;
                if (guard.value.response !== null && (waiting || storedFailure === null)) {
                    found = guard.value.response.clone();
                    if (waiting) {
                        guard.value.delivered -= 1;
                        if (guard.value.delivered === 0 && storedFailure !== null) {
                            guard.value.response = null;
                        }
                    }
                } else if (storedFailure !== null) {
                    failure = storedFailure.clone();
                } else {
                    guard.value.nextId += 1;
                    id = guard.value.nextId;
                    guard.value.waiters.push(new ResponseWait(id, wake));
                }
            }
            if (found !== null) {
                return new IncomingMessage(move(found));
            }
            if (failure !== null) {
                throw new Error(failure);
            }
            try {
                await wake.wait();
                waiting = true;
            } finally {
                cancelResponseWait(state, id);
            }
        }
    }

    onResponse(handler: owned<(response: owned<IncomingMessage>) => Task<void>>): origins<EventSubscription, handler> {
        const state = this.state.clone();
        const callback = move(handler);
        let responseHandle: IncomingMessageHandle | null = null;
        {
            let guard = state.value.lock();
            if (guard.value.response !== null && guard.value.failure === null) {
                responseHandle = guard.value.response.clone();
            } else if (guard.value.failure === null) {
                const id = guard.value.nextId + 1;
                guard.value.nextId = id;
                const entry = new Rc<ResponseHandlerEntry>(new ResponseHandlerEntry(id, move(callback)));
                const target = entry.downgrade();
                guard.value.handlers.push(move(entry));
                const live = state.downgrade();
                return new EventSubscription(
                    move((): void => {
                        removeResponseHandler(live, target);
                    }),
                );
            }
        }
        if (responseHandle !== null) {
            startResponseHandler(this.handle.native(), move(responseHandle), callback);
        }
        return new EventSubscription(move((): void => {}));
    }

    onInformation(
        handler: owned<(statusCode: uint32, headers: owned<Headers>) => void>,
    ): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = informationSink(move(handler));
        const remove = onRequestInformation(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onUpgrade(
        handler: owned<(response: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = requestUpgradeSink(native, move(handler));
        const remove = onRequestUpgrade(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onTimeout(handler: owned<() => Task<void>>): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = requestTimeoutSink(native, move(handler));
        const remove = onRequestTimeout(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onAbort(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onRequestAbort(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onRequestError(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onRequestClose(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    finished(): Task<void> {
        return finishedOutgoing(outgoing(this.handle.native()));
    }
}

function markRequestFailure(state: Rc<Mutex<RequestState>>, message: string, release: boolean): void {
    let waiters: ResponseWait[] = [];
    let cleared: Rc<ResponseHandlerEntry>[] = [];
    {
        let guard = state.value.lock();
        if ((release || guard.value.response === null) && guard.value.failure === null) {
            guard.value.failure = message.clone();
            if (guard.value.delivered === 0) {
                guard.value.response = null;
            }
            let emptyWaiters: ResponseWait[] = [];
            waiters = replace(guard.value.waiters, move(emptyWaiters));
            let emptyHandlers: Rc<ResponseHandlerEntry>[] = [];
            cleared = replace(guard.value.handlers, move(emptyHandlers));
        }
    }
    for (const waiter of waiters) {
        waiter.wake.wake();
    }
}

function deliverResponse(
    nativeRequest: NodeClientRequest,
    state: Rc<Mutex<RequestState>>,
    nativeResponse: NodeIncomingMessage,
): void {
    const shared = state.clone();
    const messageHandle = new IncomingMessageHandle(nativeResponse);
    let handlers: Rc<ResponseHandlerEntry>[] = [];
    let waiters: ResponseWait[] = [];
    {
        let guard = shared.value.lock();
        if (guard.value.failure !== null) {
            return;
        }
        guard.value.response = messageHandle.clone();
        const delivered = guard.value.waiters.len();
        guard.value.delivered = delivered;
        let emptyHandlers: Rc<ResponseHandlerEntry>[] = [];
        handlers = replace(guard.value.handlers, move(emptyHandlers));
        let emptyWaiters: ResponseWait[] = [];
        waiters = replace(guard.value.waiters, move(emptyWaiters));
    }
    for (const waiter of waiters) {
        waiter.wake.wake();
    }
    for (const entry of handlers) {
        if (entry.value.closed.load()) {
            continue;
        }
        startResponseHandler(nativeRequest, messageHandle.clone(), entry.value.handler);
    }
}

function startResponseHandler(
    nativeRequest: NodeClientRequest,
    messageHandle: owned<IncomingMessageHandle>,
    handler: (response: owned<IncomingMessage>) => Task<void>,
): void {
    const rawResponse = messageHandle.native();
    const response = new IncomingMessage(move(messageHandle));
    try {
        const task = handler(move(response));
        observeRequest(
            nativeRequest,
            move(task),
            move((error: Error) => reportResponseHandlerFailure(nativeRequest, rawResponse, error)),
        );
    } catch (error) {
        reportResponseHandlerFailure(nativeRequest, rawResponse, error);
    }
}

function reportResponseHandlerFailure(request: NodeClientRequest, response: NodeIncomingMessage, error: Error): void {
    try {
        emitRequestError(request, error);
    } finally {
        destroyIncoming(response);
        destroyRequest(request);
    }
}

function reportRequestTaskFailure(request: NodeClientRequest, error: Error): void {
    try {
        emitRequestError(request, error);
    } finally {
        destroyRequest(request);
    }
}

function informationSink(
    handler: owned<(statusCode: uint32, headers: owned<Headers>) => void>,
): origins<(statusCode: uint32, names: string[], values: string[][]) => void, handler> {
    const callback = move(handler);
    return move((statusCode: uint32, names: string[], values: string[][]) => {
        let headers = new Headers();
        for (let i: uint32 = 0; i < names.len(); i += 1) {
            headers.setValues(names[i], values[i]);
        }
        callback(statusCode, move(headers));
    });
}

function requestUpgradeSink(
    request: NodeClientRequest,
    handler: owned<(response: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
): origins<(response: NodeIncomingMessage, socket: NodeDuplex, head: uint8[]) => void, handler> {
    const callback = move(handler);
    return move((rawResponse: NodeIncomingMessage, rawSocket: NodeDuplex, head: uint8[]) => {
        const response = new IncomingMessage(new IncomingMessageHandle(rawResponse));
        const socket = duplexFromNative(rawSocket);
        const failureResponse = rawResponse;
        const failureSocket = rawSocket;
        try {
            const task = callback(move(response), move(socket), [...head]);
            observeRequest(
                request,
                move(task),
                move((error: Error) => {
                    try {
                        emitRequestError(request, error);
                    } finally {
                        destroyIncoming(failureResponse);
                        destroyRequest(request);
                        destroyDuplex(failureSocket);
                    }
                }),
            );
        } catch (error) {
            try {
                emitRequestError(request, error);
            } finally {
                destroyIncoming(rawResponse);
                destroyRequest(request);
                destroyDuplex(rawSocket);
            }
        }
    });
}

function requestTimeoutSink(
    request: NodeClientRequest,
    handler: owned<() => Task<void>>,
): origins<() => void, handler> {
    const callback = move(handler);
    return move(() => {
        try {
            const task = callback();
            observeRequest(
                request,
                move(task),
                move((error: Error) => reportRequestTaskFailure(request, error)),
            );
        } catch (error) {
            reportRequestTaskFailure(request, error);
        }
    });
}

function buildRequest(options: RequestOptions, forceGet: boolean): ClientRequest {
    let names: string[] = [];
    let values: string[][] = [];
    if (options.headers !== null) {
        names = options.headers.names();
        for (const name of names) {
            const list = options.headers.getValues(name);
            values.push(move(list));
        }
    }
    let method = options.method;
    if (forceGet) {
        method = "GET";
    }
    let slot = new AgentSlot(globalAgentInstance());
    if (options.agent !== null) {
        options.agent.select(slot);
    }
    const native = createRequestNative(
        {
            hostname: options.hostname,
            port: options.port,
            protocol: options.protocol,
            path: options.path,
            method: method,
            timeout: options.timeout,
            setHost: options.setHost,
        },
        move(names),
        move(values),
        slot.value,
    );
    return new ClientRequest(new ClientRequestHandle(native));
}

function buildUrlRequest(url: string, method: string | null): ClientRequest {
    const native = requestUrlNative(url, method);
    return new ClientRequest(new ClientRequestHandle(native));
}

function startGetEnd(client: ClientRequest): void {
    const task = client.end();
    observeTask(
        move(task),
        move((error: Error) => {}),
    );
}

export function request(
    options: RequestOptions,
    callback: owned<(response: owned<IncomingMessage>) => Task<void>>,
): ClientRequest {
    const client = buildRequest(options, false);
    client.onResponse(move(callback));
    return move(client);
}
export function request(options: RequestOptions): ClientRequest {
    return buildRequest(options, false);
}
export function request(url: string, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest {
    const client = buildUrlRequest(url, null);
    client.onResponse(move(callback));
    return move(client);
}
export function request(url: string): ClientRequest {
    return buildUrlRequest(url, null);
}

export function get(
    options: RequestOptions,
    callback: owned<(response: owned<IncomingMessage>) => Task<void>>,
): ClientRequest {
    const client = buildRequest(options, true);
    client.onResponse(move(callback));
    startGetEnd(client);
    return move(client);
}
export function get(options: RequestOptions): ClientRequest {
    const client = buildRequest(options, true);
    startGetEnd(client);
    return move(client);
}
export function get(url: string, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest {
    const client = buildUrlRequest(url, "GET");
    client.onResponse(move(callback));
    startGetEnd(client);
    return move(client);
}
export function get(url: string): ClientRequest {
    const client = buildUrlRequest(url, "GET");
    startGetEnd(client);
    return move(client);
}
