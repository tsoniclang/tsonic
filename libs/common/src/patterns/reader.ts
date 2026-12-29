import { Copy } from "lang:capabilities";
import { width16 } from "../text/utf16";
import { decimal, identifierPart, identifierStart, loneProperty, propertyValue } from "./properties";
import { PatternMistake } from "./flags";

// The grammar indexes the original spelling. Store a hole for the second
// UTF-16 unit so every cursor and reported offset has the unit of part 1.
export function spelling(text: string): uint32[] {
    let result: uint32[] = [];
    for (const c of text) {
        result.push(c.code);
        if (c.code > 0xffff) {
            result.push(0x110000);
        }
    }
    return move(result);
}

export function scalarAt(text: Slice<uint32>, at: uint32): uint32 | null {
    if (at >= text.len() || text[at] === 0x110000) {
        return null;
    }
    return text[at];
}

function hasScalar(text: Slice<uint32>, at: uint32, code: uint32): boolean {
    return at < text.len() && text[at] === code;
}

function digit(scalar: uint32 | null): uint32 | null {
    if (scalar === null) {
        return null;
    }
    if (scalar >= 0x30 && scalar <= 0x39) {
        return scalar - 0x30;
    }
    if (scalar >= 0x41 && scalar <= 0x46) {
        return scalar - 0x41 + 10;
    }
    if (scalar >= 0x61 && scalar <= 0x66) {
        return scalar - 0x61 + 10;
    }
    return null;
}

const mostGroups: uint32 = 32767;
const mostNested: uint32 = 256;

// `\2` or `\k<name>`. A group can come behind it, so it is checked at the end.
class Reference implements Copy {
    readonly number: uint32;
    // Null if the group is meant by its number.
    readonly name: string | null;
    readonly start: uint32;
    readonly end: uint32;

    constructor(number: uint32, name: string | null, start: uint32, end: uint32) {
        this.number = number;
        this.name = name;
        this.start = start;
        this.end = end;
    }
}

// The characters with a meaning of their own.
function syntactic(scalar: uint32): boolean {
    return (
        scalar === 0x5e ||
        scalar === 0x24 ||
        scalar === 0x5c ||
        scalar === 0x2e ||
        scalar === 0x2a ||
        scalar === 0x2b ||
        scalar === 0x3f ||
        scalar === 0x28 ||
        scalar === 0x29 ||
        scalar === 0x5b ||
        scalar === 0x5d ||
        scalar === 0x7b ||
        scalar === 0x7d ||
        scalar === 0x7c
    );
}

// `\n` and the like.
function control(scalar: uint32): uint32 | null {
    if (scalar === 0x74) {
        return 9;
    }
    if (scalar === 0x6e) {
        return 10;
    }
    if (scalar === 0x76) {
        return 11;
    }
    if (scalar === 0x66) {
        return 12;
    }
    return scalar === 0x72 ? 13 : null;
}

function letter(scalar: uint32 | null): boolean {
    return scalar !== null && ((scalar >= 0x41 && scalar <= 0x5a) || (scalar >= 0x61 && scalar <= 0x7a));
}

// The grammar of ECMA-262, 15th edition, section 22.2.1, with the flag `u` and without annex B.
class PatternReader {
    private readonly text: borrow<Slice<uint32>, text>;
    private at: uint32;
    // Whether the part in front of this place can be repeated.
    private repeatable: boolean;
    private groups: uint32;
    // Where each open group begins.
    private open: uint32[];
    private names: string[];
    private references: Reference[];
    private mistake: PatternMistake | null;

    constructor(text: Slice<uint32>) {
        this.text = text;
        this.at = 0;
        this.repeatable = false;
        this.groups = 0;
        this.open = [];
        this.names = [];
        this.references = [];
        this.mistake = null;
    }

    // Only the first mistake counts.
    private fail(this: mut<PatternReader>, start: uint32, reason: string): boolean {
        if (this.mistake === null) {
            this.mistake = new PatternMistake(start, this.at, reason);
        }
        return false;
    }

    private peek(): uint32 | null {
        return scalarAt(this.text, this.at);
    }

    private next(this: mut<PatternReader>): uint32 | null {
        const scalar = scalarAt(this.text, this.at);
        if (scalar !== null) {
            this.at += width16(scalar);
        }
        return scalar;
    }

    private take(this: mut<PatternReader>, scalar: uint32): boolean {
        if (!hasScalar(this.text, this.at, scalar)) {
            return false;
        }
        this.at += 1;
        return true;
    }

