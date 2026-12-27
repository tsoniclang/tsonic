import { unit, part, plainEnd } from "./units";

export function digit(c: uint32): boolean { return c >= 48 && c <= 57; }

export function blank(c: uint32): boolean {
    return c === 32 || c === 9 || c === 10 || c === 13;
}

// All starting positions are scalar boundaries in the same immutable source.
export class Token {
    readonly source: borrow<string, source>;
    at: uint32;
    current: uint32;
    extra: uint32;
    escaped: boolean;

    constructor(source: string, at: uint32) {
        this.source = source;
        this.at = at;
        this.current = unsafe(() => unit(source, at));
        this.extra = 0;
        this.escaped = false;
    }

    take(this: mut<Token>): uint32 {
        const c = this.current;
        if (c < 128) {
            this.at += 1;
        } else if (c === 128) {
            throw new Error("unexpected end");
        } else if (c <= 132) {
            this.at += c - 128;
            this.extra += c - 129;
        } else {
            this.at += c - 132;
            this.extra += c - 134;
        }
        this.current = unsafe(() => unit(this.source, this.at));
        return c;
    }
    expect(this: mut<Token>, c: uint32): void {
        if (this.current !== c) throw new Error("unexpected token");
        this.take();
    }
    space(this: mut<Token>): void {
        while (true) {
            const c = this.current;
            if (c > 32 || !blank(c)) return;
            this.take();
        }
    }
    hex(this: mut<Token>): uint32 {
        let n: uint32 = 0;
        for (let i = 0; i < 4; i += 1) {
            const c = this.take();
            n *= 16;
            if (digit(c)) n += c - 48;
            else if (c >= 97 && c <= 102) n += c - 87;
            else if (c >= 65 && c <= 70) n += c - 55;
            else throw new Error("expected hexadecimal digit");
        }
        return n;
    }
    escape(this: mut<Token>): uint32 {
        const c = this.take();
        if (c === 34 || c === 47 || c === 92) return c;
        if (c === 98) return 8;
        if (c === 102) return 12;
        if (c === 110) return 10;
        if (c === 114) return 13;
        if (c === 116) return 9;
        if (c !== 117) throw new Error("invalid escape");
        const high = this.hex();
        if (high < 55296 || high > 56319) return high;
        this.expect(92);
        this.expect(117);
        const low = this.hex();
        if (low < 56320 || low > 57343) throw new Error("unpaired high surrogate");
        return 65536 + (high - 55296) * 1024 + low - 56320;
    }
    text(this: mut<Token>, read: boolean): string {
        if (this.current !== 34) throw new Error("unexpected token");
        const start = this.at + 1;
        this.escaped = false;
        this.at = unsafe(() => plainEnd(this.source, start));
        this.current = unsafe(() => unit(this.source, this.at));
        if (this.current !== 34) return this.rest(start, read);
        const end = this.at;
        this.take();
        return read ? unsafe(() => part(this.source, start, end)) : "";
    }

    // The first plain run ends at the current unit. Resume at that unit
    // without scanning the prefix again, including for a malformed token.
    rest(this: mut<Token>, begin: uint32, read: boolean): string {
        let value = "";
        let start = begin;
        while (true) {
            const c = this.current;
            if (c === 34 || c === 92) {
                if (read && this.at !== start) {
                    const run = unsafe(() => part(this.source, start, this.at));
                    if (value === "") value = run;
                    else value += run;
                }
                this.take();
                if (c === 34) return value;
                this.escaped = true;
                const scalar = this.escape();
                if (scalar >= 56320 && scalar <= 57343) throw new Error("unpaired low surrogate");
                if (read) {
                    const ch = string.fromCode(scalar);
                    if (ch === null) throw new Error("unpaired low surrogate");
                    value += ch;
                }
                start = this.at;
            } else {
                if (c < 32) throw new Error("unescaped control");
                this.take();
            }
            this.at = unsafe(() => plainEnd(this.source, this.at));
            this.current = unsafe(() => unit(this.source, this.at));
        }
    }

    digits(this: mut<Token>): void {
        if (!digit(this.current)) throw new Error("expected digit");
        let i = this.at + 1;
        let c = unsafe(() => unit(this.source, i));
        while (digit(c)) {
            i += 1;
            c = unsafe(() => unit(this.source, i));
        }
        this.at = i;
        this.current = c;
    }
    number(this: mut<Token>): void {
        if (this.current === 45) this.take();
        if (this.current === 48) this.take();
        else this.digits();
        if (this.current === 46) {
            this.take();
            this.digits();
        }
        if (this.current === 69 || this.current === 101) {
            this.take();
            if (this.current === 43 || this.current === 45) this.take();
            this.digits();
        }
    }

    word(this: mut<Token>): void {
        const c = this.current;
        if (c === 110 || c === 116 || c === 102) {
            const value = c === 110 ? "null" : c === 116 ? "true" : "false";
            for (const letter of value) this.expect(letter);
        } else this.number();
    }
}

export function decoded(source: string, at: uint32): string {
    let token = new Token(source, at);
    return token.text(true);
}
