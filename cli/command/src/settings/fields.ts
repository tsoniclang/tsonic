// The fields of an object. A field is taken out when somebody asks for it, so those that are left are not known.
import { ListValue, NumberValue, ObjectValue, Span, TextValue, TruthValue, Value, Wrong, placeOf } from "./value";

export class Fields {
    private whole: ObjectValue;
    // What stands before the name of a field in a message, for example `js.`.
    private readonly before: string;
    wrongs: Wrong[];

    constructor(object: owned<ObjectValue>, before: owned<string>) {
        this.whole = move(object);
        this.before = before;
        this.wrongs = [];
    }

    // The names that nobody has asked for yet.
    names(): string[] {
        let names: string[] = [];
        for (const entry of this.whole.fields) {
            names.push(entry.key);
        }
        return move(names);
    }

    // The place of the name of a field, or of the whole object without such a field.
    has(name: string): boolean {
        return this.whole.names.containsKey(name);
    }
    place(name: string): Span {
        return this.whole.names.containsKey(name) ? this.whole.names[name] : this.whole.at;
    }

    take(this: mut<Fields>, name: string): Value | null {
        return this.whole.fields.remove(name);
    }

    // A text that is not empty.
    text(this: mut<Fields>, name: string): TextValue | null {
        const value = this.whole.fields.remove(name);
        if (value === null) {
            return null;
        }
        if (is<TextValue>(value)) {
            if (!value.text.isEmpty()) {
                return move(value);
            }
        }
        return this.wrong(name, "a text that is not empty");
    }

    truth(this: mut<Fields>, name: string): TruthValue | null {
        const value = this.whole.fields.remove(name);
        if (value === null) {
            return null;
        }
        if (is<TruthValue>(value)) {
            return move(value);
        }
        return this.wrong(name, "true or false");
    }

    number(this: mut<Fields>, name: string): NumberValue | null {
        const value = this.whole.fields.remove(name);
        if (value === null) {
            return null;
        }
        if (is<NumberValue>(value)) {
            return move(value);
        }
        return this.wrong(name, "a number");
    }

    list(this: mut<Fields>, name: string): ListValue | null {
        const value = this.whole.fields.remove(name);
        if (value === null) {
            return null;
        }
        if (is<ListValue>(value)) {
            return move(value);
        }
        return this.wrong(name, "a list");
    }

    // Texts that are not empty.
    texts(this: mut<Fields>, name: string): TextValue[] {
        let result: TextValue[] = [];
        const value = this.list(name);
        if (value === null) {
            return move(result);
        }
        for (const item of value.items) {
            if (is<TextValue>(item)) {
                if (!item.text.isEmpty()) {
                    result.push(new TextValue(item.text, item.at));
                    continue;
                }
            }
            this.refuse(placeOf(item), "Only texts that are not empty can stand here.");
        }
        return move(result);
    }

    object(this: mut<Fields>, name: string): Fields | null {
        const value = this.whole.fields.remove(name);
        if (value === null) {
            return null;
        }
        if (is<ObjectValue>(value)) {
            return new Fields(move(value), `${this.before}${name}.`);
        }
        return this.wrong(name, "an object");
    }

    // A mistake at the place of a field or of a value.
    refuse(this: mut<Fields>, at: Span, sentence: string): void {
        this.wrongs.push(new Wrong("SET03", at, sentence, null));
    }

    // The mistakes of an object in this one.
    absorb(this: mut<Fields>, inner: mut<Fields>): void {
        while (true) {
            const wrong = inner.wrongs.pop();
            if (wrong === null) {
                return;
            }
            this.wrongs.push(move(wrong));
        }
    }

    // Every field has been asked for.
    finish(this: mut<Fields>): void {
        for (const entry of this.whole.fields) {
            const sentence = `The field ${this.before}${entry.key} is not known.`;
            this.wrongs.push(new Wrong("SET02", this.whole.names[entry.key], sentence, null));
        }
        this.whole.fields.clear();
    }

    private wrong(this: mut<Fields>, name: string, wanted: string): null {
        const sentence = `The field ${this.before}${name} has to be ${wanted}.`;
        const at = this.place(name);
        this.refuse(at, sentence);
        return null;
    }
}
