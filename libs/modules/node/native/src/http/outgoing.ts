import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { dispatch } from "../events/transport";
import { Header } from "common:network/headers";
import { setImmediate } from "js:timers";
import { responseDate } from "./clock";
import { Payload, Reply as Defaults, answer, outgoing } from "common:network/write";
import { Turns } from "common:network/turns";
import { acquire, Lease } from "./agent";
import { Exchange, fire, premature } from "./handles";
import { Headers, validateHeaderNameStrict } from "./headers";
import { reason } from "./tables";

function fields(headers: Headers): Header[] {
    let result: Header[] = [];
    for (const name of headers.names()) {
        validateHeaderNameStrict(name);
        for (const item of headers.getValues(name)) {
            result.push(new Header(name, item));
        }
    }
    return move(result);
}

function merge(target: mut<Headers>, updates: Headers): void {
    for (const name of updates.names()) {
        validateHeaderNameStrict(name);
        target.setValues(name, updates.getValues(name));
    }
}

class Packet {
    fields: Headers;
    code: uint32;
    sent: boolean;
    pending: uint8[];
    ended: boolean;
    trailers: Header[];
    payload: Payload;

    constructor(initial: owned<Headers>) {
        this.fields = move(initial);
        this.code = 200;
        this.sent = false;
        this.pending = [];
        this.ended = false;
        this.trailers = [];
        this.payload = new Payload(false, null);
    }

    check(): void {
        if (this.sent) {
            throw new Error("ERR_HTTP_HEADERS_SENT: Headers already sent");
        }
    }

    check(name: string): void {
        this.check();
        validateHeaderNameStrict(name);
    }
}

class Batch {
    head: uint8[];
    body: uint8[];
    tail: uint8[];
    readonly final: boolean;

    constructor(final: boolean) {
        this.head = [];
        this.body = [];
        this.tail = [];
        this.final = final;
    }
}

export class Reply {
    readonly legacy: boolean;
    readonly timeout: uint32;

    constructor(version: string, timeout: uint32) {
        this.legacy = version === "HTTP/1.0";
        this.timeout = timeout;
    }
}

export class Writer {
    readonly exchange: Rc<Exchange>;
    readonly method: string;
    readonly target: string;
    readonly turns: Turns;
    private readonly reply: Reply | null;
    private readonly packet: Mutex<Packet>;

    constructor(
        exchange: owned<Rc<Exchange>>,
        method: string,
        target: string,
        headers: owned<Headers>,
        reply: owned<Reply | null>,
    ) {
        this.exchange = move(exchange);
        this.method = method;
        this.reply = move(reply);
        this.target = target;
        this.turns = new Turns();
        this.packet = new Mutex<Packet>(new Packet(move(headers)));
    }

    set(name: string, value: string): void {
        let guard = this.packet.lock();
        guard.value.check(name);
        guard.value.fields.set(name, value);
    }

    setValues(name: string, values: string[]): void {
        let guard = this.packet.lock();
        guard.value.check(name);
        guard.value.fields.setValues(name, values);
    }

    append(name: string, value: string): void {
        let guard = this.packet.lock();
        guard.value.check(name);
        guard.value.fields.append(name, value);
    }

    first(name: string): string | null {
        const values = this.values(name);
        return values.len() === 0 ? null : values[0];
    }

    values(name: string): string[] {
        let guard = this.packet.lock();
        return guard.value.fields.getValues(name);
    }

    remove(name: string): void {
        let guard = this.packet.lock();
        guard.value.check(name);
        guard.value.fields.remove(name);
    }

    trailers(headers: Headers): void {
        let guard = this.packet.lock();
        guard.value.trailers = fields(headers);
    }

    status(): uint32 {
        let guard = this.packet.lock();
        return guard.value.code;
    }

    status(code: uint32): void {
        let guard = this.packet.lock();
        guard.value.check();
        guard.value.code = code;
    }

    sent(): boolean {
        let guard = this.packet.lock();
        return guard.value.sent;
    }

    pendingHead(): boolean {
        let guard = this.packet.lock();
        return !guard.value.sent || guard.value.pending.len() > 0;
    }

    failed(): void {
        let guard = this.packet.lock();
        guard.value.fields = new Headers();
        guard.value.code = 500;
    }

    ended(): boolean {
        let guard = this.packet.lock();
        return guard.value.ended;
    }

    head(code: uint32, headers: Headers): void {
        let guard = this.packet.lock();
        guard.value.check();
        guard.value.code = code;
        merge(guard.value.fields, headers);
        const head = this.start(guard.value, false, 0, this.omit(code));
        guard.value.pending = move(head);
    }

    private omit(code: uint32): boolean {
        return this.reply !== null && (this.method === "HEAD" || code === 204 || code === 304);
    }

    private response(packet: mut<Packet>, reply: Reply, stream: boolean, length: uint32 | null): Defaults {
        if (reply.legacy) {
            packet.fields.remove("Transfer-Encoding");
            if (stream && length === null && !packet.fields.has("Content-Length")) {
                this.exchange.value.persistent.store(false);
            }
        }
        return new Defaults(reply.legacy, responseDate(), this.exchange.value.persistent.load(), reply.timeout, length);
    }

