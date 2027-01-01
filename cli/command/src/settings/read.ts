// Reads the text of a file of settings. Its form is that of JSON without `null`.
import { width16 } from "@platform/text";
import { ListValue, NumberValue, ObjectValue, Span, TextValue, TruthValue, Value, Wrong } from "./value";

const mostLevels: uint32 = 64;

class Cursor {
    private readonly text: string;
    private at: Position;
    private units: uint32;

    constructor(text: owned<string>) {
        this.text = text;
        this.at = text.start();
        this.units = 0;
    }

    code(): uint32 | null {
        return this.text.code(this.at);
    }
    offset(): uint32 {
        return this.units;
    }

    stands(wanted: uint32): boolean {
        const unit = this.text.code(this.at);
        return unit !== null && unit === wanted;
    }

    position(): Position {
        return this.at;
    }
    since(from: Position): string {
        return this.text.slice(from, this.at);
    }

    next(this: mut<Cursor>): void {
        const unit = this.text.code(this.at);
        const following = this.text.next(this.at);
        if (unit === null || following === null) {
            return;
        }
        this.units += width16(unit);
        this.at = following;
    }

    take(this: mut<Cursor>, wanted: uint32): boolean {
        const unit = this.text.code(this.at);
        if (unit === null || unit !== wanted) {
            return false;
        }
        this.next();
        return true;
    }

    skipSpace(this: mut<Cursor>): void {
        while (true) {
            const unit = this.text.code(this.at);
            if (unit === null || (unit !== 32 && unit !== 9 && unit !== 10 && unit !== 13)) {
                return;
            }
            this.next();
        }
    }
}

function isDigit(code: uint32 | null): boolean {
    return code !== null && code >= char("0").code && code <= char("9").code;
}

function hexDigit(code: uint32): uint32 | null {
    if (code >= char("0").code && code <= char("9").code) {
        return code - char("0").code;
    }
    if (code >= char("A").code && code <= char("F").code) {
        return code - char("A").code + 10;
    }
    if (code >= char("a").code && code <= char("f").code) {
        return code - char("a").code + 10;
    }
    return null;
}

function simpleEscape(code: uint32): string | null {
    if (code === char('"').code) {
        return '"';
    }
    if (code === char("\\").code) {
        return "\\";
    }
    if (code === char("/").code) {
        return "/";
    }
    if (code === char("b").code) {
        return "\b";
    }
    if (code === char("f").code) {
        return "\f";
    }
    if (code === char("n").code) {
        return "\n";
    }
    if (code === char("r").code) {
        return "\r";
    }
    if (code === char("t").code) {
        return "\t";
    }
    return null;
}

// A failed read leaves its finding in `wrong` and stops at once.
class Reader {
    private cursor: Cursor;
    private levels: uint32;
    wrong: Wrong | null;

    constructor(text: string) {
        this.cursor = new Cursor(text);
        this.levels = 0;
        this.wrong = null;
    }

    whole(this: mut<Reader>): ObjectValue | null {
        this.cursor.skipSpace();
        if (!this.cursor.stands(char("{").code)) {
            return this.refuse("The file has to contain one object.");
        }
        const value = this.object();
        if (value === null) {
            return null;
        }
        this.cursor.skipSpace();
        if (this.cursor.code() !== null) {
            return this.refuse("Nothing can stand after the object.");
        }
        return move(value);
    }

    private refuse(this: mut<Reader>, sentence: string): null {
        const start = this.cursor.offset();
        return this.refuseFrom(start, sentence);
    }

    private refuseFrom(this: mut<Reader>, start: uint32, sentence: string): null {
        const end = this.cursor.offset();
        this.wrong = new Wrong("SET01", new Span(start, end), sentence, null);
        return null;
    }

    private value(this: mut<Reader>): Value | null {
        this.cursor.skipSpace();
        const code = this.cursor.code();
        if (code === null) {
            return this.refuse("The text ends before the value.");
        }
        if (code === char("{").code) {
            return this.object();
        }
        if (code === char("[").code) {
            return this.list();
        }
        if (code === char('"').code) {
            return this.text();
        }
        if (code === char("-").code || isDigit(code)) {
            return this.number();
        }
        if (code === char("t").code) {
            return this.word("true", true);
        }
        if (code === char("f").code) {
            return this.word("false", false);
        }
        return this.refuse("A value is a text, true, false, a number, a list or an object.");
    }

    private word(this: mut<Reader>, word: string, value: boolean): TruthValue | null {
        const start = this.cursor.offset();
        for (const character of word) {
            if (!this.cursor.take(character.code)) {
                return this.refuseFrom(start, "This word is not known.");
            }
        }
        return new TruthValue(value, new Span(start, this.cursor.offset()));
    }

    private digits(this: mut<Reader>): boolean {
        if (!isDigit(this.cursor.code())) {
            return false;
        }
        while (isDigit(this.cursor.code())) {
            this.cursor.next();
        }
        return true;
    }

    private number(this: mut<Reader>): NumberValue | null {
        const start = this.cursor.offset();
        const from = this.cursor.position();
        this.cursor.take(char("-").code);
        const zero = this.cursor.take(char("0").code);
        let right = zero ? !isDigit(this.cursor.code()) : this.digits();
        if (right && this.cursor.take(char(".").code)) {
            right = this.digits();
        }
        if (right && (this.cursor.take(char("e").code) || this.cursor.take(char("E").code))) {
            if (!this.cursor.take(char("+").code)) {
                this.cursor.take(char("-").code);
            }
            right = this.digits();
        }
        if (!right) {
            return this.refuseFrom(start, "This is no number.");
        }
        return new NumberValue(this.cursor.since(from), new Span(start, this.cursor.offset()));
    }