    read(this: mut<PatternReader>): PatternMistake | null {
        while (true) {
            const start = this.at;
            const scalar = this.next();
            if (scalar === null) {
                break;
            }
            if (!this.part(start, scalar)) {
                return this.mistake;
            }
        }
        const open = this.open.len();
        if (open !== 0) {
            const start = this.open[open - 1];
            return new PatternMistake(start, start + 1, "This group has no end");
        }
        this.resolve();
        return this.mistake;
    }

    private part(this: mut<PatternReader>, start: uint32, scalar: uint32): boolean {
        if (scalar === 0x5c) {
            return this.escape(start);
        }
        if (scalar === 0x5b) {
            return this.set(start);
        }
        if (scalar === 0x28) {
            return this.group(start);
        }
        if (scalar === 0x29) {
            return this.close(start);
        }
        if (scalar === 0x2a || scalar === 0x2b || scalar === 0x3f || scalar === 0x7b) {
            return this.repeat(start, scalar);
        }
        if (scalar === 0x5d || scalar === 0x7d) {
            return this.fail(start, "A closing bracket that opens nothing needs a backslash");
        }
        this.repeatable = scalar !== 0x7c && scalar !== 0x5e && scalar !== 0x24;
        return true;
    }

    private repeat(this: mut<PatternReader>, start: uint32, scalar: uint32): boolean {
        if (!this.repeatable) {
            return this.fail(start, "There is nothing in front of this that can be repeated");
        }
        if (scalar === 0x7b && !this.bounds(start)) {
            return false;
        }
        this.take(0x3f);
        this.repeatable = false;
        return true;
    }

    // `{2}`, `{2,}` or `{2,5}`. The numbers can have any length.
    private bounds(this: mut<PatternReader>, start: uint32): boolean {
        const least = this.at;
        this.digits();
        const middle = this.at;
        let ordered = true;
        if (middle !== least && this.take(0x2c)) {
            const most = this.at;
            this.digits();
            ordered = most === this.at || this.ascending(least, middle, most);
        }
        if (middle === least || !this.take(0x7d)) {
            return this.fail(start, "A repetition is written {2}, {2,} or {2,5}");
        }
        return ordered || this.fail(start, "The smaller number comes first");
    }

    private digits(this: mut<PatternReader>): void {
        while (decimal(this.peek())) {
            this.at += 1;
        }
    }

    // Whether the number up to `middle` is not greater than the one from `most` up to this place.
    private ascending(least: uint32, middle: uint32, most: uint32): boolean {
        const low = this.significant(least, middle);
        const high = this.significant(most, this.at);
        const width = middle - low;
        if (width !== this.at - high) {
            return width < this.at - high;
        }
        for (let index: uint32 = 0; index < width; index += 1) {
            const left = scalarAt(this.text, low + index) ?? 0;
            const right = scalarAt(this.text, high + index) ?? 0;
            if (left !== right) {
                return left < right;
            }
        }
        return true;
    }

    // Behind the zeros in front.
    private significant(start: uint32, end: uint32): uint32 {
        let first = start;
        while (first < end && hasScalar(this.text, first, 0x30)) {
            first += 1;
        }
        return first;
    }

    private group(this: mut<PatternReader>, start: uint32): boolean {
        if (this.open.len() === mostNested) {
            return this.fail(start, "Groups are nested more than 256 deep");
        }
        this.repeatable = false;
        this.open.push(start);
        if (!this.take(0x3f)) {
            return this.numbered(start);
        }
        if (this.take(0x3a) || this.take(0x3d) || this.take(0x21)) {
            return true;
        }
        if (!this.take(0x3c)) {
            this.next();
            return this.fail(start, "A group begins with (, (?:, (?=, (?!, (?<=, (?<! or (?<name>");
        }
        if (this.take(0x3d) || this.take(0x21)) {
            return true;
        }
        const first = this.at;
        const name = this.name(first);
        if (name === null) {
            return false;
        }
        if (this.named(name)) {
            return this.fail(first, "Another group has this name");
        }
        if (!this.numbered(start)) {
            return false;
        }
        this.names.push(name);
        return true;
    }

    private named(name: string): boolean {
        for (const entry of this.names) {
            if (entry === name) {
                return true;
            }
        }
        return false;
    }

    private numbered(this: mut<PatternReader>, start: uint32): boolean {
        if (this.groups === mostGroups) {
            return this.fail(start, "The pattern has more than 32767 groups");
        }
        this.groups += 1;
        return true;
    }

