// The data of Unicode for the engines and the letters of a target, from the Node that runs it.
import { binaryNames, categoryNames, scriptNames } from "../src/patterns/property-names.ts";

export const version = "17.0";

const points = text => Array.from(text, character => character.codePointAt(0));

// All characters. A surrogate is none.
function* characters() {
    for (let code = 0; code < 0x110000; code += 1) if (code < 0xd800 || code > 0xdfff) yield code;
}

// `[first, last]` for the characters of which `has` is true.
export function rangesOf(has) {
    const ranges = [];
    for (const code of characters()) {
        if (!has(code)) continue;
        if (ranges.at(-1)?.[1] === code - 1) ranges.at(-1)[1] = code;
        else ranges.push([code, code]);
    }
    return ranges;
}

// The same for a class of a pattern, by one search through all characters.
function rangesIn(all, set) {
    const ranges = [];
    for (const [run] of all.matchAll(new RegExp(set + "+", "gu"))) {
        const first = run.codePointAt(0), last = points(run.slice(-2)).at(-1);
        if (first < 0xd800 && last > 0xdfff) ranges.push([first, 0xd7ff], [0xe000, last]);
        else ranges.push([first, last]);
    }
    return ranges;
}

function changes(change) {
    const rows = [];
    for (const code of characters()) {
        const text = String.fromCodePoint(code), changed = change(text);
        if (changed !== text) rows.push([code, points(changed)]);
    }
    return rows;
}

// The smallest of the characters that `i` makes equal, for each one that has another one. All of them change by some mapping.
function foldings(all) {
    const candidates = all.match(/[\p{Changes_When_Casemapped}\p{Changes_When_Casefolded}]/gu), text = candidates.join(""), rows = [];
    for (const character of candidates) {
        const equal = text.match(new RegExp(character, "giu"));
        if (equal.length > 1) rows.push([character.codePointAt(0), equal[0].codePointAt(0)]);
    }
    return rows;
}

export function unicode() {
    if (process.versions.unicode !== version) throw new Error(`This Node has Unicode ${process.versions.unicode}, and the language ${version}`);
    const all = Array.from(characters(), code => String.fromCodePoint(code)).join("");
    const sets = [], known = new Map();
    const numbers = (names, pattern) => new Map(names.split(" ").map(name => {
        const ranges = rangesIn(all, pattern(name)), key = ranges.join(" ");
        if (!known.has(key)) known.set(key, sets.push(ranges) - 1);
        return [name, known.get(key)];
    }));
    return {
        whiteSpace: rangesIn(all, "\\p{White_Space}"), cased: rangesIn(all, "\\p{Cased}"), ignorable: rangesIn(all, "\\p{Case_Ignorable}"),
        upper: changes(text => text.toUpperCase()), lower: changes(text => text.toLowerCase()), folding: foldings(all),
        categories: numbers(categoryNames, name => `\\p{${name}}`), properties: numbers(binaryNames, name => `\\p{${name}}`),
        scripts: numbers(scriptNames, name => `\\p{Script=${name}}`), extensions: numbers(scriptNames, name => `\\p{Script_Extensions=${name}}`),
        sets,
    };
}
