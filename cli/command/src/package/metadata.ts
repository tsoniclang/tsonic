// Read JSON data from installed package manifests, tool metadata and library descriptions.
// Design: part 21 section 3.

// `null`, a number and a truth value keep their text. Only `true` is ever asked for.
export class WordValue {
    readonly text: string;

    constructor(text: owned<string>) {
        this.text = text;
    }
}

export class TextValue {
    readonly text: string;

    constructor(text: owned<string>) {
        this.text = text;
    }
}

export class ListValue {
    readonly items: Value[];

    constructor(items: owned<Value[]>) {
        this.items = move(items);
    }
}

export class ObjectValue {
    private readonly fields: Map<string, Value>;
    // What a list that is not there has.
    private readonly none: Value[];

    constructor(fields: owned<Map<string, Value>>) {
        this.fields = move(fields);
        this.none = [];
    }

    // The names of the fields in the order of a package manifest.
    names(): string[] {
        let result: string[] = [];
        for (const entry of this.fields) {
            result.push(entry.key);
        }
        return move(result);
    }

    // The text of a field. Empty without one.
    text(name: string): string {
        if (!this.fields.containsKey(name)) {
            return "";
        }
        const value: borrow<Value> = this.fields[name];
        return is<TextValue>(value) ? value.text : "";
    }

    truth(name: string): boolean {
        if (!this.fields.containsKey(name)) {
            return false;
        }
        const value: borrow<Value> = this.fields[name];
        return is<WordValue>(value) && value.text === "true";
    }

    object(name: string): borrow<ObjectValue | null, this> {
        if (!this.fields.containsKey(name)) {
            return null;
        }
        const value: borrow<Value> = this.fields[name];
        return is<ObjectValue>(value) ? value : null;
    }

    // The items of a list. None without one.
    list(name: string): borrow<Value[], this> {
        if (!this.fields.containsKey(name)) {
            return this.none;
        }
        const value: borrow<Value> = this.fields[name];
        return is<ListValue>(value) ? value.items : this.none;
    }
}

export type Value = WordValue | TextValue | ListValue | ObjectValue;

function hexDigit(code: uint32): uint32 {
    if (code >= char("0").code && code <= char("9").code) {
        return code - char("0").code;
    }
    if (code >= char("A").code && code <= char("F").code) {
        return code - char("A").code + 10;
    }
    if (code >= char("a").code && code <= char("f").code) {
        return code - char("a").code + 10;
    }
    throw new Error("The text has a wrong escape.");
}

function escaped(code: uint32): uint32 {
    if (code === char("b").code) {
        return 8;
    }
    if (code === char("t").code) {
        return 9;
    }
    if (code === char("n").code) {
        return 10;
    }
    if (code === char("f").code) {
        return 12;
    }
    return code === char("r").code ? 13 : code;
}

// The program that writes the text is known, so a mistake in it is an error and no finding.
class Reader {
    private readonly text: string;
    private at: Position;

    constructor(text: owned<string>) {
        this.text = text;
        this.at = text.start();
    }

    private code(): uint32 {
        return this.text.code(this.at) ?? 0;
    }

    private next(this: mut<Reader>): void {
        const after = this.text.next(this.at);
        if (after === null) {
            throw new Error("The text ends too early.");
        }
        this.at = after;
    }

    private stands(this: mut<Reader>, wanted: uint32): boolean {
        while (this.code() === 32 || this.code() === 10 || this.code() === 13 || this.code() === 9) {
            this.next();
        }
        return this.code() === wanted;
    }

    private take(this: mut<Reader>, wanted: uint32): boolean {
        if (!this.stands(wanted)) {
            return false;
        }
        this.next();
        return true;
    }

    private expect(this: mut<Reader>, wanted: uint32): void {
        if (!this.take(wanted)) {
            throw new Error("The text is no JSON.");
        }
    }

    value(this: mut<Reader>): Value {
        if (this.stands(char("{").code)) {
            return this.object();
        }
        if (this.stands(char("[").code)) {
            return this.list();
        }
        if (this.stands(char('"').code)) {
            return new TextValue(this.quoted());
        }
        const from = this.at;
        while (
            this.code() > 32 &&
            this.code() !== char(",").code &&
            this.code() !== char("]").code &&
            this.code() !== char("}").code
        ) {
            this.next();
        }
        return new WordValue(this.text.slice(from, this.at));
    }

    private object(this: mut<Reader>): ObjectValue {
        this.next();
        let fields = new Map<string, Value>();
        while (!this.take(char("}").code)) {
            this.expectText();
            const name = this.quoted();
            this.expect(char(":").code);
            const value = this.value();
            fields.set(name, move(value));
            if (!this.stands(char("}").code)) {
                this.expect(char(",").code);
            }
        }
        return new ObjectValue(move(fields));
    }

    private expectText(this: mut<Reader>): void {
        if (!this.stands(char('"').code)) {
            throw new Error("The name of a field is a text.");
        }
    }

    private list(this: mut<Reader>): ListValue {
        this.next();
        let items: Value[] = [];
        while (!this.take(char("]").code)) {
            const value = this.value();
            items.push(move(value));
            if (!this.stands(char("]").code)) {
                this.expect(char(",").code);
            }
        }
        return new ListValue(move(items));
    }

    private quoted(this: mut<Reader>): string {
        this.next();
        let parts: string[] = [];
        let from = this.at;
        while (this.code() !== char('"').code) {
            if (this.code() !== char("\\").code) {
                this.next();
                continue;
            }
            parts.push(this.text.slice(from, this.at));
            this.next();
            const code = this.code() === char("u").code ? this.wide() : escaped(this.code());
            parts.push(fromCode(code) ?? "\u{fffd}");
            this.next();
            from = this.at;
        }
        parts.push(this.text.slice(from, this.at));
        this.next();
        return parts.join("");
    }

    // The four digits after `\u`. The last one stays. A character above the first plane has two such escapes.
    private wide(this: mut<Reader>): uint32 {
        const high = this.four();
        if (high < 0xd800 || high > 0xdbff) {
            return high;
        }
        this.next();
        this.next();
        return 0x10000 + (high - 0xd800) * 1024 + (this.four() - 0xdc00);
    }

    private four(this: mut<Reader>): uint32 {
        let value: uint32 = 0;
        for (let count: uint32 = 0; count < 4; count += 1) {
            this.next();
            value = value * 16 + hexDigit(this.code());
        }
        return value;
    }
}

// The object in a text that begins with one.
export function jsonOf(text: string): ObjectValue {
    let reader = new Reader(text);
    const value = reader.value();
    if (!is<ObjectValue>(value)) {
        throw new Error("The text is no object.");
    }
    return move(value);
}
