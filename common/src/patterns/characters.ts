import { Position } from "lang:text";
import { CharacterClass, Member, Predicate, Range } from "./program";

export class Cursor {
    readonly text: string;
    at: Position;

    constructor(text: string) {
        this.text = text;
        this.at = text.start;
    }

    peek(): uint32 { return this.at.code ?? 0x110000; }

    read(this: mut<Cursor>): uint32 {
        const value = this.peek();
        this.at = this.at.next() ?? this.text.end;
        return value;
    }

    take(this: mut<Cursor>, code: uint32): boolean {
        if (this.peek() !== code) return false;
        this.read();
        return true;
    }

    decimal(this: mut<Cursor>): string {
        while (this.take("0".code)) {}
        const start = this.at;
        while (this.peek() >= "0".code && this.peek() <= "9".code) this.read();
        return start === this.at ? "0" : this.text.slice(start, this.at);
    }

    private hex(this: mut<Cursor>): uint32 {
        const c = this.read();
        if (c <= "9".code) return c - "0".code;
        return (c | 32) - "a".code + 10;
    }

    private four(this: mut<Cursor>): uint32 {
        let value: uint32 = 0;
        for (let i: uint32 = 0; i < 4; i += 1) value = value * 16 + this.hex();
        return value;
    }

    private unicode(this: mut<Cursor>): uint32 {
        if (this.take("{".code)) {
            let value: uint32 = 0;
            while (!this.take("}".code)) value = value * 16 + this.hex();
            return value;
        }
        const high = this.four();
        if (high < 0xd800 || high > 0xdbff) return high;
        const after = this.at;
        if (this.take("\\".code) && this.take("u".code) && this.peek() !== "{".code) {
            const low = this.four();
            if (low >= 0xdc00 && low <= 0xdfff) return 0x10000 + (high - 0xd800) * 1024 + low - 0xdc00;
        }
        this.at = after;
        return high;
    }

    name(this: mut<Cursor>): string {
        let parts: string[] = [];
        let start = this.at;
        while (this.peek() !== ">".code) {
            if (this.peek() !== "\\".code) {
                this.read();
                continue;
            }
            parts.add(this.text.slice(start, this.at));
            this.read();
            this.read();
            parts.add(string.fromCode(this.unicode()) ?? "");
            start = this.at;
        }
        const tail = this.text.slice(start, this.at);
        this.read();
        if (parts.count === 0) return tail;
        parts.add(tail);
        return parts.join("");
    }

    private scalar(this: mut<Cursor>): uint32 {
        if (!this.take("\\".code)) return this.read();
        const c = this.read();
        switch (c) {
            case "0".code: return 0;
            case "b".code: return 8;
            case "c".code: return this.read() % 32;
            case "f".code: return 12;
            case "n".code: return 10;
            case "r".code: return 13;
            case "t".code: return 9;
            case "u".code: return this.unicode();
            case "v".code: return 11;
            case "x".code: return this.hex() * 16 + this.hex();
            default: return c;
        }
    }

    member(this: mut<Cursor>, inside: boolean): Member {
        if (this.peek() === "\\".code) {
            const start = this.at;
            this.read();
            const c = this.peek();
            const kind = c | 32;
            if (kind === "d".code || kind === "s".code || kind === "w".code) {
                this.read();
                return new Predicate(string.fromCode(kind) ?? "", c !== kind);
            }
            if (kind === "p".code) {
                this.read();
                this.read();
                const name = this.at;
                while (this.peek() !== "}".code) this.read();
                const property = this.text.slice(name, this.at);
                this.read();
                return new Predicate(property, c !== kind);
            }
            this.at = start;
        }
        const low = this.scalar();
        if (inside && this.peek() === "-".code) {
            const before = this.at;
            this.read();
            if (this.peek() !== "]".code) return new Range(low, this.scalar());
            this.at = before;
        }
        return new Range(low, low);
    }

    set(this: mut<Cursor>): CharacterClass {
        const negative = this.take("^".code);
        let members: Member[] = [];
        while (!this.take("]".code)) members.add(this.member(true));
        return new CharacterClass(negative, move(members));
    }
}
