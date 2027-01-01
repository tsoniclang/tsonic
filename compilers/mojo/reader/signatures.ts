// The text of a type as a tree.
// Not here: which type of Tsonic it is (`forms`).
// Design: LLD 06 section 3.

// `Span[UInt8, _]` has two inputs. The inputs are types, origins and values in brackets, in their order. A value such as `3` and an origin
// such as `origin_of(self.data)` have their text as the name.
export class TypeText {
    readonly name: string;
    readonly inputs: TypeText[];

    constructor(name: string, inputs: owned<TypeText[]>) {
        this.name = name;
        this.inputs = move(inputs);
    }

    // The text again, without what Mojo adds to it.
    text(): string {
        if (this.inputs.len() === 0) {
            return this.name;
        }
        let words: string[] = [];
        for (const input of this.inputs) {
            words.push(input.text());
        }
        return `${this.name}[${words.join(", ")}]`;
    }
}

class Reader {
    private readonly text: string;
    private at: Position;

    constructor(text: string) {
        this.text = text;
        this.at = text.start();
    }

    private stands(wanted: uint32): boolean {
        return (this.text.code(this.at) ?? 0) === wanted;
    }
    ended(): boolean {
        return this.text.code(this.at) === null;
    }

    private next(this: mut<Reader>): void {
        this.at = this.text.next(this.at) ?? this.at;
    }

    private skipSpace(this: mut<Reader>): void {
        while (this.stands(32)) {
            this.next();
        }
    }

    // Up to a comma or a bracket that does not belong to it. What stands in round brackets belongs to it.
    private word(this: mut<Reader>): string {
        const from = this.at;
        let depth: uint32 = 0;
        while (!this.ended()) {
            if (this.stands(char("(").code)) {
                depth += 1;
            }
            if (this.stands(char(")").code) && depth > 0) {
                depth -= 1;
            }
            if (
                depth === 0 &&
                (this.stands(char("[").code) || this.stands(char("]").code) || this.stands(char(",").code))
            ) {
                break;
            }
            this.next();
        }
        return this.text.slice(from, this.at).trim();
    }

    type(this: mut<Reader>): TypeText | null {
        this.skipSpace();
        const name = plain(this.word());
        let inputs: TypeText[] = [];
        if (!this.stands(char("[").code)) {
            return name === "" ? null : new TypeText(name, move(inputs));
        }
        do {
            this.next();
            const input = this.type();
            if (input === null) {
                return null;
            }
            inputs.push(move(input));
        } while (this.stands(char(",").code));
        if (!this.stands(char("]").code)) {
            return null;
        }
        this.next();
        this.skipSpace();
        return new TypeText(name, move(inputs));
    }
}

// Mojo writes the value of a parameter as `Int(3)`.
function plain(word: string): string {
    return word.startsWith("Int(") && word.endsWith(")")
        ? word.slice(word.after(word.start(), "Int(") ?? word.start()).split(")")[0]
        : word;
}

// `null` if the text has a form that is not known, such as the type of a function.
export function typeText(text: string): TypeText | null {
    if (text.contains("->")) {
        return null;
    }
    let reader = new Reader(text);
    const result = reader.type();
    return reader.ended() ? move(result) : null;
}
