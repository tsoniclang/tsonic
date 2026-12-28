import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { HeaderEntry, HeaderPair } from "./model";
import { token, trimOWS } from "common:network/headers";

export function validateToken(value: string): void {
    if (value === "") throw new Error("ERR_INVALID_ARG_VALUE: Empty HTTP token");
    for (const code of value) {
        if (!token(code.code)) throw new Error("ERR_INVALID_ARG_VALUE: Invalid HTTP token");
    }
}

function fieldName(name: string): string {
    validateToken(name);
    return name.lower();
}

export function validateLine(value: string): void {
    for (const code of value) {
        if (code.code === 0 || code.code === 10 || code.code === 13) throw new Error("ERR_INVALID_ARG_VALUE: Invalid HTTP field value");
    }
}

function fieldValue(value: string): string {
    validateLine(value);
    return trimOWS(value);
}

class Fields {
    entries: HeaderEntry[];
    constructor(entries: owned<HeaderEntry[]>) { this.entries = move(entries); }

    find(key: string): uint32 {
        let i: uint32 = 0;
        while (i < this.entries.count && this.entries[i].name.compare(key) < 0) i += 1;
        return i;
    }

    delete(this: mut<Fields>, key: string): void {
        const i = this.find(key);
        while (i < this.entries.count && this.entries[i].name === key) this.entries.remove(i);
    }

    add(this: mut<Fields>, key: string, text: string): void {
        let i = this.find(key);
        if (key === "set-cookie") {
            while (i < this.entries.count && this.entries[i].name === key) i += 1;
        } else if (i < this.entries.count && this.entries[i].name === key) {
            const previous = this.entries[i].value;
            this.entries[i] = new HeaderEntry(key, previous + (key === "cookie" ? "; " : ", ") + text);
            return;
        }
        this.entries.insert(i, new HeaderEntry(key, text));
    }
}

export class Headers implements Copyable {
    private readonly fields: Shared<Mutex<Fields>>;

    constructor() { this.fields = new Shared<Mutex<Fields>>(new Mutex<Fields>(new Fields([]))); }

    constructor(pairs: Slice<HeaderPair>) {
        let fields = new Fields([]);
        for (const pair of pairs) fields.add(fieldName(pair.name), fieldValue(pair.value));
        this.fields = new Shared<Mutex<Fields>>(new Mutex<Fields>(move(fields)));
    }

    constructor(init: Headers) { this.fields = new Shared<Mutex<Fields>>(new Mutex<Fields>(new Fields(init.entries()))); }

    append(this: mut<Headers>, name: string, value: string): void {
        const key = fieldName(name);
        const text = fieldValue(value);
        using guard = this.fields.value.lock();
        guard.value.add(key, text);
    }

    set(this: mut<Headers>, name: string, value: string): void {
        const key = fieldName(name);
        const text = fieldValue(value);
        using guard = this.fields.value.lock();
        guard.value.delete(key);
        guard.value.add(key, text);
    }

    get(name: string): string | null {
        const key = fieldName(name);
        using guard = this.fields.value.lock();
        const i = guard.value.find(key);
        if (i >= guard.value.entries.count || guard.value.entries[i].name !== key) return null;
        let text = guard.value.entries[i].value;
        let j = i + 1;
        while (j < guard.value.entries.count && guard.value.entries[j].name === key) {
            text = text + ", " + guard.value.entries[j].value;
            j += 1;
        }
        return text;
    }

    getSetCookie(): string[] {
        let result: string[] = [];
        using guard = this.fields.value.lock();
        for (const entry of guard.value.entries) {
            if (entry.name === "set-cookie") result.add(entry.value);
        }
        return move(result);
    }

    has(name: string): boolean { return this.get(name) !== null; }
    delete(this: mut<Headers>, name: string): void {
        const key = fieldName(name);
        using guard = this.fields.value.lock();
        guard.value.delete(key);
    }

    entries(): HeaderEntry[] {
        let result: HeaderEntry[] = [];
        using guard = this.fields.value.lock();
        for (const entry of guard.value.entries) result.add(new HeaderEntry(entry.name, entry.value));
        return move(result);
    }

    keys(): string[] {
        let result: string[] = [];
        using guard = this.fields.value.lock();
        for (const entry of guard.value.entries) result.add(entry.name);
        return move(result);
    }

    values(): string[] {
        let result: string[] = [];
        using guard = this.fields.value.lock();
        for (const entry of guard.value.entries) result.add(entry.value);
        return move(result);
    }

    count(): uint32 {
        using guard = this.fields.value.lock();
        return guard.value.entries.count;
    }

    forEach(callback: (entry: HeaderEntry) => void): void {
        for (const entry of this.entries()) callback(entry);
    }
}
