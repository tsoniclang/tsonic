import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { compare, toLowercase } from "common:text";
import { Clone } from "lang:capabilities";

import { HeaderEntry, HeaderPair } from "./model";
import { token, trimOWS } from "common:network/headers";

export function validateToken(value: string): void {
    if (value === "") {
        throw new Error("ERR_INVALID_ARG_VALUE: Empty HTTP token");
    }
    for (const code of value) {
        if (!token(code.code)) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid HTTP token");
        }
    }
}

function fieldName(name: string): string {
    validateToken(name);
    return name.toLowercase();
}

export function validateLine(value: string): void {
    for (const code of value) {
        if (code.code === 0 || code.code === 10 || code.code === 13) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid HTTP field value");
        }
    }
}

function fieldValue(value: string): string {
    validateLine(value);
    return trimOWS(value);
}

class Fields {
    entries: HeaderEntry[];
    constructor(entries: owned<HeaderEntry[]>) {
        this.entries = move(entries);
    }

    find(key: string): uint32 {
        let i: uint32 = 0;
        while (i < this.entries.len() && this.entries[i].name.compare(key) < 0) {
            i += 1;
        }
        return i;
    }

    delete(this: mut<Fields>, key: string): void {
        const i = this.find(key);
        while (i < this.entries.len() && this.entries[i].name === key) {
            this.entries.remove(i);
        }
    }

    add(this: mut<Fields>, key: string, text: string): void {
        let i = this.find(key);
        if (key === "set-cookie") {
            while (i < this.entries.len() && this.entries[i].name === key) {
                i += 1;
            }
        } else if (i < this.entries.len() && this.entries[i].name === key) {
            const previous = this.entries[i].value;
            this.entries[i] = new HeaderEntry(key, previous + (key === "cookie" ? "; " : ", ") + text);
            return;
        }
        this.entries.insert(i, new HeaderEntry(key, text));
    }
}

export class Headers implements Clone {
    private readonly fields: Rc<Mutex<Fields>>;

    constructor() {
        this.fields = new Rc<Mutex<Fields>>(new Mutex<Fields>(new Fields([])));
    }

    constructor(pairs: Slice<HeaderPair>) {
        let fields = new Fields([]);
        for (const pair of pairs) {
            fields.add(fieldName(pair.name), fieldValue(pair.value));
        }
        this.fields = new Rc<Mutex<Fields>>(new Mutex<Fields>(move(fields)));
    }

    constructor(init: Headers) {
        this.fields = new Rc<Mutex<Fields>>(new Mutex<Fields>(new Fields(init.entries())));
    }

    append(this: mut<Headers>, name: string, value: string): void {
        const key = fieldName(name);
        const text = fieldValue(value);
        let guard = this.fields.value.lock();
        guard.value.add(key, text);
    }

    set(this: mut<Headers>, name: string, value: string): void {
        const key = fieldName(name);
        const text = fieldValue(value);
        let guard = this.fields.value.lock();
        guard.value.delete(key);
        guard.value.add(key, text);
    }

    get(name: string): string | null {
        const key = fieldName(name);
        let guard = this.fields.value.lock();
        const i = guard.value.find(key);
        if (i >= guard.value.entries.len() || guard.value.entries[i].name !== key) {
            return null;
        }
        let text = guard.value.entries[i].value;
        let j = i + 1;
        while (j < guard.value.entries.len() && guard.value.entries[j].name === key) {
            text = text + ", " + guard.value.entries[j].value;
            j += 1;
        }
        return text;
    }

    getSetCookie(): string[] {
        let result: string[] = [];
        let guard = this.fields.value.lock();
        for (const entry of guard.value.entries) {
            if (entry.name === "set-cookie") {
                result.push(entry.value);
            }
        }
        return move(result);
    }

    has(name: string): boolean {
        return this.get(name) !== null;
    }
    delete(this: mut<Headers>, name: string): void {
        const key = fieldName(name);
        let guard = this.fields.value.lock();
        guard.value.delete(key);
    }

    entries(): HeaderEntry[] {
        let result: HeaderEntry[] = [];
        let guard = this.fields.value.lock();
        for (const entry of guard.value.entries) {
            result.push(new HeaderEntry(entry.name, entry.value));
        }
        return move(result);
    }

    keys(): string[] {
        let result: string[] = [];
        let guard = this.fields.value.lock();
        for (const entry of guard.value.entries) {
            result.push(entry.name);
        }
        return move(result);
    }

    values(): string[] {
        let result: string[] = [];
        let guard = this.fields.value.lock();
        for (const entry of guard.value.entries) {
            result.push(entry.value);
        }
        return move(result);
    }

    count(): uint32 {
        let guard = this.fields.value.lock();
        return guard.value.entries.len();
    }

    forEach(callback: (entry: HeaderEntry) => void): void {
        for (const entry of this.entries()) {
            callback(entry);
        }
    }
}
