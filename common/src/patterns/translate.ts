import { Alternative, Assertion, Atom, Boundary, Dot, Group, Pattern, Reference, Repeat, Term } from "./program";
import { Cursor } from "./characters";

function repetition(source: mut<Cursor>): Repeat | null {
    if (source.take("*".code)) return new Repeat("0", null, source.take("?".code));
    if (source.take("+".code)) return new Repeat("1", null, source.take("?".code));
    if (source.take("?".code)) return new Repeat("0", "1", source.take("?".code));
    if (!source.take("{".code)) return null;
    const low = source.decimal();
    let high: string | null = low;
    if (source.take(",".code)) high = source.peek() === "}".code ? null : source.decimal();
    source.read();
    return new Repeat(low, high, source.take("?".code));
}

function group(source: mut<Cursor>, pattern: mut<Pattern>): Atom {
    const special = source.take("?".code);
    const named = special && source.take("<".code);
    if (special && (source.peek() === "=".code || source.peek() === "!".code)) {
        const negative = source.read() === "!".code;
        const inner = alternatives(source, pattern);
        source.read();
        return new Assertion(inner, named, negative);
    }
    let capture: uint32 = 0;
    if (!special || named) {
        pattern.captures += 1;
        capture = pattern.captures;
        if (named) pattern.names.set(source.name(), capture);
    } else {
        source.read(); // :
    }
    const inner = alternatives(source, pattern);
    source.read();
    return new Group(inner, capture);
}

function atom(source: mut<Cursor>, pattern: mut<Pattern>): Atom {
    if (source.take("(".code)) return group(source, pattern);
    if (source.take("[".code)) return source.set();
    if (source.take(".".code)) return new Dot();
    if (source.peek() === "^".code || source.peek() === "$".code) return new Boundary(source.read());
    if (source.peek() === "\\".code) {
        const start = source.at;
        source.read();
        const code = source.peek();
        if (code === "b".code || code === "B".code) return new Boundary(source.read());
        if (code === "k".code) {
            source.read();
            source.read();
            return new Reference(source.name());
        }
        if (code >= "1".code && code <= "9".code) {
            let index: uint32 = 0;
            while (source.peek() >= "0".code && source.peek() <= "9".code) index = index * 10 + source.read() - "0".code;
            return new Reference(index);
        }
        source.at = start;
    }
    return source.member(false);
}

function alternatives(source: mut<Cursor>, pattern: mut<Pattern>): uint32 {
    const first = pattern.choices.count;
    let current = first;
    pattern.choices.add(new Alternative());
    while (source.at !== source.text.end && source.peek() !== ")".code) {
        if (source.take("|".code)) {
            const next = pattern.choices.count;
            pattern.choices[current].next = next;
            pattern.choices.add(new Alternative());
            current = next;
            continue;
        }
        const start = pattern.captures + 1;
        const item = atom(source, pattern);
        const repeat = repetition(source);
        const term = new Term(move(item), move(repeat), start, pattern.captures + 1);
        pattern.choices[current].terms.add(move(term));
    }
    return first;
}

// The language reader has checked both arguments before this operation.
export function translate(text: string, flags: string): Pattern {
    let source = new Cursor(text);
    let pattern = new Pattern(flags);
    alternatives(source, pattern);
    return move(pattern);
}
