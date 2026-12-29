import {
    Atom,
    Pattern,
    Member,
    Repeat,
    Assertion,
    Boundary,
    CharacterClass,
    Group,
    Predicate,
    Range,
    Reference,
    Term,
} from "./patterns/program";
import { translate as build } from "./patterns/translate";
import { PatternMistake, readFlags } from "./patterns/flags";
import { spelling } from "./patterns/reader";

import { literal, type RegExp, type Problem } from "./pattern";
type ParsedPattern = { value: RegExp; error: null };
type RejectedPattern = { value: null; error: Problem };

function verifyLiterals(): void {
    const parsed = literal("(?<π>\\p{Letter}+)\\k<π>", "ims");
    if (!is<ParsedPattern>(parsed)) {
        throw new Error("refused");
    }
    const syntax = literal("😀)", "i");
    if (!is<RejectedPattern>(syntax) || syntax.error.flags || syntax.error.offset !== 2) {
        throw new Error("place");
    }
    const flag = literal("a", "mii");
    if (
        !is<RejectedPattern>(flag) ||
        !flag.error.flags ||
        flag.error.offset !== 2 ||
        flag.error.reason !== "This flag stands twice"
    ) {
        throw new Error("flag");
    }
}

function translate(text: string, flags: string): Pattern {
    const codes = spelling(text);
    const options = readFlags(flags);
    if (is<PatternMistake>(options)) {
        throw new Error(options.reason);
    }
    return build(text, flags, codes, options);
}

function branches(): void {
    const pattern = translate("|(a|(b))+(?:c)|", "ims");
    if (!pattern.options.ignoreCase || !pattern.options.multiline || !pattern.options.dotAll) {
        throw new Error("flags");
    }
    if (pattern.captures !== 2 || pattern.choices.len() !== 7) {
        throw new Error("choices");
    }
    if (pattern.choices[0].terms.len() !== 0 || pattern.choices[6].terms.len() !== 0) {
        throw new Error("empty");
    }
    if ((pattern.choices[1].next ?? 0) !== 6 || (pattern.choices[2].next ?? 0) !== 3) {
        throw new Error("links");
    }
    const term: borrow<Term> = pattern.choices[1].terms[0];
    if (term.first !== 1 || term.limit !== 3) {
        throw new Error("capture reset");
    }
}

function assertions(): void {
    const p = translate("\\k<a>(?<\\u0061>😀)(?<=X(?!Y))\\1", "");
    const terms = p.choices[0].terms.slice(0, 4);
    switch (terms[0].atom) {
        case is<Reference>:
            if (p.group(terms[0].atom.key) !== 1) {
                throw new Error("forward lookup");
            }
        default:
            throw new Error("named reference");
    }
    switch (terms[1].atom) {
        case is<Group>:
            if (terms[1].atom.capture !== 1) {
                throw new Error("capture");
            }
        default:
            throw new Error("group");
    }
    switch (terms[2].atom) {
        case is<Assertion>:
            if (!terms[2].atom.behind || terms[2].atom.negative) {
                throw new Error("behind");
            }
        default:
            throw new Error("outer assertion");
    }
    switch (p.choices[2].terms[1].atom) {
        case is<Assertion>:
            if (p.choices[2].terms[1].atom.behind || !p.choices[2].terms[1].atom.negative) {
                throw new Error("ahead");
            }
        default:
            throw new Error("inner assertion");
    }
    switch (terms[3].atom) {
        case is<Reference>:
            if (p.group(terms[3].atom.key) !== 1) {
                throw new Error("number lookup");
            }
        default:
            throw new Error("numbered reference");
    }
}

function bounds(): void {
    const p = translate("a{000,18446744073709551616}?b{0}c{1,}d??", "");
    const terms = p.choices[0].terms.slice(0, 4);
    const a: borrow<Repeat | null> = terms[0].repeat;
    if (a === null || a.low !== "0" || (a.high ?? "") !== "18446744073709551616" || !a.lazy) {
        throw new Error("large");
    }
    const b: borrow<Repeat | null> = terms[1].repeat;
    if (b === null || b.low !== "0" || (b.high ?? "") !== "0") {
        throw new Error("zero");
    }
    const c: borrow<Repeat | null> = terms[2].repeat;
    if (c === null || c.low !== "1" || c.high !== null) {
        throw new Error("unlimited");
    }
    const d: borrow<Repeat | null> = terms[3].repeat;
    if (d === null || !d.lazy || (d.high ?? "") !== "1") {
        throw new Error("optional");
    }
}

function interval(member: Member, low: uint32, high: uint32): void {
    switch (member) {
        case is<Range>:
            if (member.low !== low || member.high !== high) {
                throw new Error("range");
            }
        default:
            throw new Error("literal");
    }
}

function characters(): void {
    const p = translate("[^a-z\\b\\D\\P{Script=Greek}\\uD83D\\uDE00\\u{D800}\\uDC00-]\\b", "");
    const item: borrow<Atom> = p.choices[0].terms[0].atom;
    switch (item) {
        case is<CharacterClass>: {
            const members = p.members.slice(item.first, item.limit);
            if (!item.negative || members.len() !== 8) {
                throw new Error("class");
            }
            interval(members[0], 97, 122);
            interval(members[1], 8, 8);
            const prop: borrow<Member> = members[3];
            switch (prop) {
                case is<Predicate>:
                    if (prop.name !== "Script=Greek" || !prop.negative) {
                        throw new Error("complement");
                    }
                default:
                    throw new Error("property");
            }
            interval(members[4], 0x1f600, 0x1f600);
            interval(members[5], 0xd800, 0xd800);
            interval(members[6], 0xdc00, 0xdc00);
            interval(members[7], 45, 45);
        }
        default:
            throw new Error("expected a class");
    }
    const boundary: borrow<Atom> = p.choices[0].terms[1].atom;
    switch (boundary) {
        case is<Boundary>:
            if (boundary.kind !== char("b").code) {
                throw new Error("word");
            }
        default:
            throw new Error("boundary");
    }
}

function names(): void {
    const p = translate("(?<\\u{1d4d0}>😀)\\k<𝓐>(?<a\\u0062>z)\\k<ab>", "");
    if (p.names.len() !== 2 || p.group("𝓐") !== 1 || p.group("ab") !== 2) {
        throw new Error("decoded names");
    }
}

function check(): boolean {
    verifyLiterals();
    branches();
    assertions();
    bounds();
    characters();
    names();
    return true;
}

const checked = comptime(check());

export function main(): void {
    if (!checked || !check()) {
        throw new Error("translation");
    }
    let text = ".";
    for (let depth: uint32 = 0; depth < 256; depth += 1) {
        text = "(" + text + ")";
    }
    const nested = translate(text, "");
    if (nested.captures !== 256 || nested.choices.len() !== 257) {
        throw new Error("depth");
    }
}