    private close(this: mut<PatternReader>, start: uint32): boolean {
        const first = this.open.pop();
        if (first === null) {
            return this.fail(start, "A closing bracket that opens nothing needs a backslash");
        }
        this.repeatable = !this.looks(first);
        return true;
    }

    // Whether the group only looks ahead or behind.
    private looks(start: uint32): boolean {
        if (!hasScalar(this.text, start + 1, 0x3f)) {
            return false;
        }
        const mark = hasScalar(this.text, start + 2, 0x3c) ? start + 3 : start + 2;
        return hasScalar(this.text, mark, 0x3d) || hasScalar(this.text, mark, 0x21);
    }

    // The name up to the `>`, without escapes. The `<` has been read.
    private name(this: mut<PatternReader>, first: uint32): string | null {
        let output = "";
        let begins = true;
        while (true) {
            const start = this.at;
            const scalar = this.next();
            if (scalar !== null && scalar === 0x3e && !begins) {
                return output;
            }
            const value = scalar !== null && scalar === 0x5c && this.take(0x75) ? this.unicode(start) : scalar;
            if (this.mistake !== null) {
                return null;
            }
            if (value === null || !(begins ? identifierStart(value) : identifierPart(value))) {
                this.fail(first, "This is no name of a group");
                return null;
            }
            output += `${char(value)}`;
            begins = false;
        }
    }

    // Behind a backslash outside of a set.
    private escape(this: mut<PatternReader>, start: uint32): boolean {
        const scalar = this.next();
        if (scalar === null) {
            return this.fail(start, "Nothing follows the backslash");
        }
        this.repeatable = scalar !== 0x62 && scalar !== 0x42;
        if (!this.repeatable) {
            return true;
        }
        if (decimal(scalar) && scalar !== 0x30) {
            return this.back(start);
        }
        if (scalar === 0x6b) {
            const name = this.take(0x3c) ? this.name(start + 3) : null;
            if (name === null) {
                return this.fail(start, "A group is named by \\k<name>");
            }
            this.references.push(new Reference(0, name, start, this.at));
            return true;
        }
        if (this.several(start, scalar)) {
            return this.mistake === null;
        }
        return this.character(start, scalar) !== null;
    }

    // `\12` always means group 12. The first digit has been read.
    private back(this: mut<PatternReader>, start: uint32): boolean {
        this.at = start + 1;
        let number: uint32 = 0;
        while (true) {
            const next = this.peek();
            if (next === null || !decimal(next)) {
                break;
            }
            this.at += 1;
            if (number <= mostGroups) {
                number = number * 10 + (next - 0x30);
            }
        }
        this.references.push(new Reference(number, null, start, this.at));
        return true;
    }

    private resolve(this: mut<PatternReader>): void {
        for (let index: uint32 = 0; index < this.references.len(); index += 1) {
            const reference = this.references[index];
            const name = reference.name;
            if (name === null ? reference.number <= this.groups : this.named(name)) {
                continue;
            }
            this.mistake = new PatternMistake(reference.start, reference.end, "The pattern has no such group");
            return;
        }
    }

    // Whether the escape stands for several characters, as `\d` and `\p{L}` do.
    private several(this: mut<PatternReader>, start: uint32, scalar: uint32): boolean {
        if (
            scalar === 0x64 ||
            scalar === 0x44 ||
            scalar === 0x73 ||
            scalar === 0x53 ||
            scalar === 0x77 ||
            scalar === 0x57
        ) {
            return true;
        }
        if (scalar !== 0x70 && scalar !== 0x50) {
            return false;
        }
        const name = this.take(0x7b) ? this.word() : null;
        const value = name !== null && this.take(0x3d) ? this.word() : null;
        const known = name !== null && (value === null ? loneProperty(name) : propertyValue(name, value));
        if (!this.take(0x7d) || !known) {
            this.fail(start, "ECMAScript 2024 has no such property of characters");
        }
        return true;
    }

    // Letters, digits and `_`.
    private word(this: mut<PatternReader>): string {
        let result = "";
        while (true) {
            const next = this.peek();
            if (next === null || (!letter(next) && !decimal(next) && next !== 0x5f)) {
                return result;
            }
            result += `${char(next)}`;
            this.at += 1;
        }
    }

