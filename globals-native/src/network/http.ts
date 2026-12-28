import { socketNoDelay } from "common:network/socket";
import { Connection } from "common:network/connection";
import { Header, Head } from "common:network/headers";
import { Decoder, fieldLimit } from "common:network/framing";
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

export interface Information {
    deliver(head: owned<Head>): void;
}

async function upload(
    connection: owned<Connection>, progress: owned<Progress>, work: owned<Task<void>>
): Task<void> {
    try {
        await move(work);
        progress.sent();
    } catch (error) {
        if (progress.fail(move(error))) connection.abort();
        else connection.retire();
    }
}

class Received {
    readonly head: Head;
    readonly decoder: Decoder;

    constructor(head: owned<Head>, decoder: owned<Decoder>) {
        this.head = move(head);
        this.decoder = move(decoder);
    }
}

async function receive(
    connection: owned<Connection>, method: string, progress: owned<Progress>, information: owned<Information | null>
): Task<Received> {
    let decoder = new Decoder(true, method, fieldLimit);
    try {
        while (true) {
            const head = decoder.head();
            if (head !== null) {
                if (head.status === 101 || head.status >= 200) {
                    progress.check(true);
                    return new Received(move(head), move(decoder));
                }
                if (information !== null) information.deliver(move(head));
                continue;
            }
            const bytes = await connection.read(16384);
            if (bytes === null) decoder.end();
            else decoder.put(move(bytes));
        }
    } catch (error) {
        progress.check(false);
        throw move(error);
    }
}

async function exchange(
    connection: owned<Connection>, input: owned<Request>, information: owned<Information | null>
): Task<Response> {
    let success = false;
    try {
        const { method, target, headers, body } = move(input);
        const { head, length, chunked, persistent } = outgoing(method, target, move(headers), body !== null);
        socketNoDelay(connection.socket(), true);
        await connection.write(move(head));
        const progress = new Progress();
        const sending = send(copy(connection), move(body), chunked, length);
        const writer = upload(copy(connection), copy(progress), move(sending));
        const received = await receive(copy(connection), method, copy(progress), move(information));
        const { decoder, head: final } = move(received);
        const reader = new Body(connection, move(decoder), move(writer), progress, persistent);
        if (reader.ready()) reader.finish();
        success = true;
        return new Response(move(final), move(reader));
    } finally {
        if (!success) connection.abort();
    }
}

export function request(connection: Connection, input: owned<Request>): Task<Response> {
    return exchange(copy(connection), move(input), null);
}
