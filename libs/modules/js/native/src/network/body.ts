import { Mutex } from "common:mutex";
import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";

import type { Upload } from "common:network/client";
import { Connection } from "common:network/connection";
import { Decoder } from "common:network/framing";
import { Header } from "common:network/headers";
import { reportError } from "../subscriptions/report";

class Outcome {
    final: boolean;
    sent: boolean;
    error: Error | null;

    constructor() {
        this.final = false;
        this.sent = false;
        this.error = null;
    }
}

export class Progress implements Clone, Upload {
    private readonly record: Rc<Mutex<Outcome>>;

    constructor() {
        this.record = new Rc<Mutex<Outcome>>(new Mutex<Outcome>(new Outcome()));
    }

    sent(): void {
        let guard = this.record.value.lock();
        guard.value.sent = true;
    }

    fail(error: owned<Error>): boolean {
        let guard = this.record.value.lock();
        if (guard.value.final) {
            return false;
        }
        guard.value.error = move(error);
        return true;
    }

    check(final: boolean): void {
        let guard = this.record.value.lock();
        const error = replace(guard.value.error, null);
        if (error !== null) {
            throw move(error);
        }
        if (final) {
            guard.value.final = true;
        }
    }

    complete(): boolean {
        let guard = this.record.value.lock();
        return guard.value.sent;
    }
}

export class Upgrade {
    readonly connection: Connection;
    readonly bytes: uint8[];

    constructor(connection: Connection, bytes: owned<uint8[]>) {
        this.connection = connection.clone();
        this.bytes = move(bytes);
    }
}

class Reading {
    decoder: Decoder;
    writer: Task<void> | null;
    busy: boolean;
    finished: boolean;
    aborted: boolean;
    reuse: boolean;

    constructor(decoder: owned<Decoder>, writer: owned<Task<void>>, reuse: boolean) {
        this.decoder = move(decoder);
        this.writer = move(writer);
        this.busy = false;
        this.finished = false;
        this.aborted = false;
        this.reuse = reuse;
    }
}

class Exchange implements Clone {
    readonly connection: Connection;
    readonly progress: Progress;
    readonly state: Rc<Mutex<Reading>>;

    constructor(connection: Connection, progress: Progress, input: owned<Reading>) {
        this.connection = connection.clone();
        this.progress = progress.clone();
        this.state = new Rc<Mutex<Reading>>(new Mutex<Reading>(move(input)));
    }

    begin(): void {
        let guard = this.state.value.lock();
        if (guard.value.aborted) {
            throw new Error("ABORT_ERR: Response was aborted");
        }
        if (guard.value.busy) {
            throw new Error("ERR_INVALID_STATE: Concurrent HTTP body read");
        }
        if (guard.value.decoder.upgraded()) {
            throw new Error("ERR_INVALID_STATE: Take the upgraded connection");
        }
        guard.value.busy = true;
    }

    release(): void {
        let guard = this.state.value.lock();
        guard.value.busy = false;
    }

    ready(): boolean {
        let guard = this.state.value.lock();
        return guard.value.decoder.done() && !guard.value.decoder.upgraded();
    }

    pull(): uint8[] | null {
        let guard = this.state.value.lock();
        return guard.value.decoder.read();
    }

    put(bytes: owned<uint8[] | null>): void {
        let guard = this.state.value.lock();
        if (bytes === null) {
            guard.value.decoder.end();
        } else {
            guard.value.decoder.put(move(bytes));
        }
    }

    detach(sent: boolean, aborted: boolean): Task<void> | null {
        let guard = this.state.value.lock();
        if (guard.value.finished) {
            return null;
        }
        guard.value.finished = true;
        guard.value.aborted = aborted;
        const reuse = sent && guard.value.reuse && guard.value.decoder.reusable();
        guard.value.reuse = reuse;
        return replace(guard.value.writer, null);
    }

    reusable(): boolean {
        let guard = this.state.value.lock();
        return guard.value.finished && guard.value.reuse;
    }

    abort(): void {
        const work = this.detach(false, true);
        if (work !== null) {
            this.connection.abort();
        }
    }
}

function stop(exchange: Exchange): boolean {
    const sent = exchange.progress.complete();
    const work = exchange.detach(sent, false);
    if (work === null) {
        return false;
    }
    if (!sent) {
        exchange.connection.retire();
    }
    return !exchange.reusable();
}

function finish(exchange: Exchange): void {
    if (stop(exchange)) {
        exchange.connection.abort();
    }
}

async function read(exchange: owned<Exchange>): Task<uint8[] | null> {
    exchange.begin();
    let success = false;
    try {
        while (true) {
            const bytes = exchange.pull();
            if (exchange.ready()) {
                finish(exchange);
                success = true;
                return move(bytes);
            }
            if (bytes !== null) {
                success = true;
                return move(bytes);
            }
            const part = await exchange.connection.read(16384);
            exchange.put(move(part));
        }
    } finally {
        exchange.release();
        if (!success) {
            exchange.abort();
        }
    }
}

export class Body {
    private readonly exchange: Exchange;

    constructor(
        connection: Connection,
        decoder: owned<Decoder>,
        writer: owned<Task<void>>,
        progress: Progress,
        reuse: boolean,
    ) {
        this.exchange = new Exchange(connection, progress, new Reading(move(decoder), move(writer), reuse));
    }

    ready(): boolean {
        return this.exchange.ready();
    }
    finish(): void {
        finish(this.exchange);
    }
    read(): Task<uint8[] | null> {
        return read(this.exchange.clone());
    }
    reusable(): boolean {
        return this.exchange.reusable();
    }
    abort(): void {
        this.exchange.abort();
    }

    trailers(): Header[] {
        let guard = this.exchange.state.value.lock();
        return guard.value.decoder.trailers();
    }

    upgrade(): Upgrade {
        const sent = this.exchange.progress.complete();
        const work = this.takeWriter(sent);
        let guard = this.exchange.state.value.lock();
        return new Upgrade(this.exchange.connection, guard.value.decoder.rest());
    }

    private takeWriter(sent: boolean): Task<void> | null {
        let guard = this.exchange.state.value.lock();
        if (!sent || !guard.value.decoder.upgraded() || guard.value.finished) {
            throw new Error("ERR_INVALID_STATE: Connection is not available for upgrade");
        }
        guard.value.finished = true;
        guard.value.reuse = false;
        return replace(guard.value.writer, null);
    }

    @drop
    release(this: mut<Body>): void {
        try {
            this.exchange.abort();
        } catch (error) {
            reportError(move(error));
        }
    }
}
