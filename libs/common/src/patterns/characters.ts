import { width16 } from "../text/utf16";
import { scalarAt } from "./reader";
import { CharacterClass, Member, Predicate, Range } from "./program";

export class Cursor {
    private readonly text: borrow<Slice<uint32>, text>;
    at: uint32;

    constructor(text: Slice<uint32>) {
        this.text = text;
        this.at = 0;
    }

    more(): boolean {
        return this.at < this.text.len();
    }

    peek(): uint32 {
        return scalarAt(this.text, this.at) ?? 0x110000;
    }

    read(this: mut<Cursor>): uint32 {
        const value = this.peek();
        this.at += width16(value);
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
        let digits = "";
        while (this.peek() >= char("0").code && this.peek() <= char("9").code) {
            digits += `${char(this.read())}`;
        }
        return digits === "" ? "0" : digits;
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

    // The reader has already validated the spelling, including escaped identifiers.
    private word(this: mut<Cursor>, end: uint32): string {
        let text = "";
        while (!this.take(end)) {
            text += `${char(this.scalar())}`;
        }
        return text;
    }

    name(this: mut<Cursor>): string {
        return this.word(char(">").code);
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
                return new Predicate(`${char(kind)}`, c !== kind);
            }
            if (kind === char("p").code) {
                this.read();
                this.read();
                return new Predicate(this.word(char("}").code), c !== kind);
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
