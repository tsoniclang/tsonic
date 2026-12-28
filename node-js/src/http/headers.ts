import { token } from "../network/token";

class HeaderEntry {
    readonly name: string;
    values: string[];

    constructor(name: string, values: owned<string[]>) {
        this.name = name;
        this.values = move(values);
    }
}

export function validateHeaderNameStrict(name: string): void {
    if (name.isEmpty) {
        throw new Error("ERR_INVALID_HTTP_TOKEN: Header name must be a valid HTTP token");
    }
    for (const character of name) {
        const code = character.code;
        if (!token(code)) {
            throw new Error("ERR_INVALID_HTTP_TOKEN: Header name must be a valid HTTP token");
        }
    }
}

function validateHeaderNamePseudo(name: string): void {
    if (name.isEmpty) {
        throw new Error("ERR_INVALID_HTTP_TOKEN: Header name must be a valid HTTP token");
    }
    let first = true;
    let pseudo = false;
    let tokenCount: uint32 = 0;
    for (const character of name) {
        const code = character.code;
        if (first && code === 58) {
            first = false;
            pseudo = true;
            continue;
        }
        if (!token(code)) {
            throw new Error("ERR_INVALID_HTTP_TOKEN: Header name must be a valid HTTP token");
        }
        first = false;
        tokenCount += 1;
    }
    if (pseudo && tokenCount === 0) {
        throw new Error("ERR_INVALID_HTTP_TOKEN: Header name must be a valid HTTP token");
    }
}

export function validateHeaderValueText(name: string, value: string): void {
    for (const character of value) {
        const code = character.code;
        if (code === 9) {
            continue;
        }
        if ((code >= 32 && code <= 126) || (code >= 128 && code <= 255)) {
            continue;
        }
        throw new Error(
            "ERR_INVALID_CHAR: Invalid character in header content [\"" + name + "\"]"
        );
    }
}

export type HeaderSnapshot = { names: string[], values: string[][] };

export function snapshotOutgoingHeaders(headers: Headers): HeaderSnapshot {
    const names = headers.names();
    let values: string[][] = [];
    for (const name of names) {
        validateHeaderNameStrict(name);
        const list = headers.getValues(name);
        for (const value of list) {
            validateHeaderValueText(name, value);
        }
        values.add(move(list));
    }
    return { names: move(names), values: move(values) };
}

export class Headers {
    private entries: HeaderEntry[];

    constructor() {
        let entries: HeaderEntry[] = [];
        this.entries = move(entries);
    }

    get(name: string): string | null {
        const key = name.lower();
        for (let i: uint32 = 0; i < this.entries.count; i += 1) {
            if (this.entries[i].name === key) {
                if (this.entries[i].values.count === 0) {
                    return null;
                }
                return this.entries[i].values.join(", ");
            }
        }
        return null;
    }

    getValues(name: string): string[] {
        const key = name.lower();
        let result: string[] = [];
        for (let i: uint32 = 0; i < this.entries.count; i += 1) {
            if (this.entries[i].name === key) {
                for (const value of this.entries[i].values) {
                    result.add(copy(value));
                }
                break;
            }
        }
        return move(result);
    }

    set(this: mut<Headers>, name: string, value: string): void {
        validateHeaderNamePseudo(name);
        validateHeaderValueText(name, value);
        const key = name.lower();
        let values: string[] = [];
        values.add(copy(value));
        this.replaceEntry(key, move(values));
    }

    setValues(this: mut<Headers>, name: string, values: string[]): void {
        validateHeaderNamePseudo(name);
        for (const value of values) {
            validateHeaderValueText(name, value);
        }
        const key = name.lower();
        let copied: string[] = [];
        for (const value of values) {
            copied.add(copy(value));
        }
        this.replaceEntry(key, move(copied));
    }

    append(this: mut<Headers>, name: string, value: string): void {
        validateHeaderNamePseudo(name);
        validateHeaderValueText(name, value);
        const key = name.lower();
        for (let i: uint32 = 0; i < this.entries.count; i += 1) {
            if (this.entries[i].name === key) {
                this.entries[i].values.add(copy(value));
                return;
            }
        }
        let values: string[] = [];
        values.add(copy(value));
        this.entries.add(new HeaderEntry(key, move(values)));
    }

    has(name: string): boolean {
        const key = name.lower();
        for (let i: uint32 = 0; i < this.entries.count; i += 1) {
            if (this.entries[i].name === key) {
                return true;
            }
        }
        return false;
    }

    names(): string[] {
        let result: string[] = [];
        for (let i: uint32 = 0; i < this.entries.count; i += 1) {
            result.add(copy(this.entries[i].name));
        }
        return move(result);
    }

    remove(this: mut<Headers>, name: string): void {
        const key = name.lower();
        for (let i: uint32 = 0; i < this.entries.count; i += 1) {
            if (this.entries[i].name === key) {
                this.entries.remove(i);
                return;
            }
        }
    }

    private replaceEntry(this: mut<Headers>, name: string, values: owned<string[]>): void {
        for (let i: uint32 = 0; i < this.entries.count; i += 1) {
            if (this.entries[i].name === name) {
                this.entries[i].values = move(values);
                return;
            }
        }
        this.entries.add(new HeaderEntry(name, move(values)));
    }
}