    // An escape for one character. Null after a mistake.
    private character(this: mut<PatternReader>, start: uint32, scalar: uint32): uint32 | null {
        const known = control(scalar);
        if (known !== null) {
            return known;
        }
        if (scalar === 0x63 && letter(this.peek())) {
            const next = this.next() ?? 0;
            return next % 32;
        }
        if (scalar === 0x30 && !decimal(this.peek())) {
            return 0;
        }
        if (scalar === 0x78) {
            return this.hexadecimal(start, 2);
        }
        if (scalar === 0x75) {
            return this.unicode(start);
        }
        if (syntactic(scalar) || scalar === 0x2f) {
            return scalar;
        }
        this.fail(start, "Patterns have no such escape");
        return null;
    }

    private hexadecimal(this: mut<PatternReader>, start: uint32, count: uint32): uint32 | null {
        let value: uint32 = 0;
        for (let index: uint32 = 0; index < count; index += 1) {
            const part = digit(this.peek());
            if (part === null) {
                this.fail(start, "This escape needs more hexadecimal digits");
                return null;
            }
            this.at += 1;
            value = value * 16 + part;
        }
        return value;
    }

    // Behind `\u`. Two escapes for the halves of one character are that character.
    private unicode(this: mut<PatternReader>, start: uint32): uint32 | null {
        if (this.take(0x7b)) {
            return this.braced(start);
        }
        const high = this.hexadecimal(start, 4);
        if (high === null || high < 0xd800 || high > 0xdbff) {
            return high;
        }
        const low = this.lowHalf();
        return low === null ? high : 0x10000 + (high - 0xd800) * 1024 + (low - 0xdc00);
    }

    private braced(this: mut<PatternReader>, start: uint32): uint32 | null {
        const first = this.at;
        let value: uint32 = 0;
        while (true) {
            const part = digit(this.peek());
            if (part === null) {
                break;
            }
            this.at += 1;
            if (value <= 0x10ffff) {
                value = value * 16 + part;
            }
        }
        if (this.at !== first && value <= 0x10ffff && this.take(0x7d)) {
            return value;
        }
        this.fail(start, "\\u{…} needs a number up to 10FFFF");
        return null;
    }

    // Reads on only if the other half follows.
    private lowHalf(this: mut<PatternReader>): uint32 | null {
        if (!hasScalar(this.text, this.at, 0x5c) || !hasScalar(this.text, this.at + 1, 0x75)) {
            return null;
        }
        let value: uint32 = 0;
        for (let index: uint32 = 2; index < 6; index += 1) {
            const part = digit(scalarAt(this.text, this.at + index));
            if (part === null) {
                return null;
            }
            value = value * 16 + part;
        }
        if (value < 0xdc00 || value > 0xdfff) {
            return null;
        }
        this.at += 6;
        return value;
    }

    private set(this: mut<PatternReader>, start: uint32): boolean {
        this.take(0x5e);
        while (true) {
            const first = this.at;
            const scalar = this.next();
            if (scalar === null) {
                this.mistake = new PatternMistake(start, start + 1, "This set has no end");
                return false;
            }
            if (scalar === 0x5d) {
                this.repeatable = true;
                return true;
            }
            const low = this.member(first, scalar);
            if (this.mistake !== null) {
                return false;
            }
            // A `-` at the end is a character.
            if (!hasScalar(this.text, this.at, 0x2d) || hasScalar(this.text, this.at + 1, 0x5d)) {
                continue;
            }
            this.at += 1;
            const second = this.at;
            const last = this.next();
            if (last === null) {
                continue;
            }
            const high = this.member(second, last);
            if (this.mistake !== null) {
                return false;
            }
            if (low === null || high === null) {
                return this.fail(first, "A range goes from one character to another one");
            }
            if (low > high) {
                return this.fail(first, "The smaller character of a range comes first");
            }
        }
    }

    // One member of a set. Null after a mistake, and if it stands for several characters.
    private member(this: mut<PatternReader>, start: uint32, first: uint32): uint32 | null {
        if (first !== 0x5c) {
            return first;
        }
        const scalar = this.next();
        if (scalar === null) {
            this.fail(start, "Nothing follows the backslash");
            return null;
        }
        if (scalar === 0x62) {
            return 8;
        }
        if (scalar === 0x2d) {
            return scalar;
        }
        return this.several(start, scalar) ? null : this.character(start, scalar);
    }
}

// Null if the pattern is right.
export function readPattern(text: Slice<uint32>): PatternMistake | null {
    let reader = new PatternReader(text);
    return reader.read();
}
