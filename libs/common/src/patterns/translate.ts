import { Alternative, Assertion, Atom, Boundary, Dot, Group, Pattern, Reference, Repeat, Term } from "./program";
import { Cursor } from "./characters";
import type { Options } from "./flags";

function repetition(source: mut<Cursor>): Repeat | null {
    if (source.take(char("*").code)) {
        return new Repeat("0", null, source.take(char("?").code));
    }
    if (source.take(char("+").code)) {
        return new Repeat("1", null, source.take(char("?").code));
    }
    if (source.take(char("?").code)) {
        return new Repeat("0", "1", source.take(char("?").code));
    }
    if (!source.take(char("{").code)) {
        return null;
    }
    const low = source.decimal();
    let high: string | null = low;
    if (source.take(char(",").code)) {
        high = source.peek() === char("}").code ? null : source.decimal();
    }
    source.read();
    return new Repeat(low, high, source.take(char("?").code));
}

function group(source: mut<Cursor>, pattern: mut<Pattern>): Atom {
    const special = source.take(char("?").code);
    const named = special && source.take(char("<").code);
    if (special && (source.peek() === char("=").code || source.peek() === char("!").code)) {
        const negative = source.read() === char("!").code;
        const inner = alternatives(source, pattern);
        source.read();
        return new Assertion(inner, named, negative);
    }
    let capture: uint32 = 0;
    if (!special || named) {
        pattern.captures += 1;
        capture = pattern.captures;
        if (named) {
            pattern.names.push({ key: source.name(), index: capture });
        }
    } else {
        source.read(); // :
    }
    const inner = alternatives(source, pattern);
    source.read();
    return new Group(inner, capture);
}

function atom(source: mut<Cursor>, pattern: mut<Pattern>): Atom {
    if (source.take(char("(").code)) {
        return group(source, pattern);
    }
    if (source.take(char("[").code)) {
        return source.set(pattern.members);
    }
    if (source.take(char(".").code)) {
        return new Dot();
    }
    if (source.peek() === char("^").code || source.peek() === char("$").code) {
        return new Boundary(source.read());
    }
    if (source.peek() === char("\\").code) {
        const start = source.at;
        source.read();
        const code = source.peek();
        if (code === char("b").code || code === char("B").code) {
            return new Boundary(source.read());
        }
        if (code === char("k").code) {
            source.read();
            source.read();
            return new Reference(source.name());
        }
        if (code >= char("1").code && code <= char("9").code) {
            let index: uint32 = 0;
            while (source.peek() >= char("0").code && source.peek() <= char("9").code) {
                index = index * 10 + source.read() - char("0").code;
            }
            return new Reference(index);
        }
        source.at = start;
    }
    return source.member(false);
}

function alternatives(source: mut<Cursor>, pattern: mut<Pattern>): uint32 {
    const first = pattern.choices.len();
    let current = first;
    pattern.choices.push(new Alternative());
    while (source.more() && source.peek() !== char(")").code) {
        if (source.take(char("|").code)) {
            const next = pattern.choices.len();
            pattern.choices[current].next = next;
            pattern.choices.push(new Alternative());
            current = next;
            continue;
        }
        const start = pattern.captures + 1;
        const item = atom(source, pattern);
        const repeat = repetition(source);
        const term = new Term(move(item), move(repeat), start, pattern.captures + 1);
        pattern.choices[current].terms.push(move(term));
    }
    return first;
}

// The pattern reader has checked both arguments before this operation.
export function translate(text: string, flags: string, codes: Slice<uint32>, options: Options): Pattern {
    let source = new Cursor(codes);
    let pattern = new Pattern(text, flags, options);
    alternatives(source, pattern);
    return move(pattern);
}