    private enter(this: mut<Reader>): boolean {
        if (this.levels === mostLevels) {
            this.refuse(`There are more than ${mostLevels} levels.`);
            return false;
        }
        this.levels += 1;
        this.cursor.next();
        this.cursor.skipSpace();
        return true;
    }

    // Whether another item follows after a comma.
    private follows(this: mut<Reader>, end: uint32): boolean {
        this.cursor.skipSpace();
        if (this.cursor.take(end)) {
            return false;
        }
        if (!this.cursor.take(char(",").code)) {
            this.refuse("A comma or the end is missing here.");
            return false;
        }
        this.cursor.skipSpace();
        return true;
    }

    private list(this: mut<Reader>): ListValue | null {
        const start = this.cursor.offset();
        if (!this.enter()) {
            return null;
        }
        let items: Value[] = [];
        let more = !this.cursor.take(char("]").code);
        while (more) {
            const item = this.value();
            if (item === null) {
                return null;
            }
            items.push(move(item));
            more = this.follows(char("]").code);
        }
        if (this.wrong !== null) {
            return null;
        }
        this.levels -= 1;
        return new ListValue(move(items), new Span(start, this.cursor.offset()));
    }

    private object(this: mut<Reader>): ObjectValue | null {
        const start = this.cursor.offset();
        if (!this.enter()) {
            return null;
        }
        let fields = new Map<string, Value>();
        let names = new Map<string, Span>();
        let more = !this.cursor.take(char("}").code);
        while (more) {
            if (!this.field(fields, names)) {
                return null;
            }
            more = this.follows(char("}").code);
        }
        if (this.wrong !== null) {
            return null;
        }
        this.levels -= 1;
        return new ObjectValue(move(fields), move(names), new Span(start, this.cursor.offset()));
    }

    private field(this: mut<Reader>, fields: mut<Map<string, Value>>, names: mut<Map<string, Span>>): boolean {
        if (!this.cursor.stands(char('"').code)) {
            this.refuse("The name of a field is a text.");
            return false;
        }
        const name = this.text();
        if (name === null) {
            return false;
        }
        if (fields.containsKey(name.text)) {
            this.wrong = new Wrong("SET02", name.at, `The field ${name.text} is there twice.`, names[name.text]);
            return false;
        }
        this.cursor.skipSpace();
        if (!this.cursor.take(char(":").code)) {
            this.refuse("A colon is missing after the name.");
            return false;
        }
        const value = this.value();
        if (value === null) {
            return false;
        }
        fields.set(name.text, move(value));
        names.set(name.text, name.at);
        return true;
    }

    private text(this: mut<Reader>): TextValue | null {
        const start = this.cursor.offset();
        this.cursor.next();
        let parts: string[] = [];
        let from = this.cursor.position();
        while (true) {
            const code = this.cursor.code();
            if (code === null || code < 32) {
                return this.refuseFrom(start, "The text is not closed on its line.");
            }
            if (code !== char('"').code && code !== char("\\").code) {
                this.cursor.next();
                continue;
            }
            parts.push(this.cursor.since(from));
            this.cursor.next();
            if (code === char('"').code) {
                return new TextValue(parts.join(""), new Span(start, this.cursor.offset()));
            }
            const escaped = this.escape();
            if (escaped === null) {
                return null;
            }
            parts.push(escaped);
            from = this.cursor.position();
        }
    }

    // What stands after a backslash.
    private escape(this: mut<Reader>): string | null {
        const start = this.cursor.offset() - 1;
        if (this.cursor.take(char("u").code)) {
            return this.character(start);
        }
        const code = this.cursor.code();
        this.cursor.next();
        const text = code === null ? null : simpleEscape(code);
        if (text === null) {
            return this.refuseFrom(start, "This escape is not known.");
        }
        return text;
    }

    private character(this: mut<Reader>, start: uint32): string | null {
        const first = this.unit();
        let code = first;
        if (first !== null && first >= 0xd800 && first <= 0xdbff) {
            const second = this.cursor.take(char("\\").code) && this.cursor.take(char("u").code) ? this.unit() : null;
            code =
                second === null || second < 0xdc00 || second > 0xdfff
                    ? null
                    : 0x10000 + ((first - 0xd800) << 10) + (second - 0xdc00);
        }
        const text = code === null ? null : fromCode(code);
        if (text === null) {
            return this.refuseFrom(start, "This is the number of no character.");
        }
        return text;
    }

    private unit(this: mut<Reader>): uint32 | null {
        let value: uint32 = 0;
        for (let count: uint32 = 0; count < 4; count += 1) {
            const code = this.cursor.code();
            const digit = code === null ? null : hexDigit(code);
            if (digit === null) {
                return null;
            }
            value = (value << 4) | digit;
            this.cursor.next();
        }
        return value;
    }
}

export function read(text: string): ObjectValue | Wrong {
    let reader = new Reader(text);
    const value = reader.whole();
    if (value !== null) {
        return move(value);
    }
    const wrong = reader.wrong;
    if (wrong === null) {
        throw new Error("A failed read has no finding");
    }
    return wrong;
}