    private start(packet: mut<Packet>, final: boolean, count: uint32, omit: boolean): uint8[] {
        const client = this.exchange.value.lease !== null;
        if (!client && (packet.code < 100 || packet.code > 999)) {
            throw new Error("ERR_HTTP_INVALID_STATUS_CODE: Invalid status code");
        }
        const stream =
            !omit &&
            (!client ||
                !final ||
                count > 0 ||
                this.method === "POST" ||
                this.method === "PUT" ||
                this.method === "PATCH");
        let defaults: Defaults | null = null;
        if (this.reply !== null) {
            defaults = this.response(packet, this.reply, stream, stream && final ? count : null);
        } else {
            if (stream && final && !packet.fields.has("Content-Length") && !packet.fields.has("Transfer-Encoding")) {
                packet.fields.set("Content-Length", `${count}`);
            }
            if (!this.exchange.value.persistent.load()) {
                packet.fields.set("Connection", "close");
            }
        }
        const headers = fields(packet.fields);
        const output =
            defaults === null
                ? outgoing(this.method, this.target, move(headers), stream)
                : answer(packet.code, reason(packet.code) ?? "unknown", move(headers), stream, defaults);
        if (!output.persistent) {
            this.exchange.value.persistent.store(false);
        }
        packet.payload = new Payload(output.chunked, output.length);
        packet.sent = true;
        this.exchange.value.committed.store(true);
        const { head } = move(output);
        return move(head);
    }

    prepare(data: owned<uint8[]>, final: boolean): Batch {
        if (this.exchange.value.closed.load() && !this.exchange.value.ended.load()) {
            if (this.exchange.value.lease !== null) {
                throw new Error("ECONNRESET: Request closed");
            }
            throw premature();
        }
        let guard = this.packet.lock();
        let packet: mut<Packet> = guard.value;
        if (packet.ended) {
            if (final) {
                throw new Error("ERR_STREAM_ALREADY_FINISHED: HTTP message ended");
            }
            throw new Error("ERR_STREAM_WRITE_AFTER_END: HTTP message ended");
        }
        let result = new Batch(final);
        const code = packet.code;
        const omit = this.omit(code);
        if (!packet.sent) {
            result.head = this.start(packet, final, data.len(), omit);
        } else {
            result.head = replace(packet.pending, []);
        }
        if (!omit && data.len() > 0) {
            result.body = packet.payload.piece(move(data));
        }
        if (final) {
            packet.ended = true;
            if (!omit) {
                const trailers = replace(packet.trailers, []);
                result.tail = packet.payload.end(trailers);
            }
        }
        return move(result);
    }
}

async function send(
    writer: owned<Rc<Writer>>,
    data: owned<uint8[]>,
    end: boolean,
    prepared: owned<Batch | null>,
): Task<void> {
    const pending = prepared === null ? writer.value.prepare(move(data), end) : move(prepared);
    const id = writer.value.turns.join();
    const exchange = writer.value.exchange.clone();
    try {
        const wait = writer.value.turns.wait(id);
        if (wait !== null) {
            await move(wait);
        }
        if (exchange.value.closed.load()) {
            throw exchange.value.failureOrClosed();
        }
        let wire = exchange.value.wire();
        if (wire === null) {
            const lease: borrow<Rc<Lease> | null> = exchange.value.lease;
            if (lease === null) {
                throw premature();
            }
            const connection = await acquire(lease.clone());
            exchange.value.attach(connection);
            wire = move(connection);
        }
        if (wire === null) {
            throw premature();
        }
        const { head, body, tail, final } = move(pending);
        const parts = (head.len() > 0 && (body.len() > 0 || tail.len() > 0)) || (body.len() > 0 && tail.len() > 0);
        if (parts && body.len() <= 16384 && head.len() + body.len() + tail.len() <= 16384) {
            await wire.write([...head, ...body, ...tail]);
        } else {
            if (head.len() > 0) {
                await wire.write(move(head));
            }
            if (body.len() > 0) {
                await wire.write(move(body));
            }
            if (tail.len() > 0) {
                await wire.write(move(tail));
            }
        }
        exchange.value.idle.touch();
        if (final) {
            exchange.value.ended.store(true);
            exchange.value.changed.wake();
            fire(exchange.value.finish);
            exchange.value.complete();
        }
    } catch (error) {
        exchange.value.fail(error);
        throw move(error);
    } finally {
        writer.value.turns.leave(id);
    }
}

export function write(writer: owned<Rc<Writer>>, data: owned<uint8[]>, final: boolean): Task<void> {
    return send(move(writer), move(data), final, null);
}

function enqueue(writer: Rc<Writer>, batch: owned<Batch>): void {
    const pending = send(writer.clone(), [], false, move(batch));
    dispatch(
        move(pending),
        move((error: Error): void => {}),
    );
}

export function flush(writer: Rc<Writer>): void {
    if (writer.value.pendingHead()) {
        enqueue(writer, writer.value.prepare([], false));
    }
}

export function deferHead(writer: Rc<Writer>): void {
    const active = writer.clone();
    setImmediate(
        move((): void => {
            if (!active.value.exchange.value.closed.load()) {
                flush(active);
            }
        }),
    );
}

export function inform(writer: Rc<Writer>, code: uint32, headers: Headers): void {
    const { head } = answer(
        code,
        reason(code) ?? "unknown",
        fields(headers),
        false,
        new Defaults(false, null, true, 0, null),
    );
    let batch = new Batch(false);
    batch.head = move(head);
    enqueue(writer, move(batch));
}
