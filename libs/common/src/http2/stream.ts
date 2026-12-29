import { isEmpty } from "../text";
import { Frame, invalid, maximum } from "./frames";
import { Head } from "./fields";

export class Request {
    readonly fields: string[];
    readonly exclusive: boolean;

    constructor(fields: Slice<string>, exclusive: boolean) {
        this.fields = [...fields];
        this.exclusive = exclusive;
    }
}

class Body {
    readonly bytes: uint8[];
    readonly ending: boolean;
    at: uint32;

    constructor(bytes: owned<uint8[]>, ending: boolean) {
        this.bytes = move(bytes);
        this.ending = ending;
        this.at = 0;
    }
}

export class Stream {
    readonly id: uint32;
    request: Request | null;
    method: string;
    send: int64;
    receive: int64;
    unconsumed: uint32;
    sentHead: boolean;
    gotHead: boolean;
    ending: boolean;
    localEnd: boolean;
    remoteEnd: boolean;
    private body: Body | null;
    private expected: uint64 | null;
    private received: uint64;

    constructor(id: uint32, send: uint32, receive: uint32) {
        this.id = id;
        this.request = null;
        this.method = "";
        this.send = int64(send);
        this.receive = int64(receive);
        this.unconsumed = 0;
        this.sentHead = false;
        this.gotHead = false;
        this.ending = false;
        this.localEnd = false;
        this.remoteEnd = false;
        this.body = null;
        this.expected = null;
        this.received = 0;
    }

    got(this: mut<Stream>, head: Head): void {
        if (this.gotHead || head.informational) {
            return;
        }
        this.gotHead = true;
        if (!head.method.isEmpty()) {
            this.method = head.method;
        }
        if (head.status !== 0 && (this.method === "HEAD" || head.status === 304 || head.status === 204)) {
            this.expected = uint64(0);
        } else if (this.method !== "CONNECT" || head.status < 200 || head.status >= 300) {
            this.expected = head.length;
        }
    }

    complete(): boolean {
        const expected = this.expected;
        return expected === null || this.received === expected;
    }

    // Padding consumes window space but never enters the application queue.
    accept(this: mut<Stream>, full: uint32, size: uint32): uint32 {
        if (this.remoteEnd) {
            return 5;
        }
        if (!this.gotHead) {
            return 1;
        }
        if (int64(full) > this.receive && full !== 0) {
            return 3;
        }
        this.receive -= int64(size);
        this.unconsumed += size;
        this.received += uint64(size);
        const expected = this.expected;
        if (expected !== null && this.received > expected) {
            return 1;
        }
        return 0;
    }

    consume(this: mut<Stream>, size: uint32): void {
        if (size > this.unconsumed) {
            invalid("Excess stream credit");
        }
        this.unconsumed -= size;
        this.receive += int64(size);
    }

    increase(this: mut<Stream>, increment: uint32): boolean {
        if (this.send + int64(increment) > int64(maximum)) {
            return false;
        }
        this.send += int64(increment);
        return true;
    }

    writing(): boolean {
        return this.body !== null;
    }

    write(this: mut<Stream>, bytes: owned<uint8[]>, ending: boolean): void {
        if (this.body !== null) {
            throw new Error("ERR_HTTP2_STREAM_ERROR: A write is already pending");
        }
        if (!this.sentHead || this.ending || this.localEnd) {
            invalid("Stream is not writable");
        }
        this.body = new Body(move(bytes), ending);
    }

    pull(this: mut<Stream>, limit: uint32): Frame | null {
        if (this.body === null) {
            return null;
        }
        const remaining = this.body.bytes.len() - this.body.at;
        if (remaining !== 0 && (this.send <= 0 || limit === 0)) {
            return null;
        }
        let n = remaining < limit ? remaining : limit;
        if (n !== 0 && int64(n) > this.send) {
            n = uint32(this.send);
        }
        const first = this.body.at;
        const bytes = [...this.body.bytes.slice(first, first + n)];
        this.body.at += n;
        this.send -= int64(n);
        if (n === remaining) {
            this.localEnd = this.body.ending;
            this.body = null;
        }
        return new Frame(0, this.localEnd ? 1 : 0, this.id, move(bytes));
    }
}
