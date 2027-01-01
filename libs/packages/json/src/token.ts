import { code, next as textNext, Position, fromCode, slice } from "common:text";
export const endCode: uint32 = 0x110000;

export function advance(source: string, at: Position): Position {
    const next = source.textNext(at);
    if (next === null) {
        throw new Error("unexpected end");
    }
    return next;
}

export function plainEnd(source: string, start: Position): Position {
    let at = start;
    while (true) {
        const c = source.code(at);
        if (c === null || c < 32 || c > 127 || c === 34 || c === 92) {
            return at;
        }
        at = advance(source, at);
    }
}

export function digit(c: uint32): boolean {
    return c >= 48 && c <= 57;
}

export function blank(c: uint32): boolean {
    return c === 32 || c === 9 || c === 10 || c === 13;
}

// All starting positions are scalar boundaries in the same immutable source.
export class Token {
    readonly source: borrow<string, source>;
    at: Position;
    current: uint32;
    escaped: boolean;

    constructor(source: string, at: Position) {
        this.source = source;
        this.at = at;
        this.current = source.code(at) ?? endCode;
        this.escaped = false;
    }

    take(this: mut<Token>): uint32 {
        const c = this.current;
        this.at = advance(this.source, this.at);
        this.current = this.source.code(this.at) ?? endCode;
        return c;
    }
    expect(this: mut<Token>, c: uint32): void {
        if (this.current !== c) {
            throw new Error("unexpected token");
        }
        this.take();
    }
    space(this: mut<Token>): void {
        while (true) {
            const c = this.current;
            if (c > 32 || !blank(c)) {
                return;
            }
            this.take();
        }
    }
    hex(this: mut<Token>): uint32 {
        let n: uint32 = 0;
        for (let i = 0; i < 4; i += 1) {
            const c = this.take();
            n *= 16;
            if (digit(c)) {
                n += c - 48;
            } else if (c >= 97 && c <= 102) {
                n += c - 87;
            } else if (c >= 65 && c <= 70) {
                n += c - 55;
            } else {
                throw new Error("expected hexadecimal digit");
            }
        }
        return n;
    }
    escape(this: mut<Token>): uint32 {
        const c = this.take();
        if (c === 34 || c === 47 || c === 92) {
            return c;
        }
        if (c === 98) {
            return 8;
        }
        if (c === 102) {
            return 12;
        }
        if (c === 110) {
            return 10;
        }
        if (c === 114) {
            return 13;
        }
        if (c === 116) {
            return 9;
        }
        if (c !== 117) {
            throw new Error("invalid escape");
        }
        const high = this.hex();
        if (high < 55296 || high > 56319) {
            return high;
        }
        this.expect(92);
        this.expect(117);
        const low = this.hex();
        if (low < 56320 || low > 57343) {
            throw new Error("unpaired high surrogate");
        }
        return 65536 + (high - 55296) * 1024 + low - 56320;
    }
    text(this: mut<Token>, read: boolean): string {
        if (this.current !== 34) {
            throw new Error("unexpected token");
        }
        const start = advance(this.source, this.at);
        this.escaped = false;
        this.at = plainEnd(this.source, start);
        this.current = this.source.code(this.at) ?? endCode;
        if (this.current !== 34) {
            return this.rest(start, read);
        }
        const end = this.at;
        this.take();
        return read ? this.source.slice(start, end) : "";
    }

    // The first plain run ends at the current position. Resume there
    // without scanning the prefix again, including for a malformed token.
    rest(this: mut<Token>, begin: Position, read: boolean): string {
        let value = "";
        let start = begin;
        while (true) {
            const c = this.current;
            if (c === 34 || c === 92) {
                if (read && this.at.compare(start) !== 0) {
                    const run = this.source.slice(start, this.at);
                    if (value === "") {
                        value = run;
                    } else {
                        value += run;
                    }
                }
                this.take();
                if (c === 34) {
                    return value;
                }
                this.escaped = true;
                const scalar = this.escape();
                if (scalar >= 56320 && scalar <= 57343) {
                    throw new Error("unpaired low surrogate");
                }
                if (read) {
                    const ch = fromCode(scalar);
                    if (ch === null) {
                        throw new Error("unpaired low surrogate");
                    }
                    value += ch;
                }
                start = this.at;
            } else {
                if (c < 32) {
                    throw new Error("unescaped control");
                }
                this.take();
            }
            this.at = plainEnd(this.source, this.at);
            this.current = this.source.code(this.at) ?? endCode;
        }
    }

    digits(this: mut<Token>): void {
        if (!digit(this.current)) {
            throw new Error("expected digit");
        }
        while (digit(this.current)) {
            this.take();
        }
    }
    number(this: mut<Token>): void {
        if (this.current === 45) {
            this.take();
        }
        if (this.current === 48) {
            this.take();
        } else {
            this.digits();
        }
        if (this.current === 46) {
            this.take();
            this.digits();
        }
        if (this.current === 69 || this.current === 101) {
            this.take();
            if (this.current === 43 || this.current === 45) {
                this.take();
            }
            this.digits();
        }
    }

    word(this: mut<Token>): void {
        const c = this.current;
        if (c === 110 || c === 116 || c === 102) {
            const value = c === 110 ? "null" : c === 116 ? "true" : "false";
            for (const letter of value) {
                this.expect(letter.code);
            }
        } else {
            this.number();
        }
    }
}

export function decoded(source: string, at: Position): string {
    let token = new Token(source, at);
    return token.text(true);
}
