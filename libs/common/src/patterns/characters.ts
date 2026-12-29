import { fromCode } from "../text/scalars";
import { join } from "../text/join";
import { Position, start, end, slice } from "../text/positions";
import { CharacterClass, Member, Predicate, Range } from "./program";

export class Cursor {
    readonly text: string;
    at: Position;

    constructor(text: string) {
        this.text = text;
        this.at = text.start();
    }

    peek(): uint32 {
        return this.at.code() ?? 0x110000;
    }

    read(this: mut<Cursor>): uint32 {
        const value = this.peek();
        this.at = this.at.next() ?? this.text.end();
        return value;
    }

    take(this: mut<Cursor>, code: uint32): boolean {
        if (this.peek() !== code) {
            return false;
        }
        this.read();
        return true;
    }

    decimal(this: mut<Cursor>): string {
        while (this.take(char("0").code)) {}
        const start = this.at;
        while (this.peek() >= char("0").code && this.peek() <= char("9").code) {
            this.read();
        }
        return start.compare(this.at) === 0 ? "0" : this.text.slice(start, this.at);
    }

    private hex(this: mut<Cursor>): uint32 {
        const c = this.read();
        if (c <= char("9").code) {
            return c - char("0").code;
        }
        return (c | 32) - char("a").code + 10;
    }

    private four(this: mut<Cursor>): uint32 {
        let value: uint32 = 0;
        for (let i: uint32 = 0; i < 4; i += 1) {
            value = value * 16 + this.hex();
        }
        return value;
    }

    private unicode(this: mut<Cursor>): uint32 {
        if (this.take(char("{").code)) {
            let value: uint32 = 0;
            while (!this.take(char("}").code)) {
                value = value * 16 + this.hex();
            }
            return value;
        }
        const high = this.four();
        if (high < 0xd800 || high > 0xdbff) {
            return high;
        }
        const after = this.at;
        if (this.take(char("\\").code) && this.take(char("u").code) && this.peek() !== char("{").code) {
            const low = this.four();
            if (low >= 0xdc00 && low <= 0xdfff) {
                return 0x10000 + (high - 0xd800) * 1024 + low - 0xdc00;
            }
        }
        this.at = after;
        return high;
    }

    name(this: mut<Cursor>): string {
        let parts: string[] = [];
        let start = this.at;
        while (this.peek() !== char(">").code) {
            if (this.peek() !== char("\\").code) {
                this.read();
                continue;
            }
            parts.push(this.text.slice(start, this.at));
            this.read();
            this.read();
            parts.push(fromCode(this.unicode()) ?? "");
            start = this.at;
        }
        const tail = this.text.slice(start, this.at);
        this.read();
        if (parts.len() === 0) {
            return tail;
        }
        parts.push(tail);
        return join(parts, "");
    }

    private scalar(this: mut<Cursor>): uint32 {
        if (!this.take(char("\\").code)) {
            return this.read();
        }
        const c = this.read();
        switch (c) {
            case char("0").code:
                return 0;
            case char("b").code:
                return 8;
            case char("c").code:
                return this.read() % 32;
            case char("f").code:
                return 12;
            case char("n").code:
                return 10;
            case char("r").code:
                return 13;
            case char("t").code:
                return 9;
            case char("u").code:
                return this.unicode();
            case char("v").code:
                return 11;
            case char("x").code:
                return this.hex() * 16 + this.hex();
            default:
                return c;
        }
    }

    member(this: mut<Cursor>, inside: boolean): Member {
        if (this.peek() === char("\\").code) {
            const start = this.at;
            this.read();
            const c = this.peek();
            const kind = c | 32;
            if (kind === char("d").code || kind === char("s").code || kind === char("w").code) {
                this.read();
                return new Predicate(fromCode(kind) ?? "", c !== kind);
            }
            if (kind === char("p").code) {
                this.read();
                this.read();
                const name = this.at;
                while (this.peek() !== char("}").code) {
                    this.read();
                }
                const property = this.text.slice(name, this.at);
                this.read();
                return new Predicate(property, c !== kind);
            }
            this.at = start;
        }
        const low = this.scalar();
        if (inside && this.peek() === char("-").code) {
            const before = this.at;
            this.read();
            if (this.peek() !== char("]").code) {
                return new Range(low, this.scalar());
            }
            this.at = before;
        }
        return new Range(low, low);
    }

    set(this: mut<Cursor>, members: mut<Member[]>): CharacterClass {
        const negative = this.take(char("^").code);
        const first = members.len();
        while (!this.take(char("]").code)) {
            members.push(this.member(true));
        }
        return new CharacterClass(negative, first, members.len());
    }
}
