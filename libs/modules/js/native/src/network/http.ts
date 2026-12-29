import { AsyncSequence } from "lang:sequences";
import { configure, NoDelay } from "common:network/socket";
import { Connection } from "common:network/connection";
import { Header, Head } from "common:network/headers";
import { readResponse } from "common:network/client";
import { outgoing, send } from "common:network/write";
import { Progress, Body } from "./body";

export { Header, Head } from "common:network/headers";
export { Body, Upgrade } from "./body";

export class Request {
    readonly method: string;
    readonly target: string;
    readonly headers: Header[];
    readonly body: AsyncSequence<uint8[]> | null;

    constructor(method: string, target: string, headers: owned<Header[]>, body: owned<AsyncSequence<uint8[]> | null>) {
        this.method = method;
        this.target = target;
        this.headers = move(headers);
        this.body = move(body);
    }
}

export class Response {
    readonly status: uint32;
    readonly reason: string;
    readonly headers: Header[];
    readonly body: Body;

    constructor(head: owned<Head>, input: owned<Body>) {
        const { status, reason, headers } = move(head);
        this.status = status;
        this.reason = reason;
        this.headers = move(headers);
        this.body = move(input);
    }
}

async function upload(connection: owned<Connection>, progress: owned<Progress>, work: owned<Task<void>>): Task<void> {
    try {
        await move(work);
        progress.sent();
    } catch (error) {
        if (progress.fail(move(error))) {
            connection.abort();
        } else {
            connection.retire();
        }
    }
}

async function exchange(connection: owned<Connection>, input: owned<Request>): Task<Response> {
    let success = false;
    try {
        const { method, target, headers, body } = move(input);
        const { head, length, chunked, persistent } = outgoing(method, target, move(headers), body !== null);
        configure(connection.socket(), new NoDelay(true));
        await connection.write(move(head));
        const progress = new Progress();
        const sending = send(connection.clone(), move(body), chunked, length);
        const writer = upload(connection.clone(), progress.clone(), move(sending));
        const received = await readResponse(connection.clone(), method, null, progress.clone());
        const { decoder, head: final } = move(received);
        const reader = new Body(connection, move(decoder), move(writer), progress, persistent);
        if (reader.ready()) {
            reader.finish();
        }
        success = true;
        return new Response(move(final), move(reader));
    } finally {
        if (!success) {
            connection.abort();
        }
    }
}

export function request(connection: Connection, input: owned<Request>): Task<Response> {
    return exchange(connection.clone(), move(input));
}
