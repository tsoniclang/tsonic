import { Map, Set } from "../../collections";
import { replace } from "../../ownership";
import { isEmpty, toLowercase } from "../../text";
import { Reader, malformed } from "./reader";
import { Question } from "./question";
import { IPv6Address, formatIPv6 } from "../ip";
import {
    AnyARecord,
    AnyAaaaRecord,
    AnyCaaRecord,
    AnyCnameRecord,
    AnyMxRecord,
    AnyNaptrRecord,
    AnyNsRecord,
    AnyPtrRecord,
    AnySoaRecord,
    AnySrvRecord,
    AnyTlsaRecord,
    AnyTxtRecord,
    type AnyRecord,
} from "./records";

function resource(input: mut<Reader>, kind: uint32, ttl: uint32): AnyRecord | null {
    if (kind === 1) {
        const a = input.number();
        return new AnyARecord(`${a >> 24}.${(a >> 16) & 255}.${(a >> 8) & 255}.${a & 255}`, ttl);
    }
    if (kind === 28) {
        const address = new IPv6Address(input.number(), input.number(), input.number(), input.number());
        return new AnyAaaaRecord(formatIPv6(address), ttl);
    }
    if (kind === 2) {
        return new AnyNsRecord(input.name());
    }
    if (kind === 5) {
        return new AnyCnameRecord(input.name());
    }
    if (kind === 12) {
        return new AnyPtrRecord(input.name());
    }
    if (kind === 15) {
        const priority = int32(input.word());
        return new AnyMxRecord(input.name(), priority);
    }
    if (kind === 16) {
        if (input.remaining() === 0) {
            throw malformed();
        }
        let entries: string[] = [];
        while (input.remaining() > 0) {
            entries.push(input.chunk());
        }
        return new AnyTxtRecord(entries);
    }
    if (kind === 6) {
        return new AnySoaRecord(
            input.name(),
            input.name(),
            input.number(),
            input.number(),
            input.number(),
            input.number(),
            input.number(),
        );
    }
    if (kind === 33) {
        const priority = int32(input.word());
        const weight = int32(input.word());
        const port = input.word();
        return new AnySrvRecord(input.name(), port, priority, weight);
    }
    if (kind === 35) {
        const order = input.word();
        const preference = input.word();
        return new AnyNaptrRecord(input.chunk(), input.chunk(), input.chunk(), input.name(), order, preference);
    }
    if (kind === 52) {
        return new AnyTlsaRecord(input.byte(), input.byte(), input.byte(), input.rest());
    }
    if (kind === 257) {
        const flags = input.byte();
        const tag = input.chunk();
        if (tag.isEmpty()) {
            throw malformed();
        }
        const count = input.remaining();
        return new AnyCaaRecord(flags, tag, input.text(count));
    }
    const rest = input.remaining();
    input.skip(rest);
    return null;
}

class Row {
    readonly owner: string;
    readonly kind: uint32;
    value: AnyRecord | null;
    constructor(owner: string, kind: uint32, value: owned<AnyRecord>) {
        this.owner = owner;
        this.kind = kind;
        this.value = move(value);
    }
}

function answer(input: mut<Reader>): Row | null {
    const owner = input.name().toLowercase();
    const kind = input.word();
    const family = input.word();
    const ttl = input.number();
    const length = input.word();
    if (family !== 1) {
        input.skip(length);
        return null;
    }
    input.bound(length);
    const data = resource(input, kind, ttl);
    input.finish();
    if (data === null) {
        return null;
    }
    return new Row(owner, kind, move(data));
}

function aliases(rows: Row[], name: string): Set<string> {
    let links = new Map<string, string>();
    for (const row of rows) {
        if (is<AnyCnameRecord>(row.value)) {
            const target = row.value.value.toLowercase();
            if (links.containsKey(row.owner) && links[row.owner] !== target) {
                throw malformed();
            }
            links.set(row.owner, target);
        }
    }
    let allowed = new Set<string>();
    let current = name.toLowercase();
    while (true) {
        if (allowed.contains(current)) {
            throw malformed();
        }
        allowed.insert(current);
        if (!links.containsKey(current)) {
            break;
        }
        current = links[current];
    }
    return move(allowed);
}

function select(rows: owned<Row[]>, question: Question): AnyRecord[] {
    const allowed = aliases(rows, question.name);
    let answers: AnyRecord[] = [];
    for (let i: uint32 = 0; i < rows.len(); i += 1) {
        if (!allowed.contains(rows[i].owner)) {
            continue;
        }
        if (question.kind !== 255 && rows[i].kind !== question.kind) {
            continue;
        }
        const value = replace(rows[i].value, null);
        if (value !== null) {
            answers.push(move(value));
        }
    }
    return move(answers);
}

export class Response {
    readonly truncated: boolean;
    readonly status: uint32;
    answers: AnyRecord[];

    constructor(truncated: boolean, status: uint32, answers: owned<AnyRecord[]>) {
        this.truncated = truncated;
        this.status = status;
        this.answers = move(answers);
    }

    take(this: mut<Response>): AnyRecord[] {
        if (this.status === 1) {
            throw new Error("EFORMERR: DNS format error");
        }
        if (this.status === 2) {
            throw new Error("ESERVFAIL: DNS server failure");
        }
        if (this.status === 3) {
            throw new Error("ENOTFOUND: Name not found");
        }
        if (this.status === 4) {
            throw new Error("ENOTIMP: DNS operation unsupported");
        }
        if (this.status === 5) {
            throw new Error("EREFUSED: DNS query refused");
        }
        if (this.status !== 0 || this.truncated) {
            throw malformed();
        }
        if (this.answers.len() === 0) {
            throw new Error("ENODATA: No records in DNS answer");
        }
        return replace(this.answers, []);
    }
}

export function decode(bytes: Slice<uint8>, question: Question): Response | null {
    if (bytes.len() < 12) {
        return null;
    }
    let input = new Reader(bytes);
    if (input.word() !== question.id) {
        return null;
    }
    const flags = input.word();
    if ((flags & 0xf800) !== 0x8000 || input.word() !== 1) {
        return null;
    }
    const count = input.word();
    const other = input.word() + input.word();
    if (input.name().toLowercase() !== question.name.toLowercase()) {
        return null;
    }
    if (input.word() !== question.kind || input.word() !== 1) {
        return null;
    }
    if ((flags & 0x0200) !== 0) {
        return new Response(true, 0, []);
    }
    let rows: Row[] = [];
    for (let i: uint32 = 0; i < count; i += 1) {
        const row = answer(input);
        if (row !== null) {
            rows.push(move(row));
        }
    }
    for (let i: uint32 = 0; i < other; i += 1) {
        input.name();
        input.skip(8);
        const length = input.word();
        input.skip(length);
    }
    input.finish();
    return new Response(false, flags & 15, select(move(rows), question));
}
