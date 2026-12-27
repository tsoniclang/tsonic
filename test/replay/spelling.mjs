// The text of a source of 0.2.0 as the language is written now. What follows a changed part keeps its position where the new text is not longer.
import { failureTexts } from "../support/failure-texts.mjs";

const close = { "<": ">", "(": ")", "[": "]", "{": "}" };

// The position after the bracket that belongs to the one at `start`.
function after(text, start) {
    const open = [];
    for (let at = start; at < text.length; at += 1) {
        if (close[text[at]] !== undefined) open.push(close[text[at]]);
        else if (text[at] === open.at(-1) && open.pop() && open.length === 0) return at + 1;
    }
    throw new Error("A bracket is not closed: " + text.slice(start, start + 40));
}

// `T, N` in its two parts.
function halves(text) {
    let depth = 0, comma = -1;
    for (let at = 0; at < text.length; at += 1) {
        if ("<([".includes(text[at])) depth += 1;
        else if (">)]".includes(text[at])) depth -= 1;
        else if (text[at] === "," && depth === 0) comma = at;
    }
    return [text.slice(0, comma).trim(), text.slice(comma + 1).trim()];
}

// The outer length stands first: FixedArray<FixedArray<int32, 3>, 2> is int32[2][3].
function typeOf(text) {
    const [element, length] = halves(text);
    if (!element.startsWith("FixedArray<") || after(element, 10) !== element.length) {
        const own = arrays(element);
        return (own.includes("|") && !own.endsWith(">") ? "(" + own + ")" : own) + "[" + length + "]";
    }
    const inner = typeOf(element.slice(11, -1)), base = inner.match(/^(.*?)((?:\[[^\]]*\])+)$/s);
    return base[1] + "[" + length + "]" + base[2];
}

const padded = (text, length) => text.padEnd(length);

function arrays(text) {
    const found = /(?:\b(const|let) (\w+) = )?(new )?\bFixedArray</.exec(text);
    if (found === null) return text;
    const [whole, word, name, made] = found, start = found.index + whole.length - 1, end = after(text, start);
    const type = typeOf(text.slice(start + 1, end - 1)), before = text.slice(0, found.index);
    if (made === undefined) return before + padded(type, end - found.index) + arrays(text.slice(end));
    const last = after(text, end), items = text.slice(end + 1, last - 1);
    const value = items.trim() === "" ? "new " + type + "()" : "[" + arrays(items) + "]";
    const known = word === undefined ? "" : word + " " + name + (value[0] === "[" ? ": " + type : "") + " = ";
    return before + padded(known + value, last - found.index) + arrays(text.slice(last));
}

export function respelled(text) {
    const free = text.replace(/import (?:type )?\{[^}]*\} from "tsonic\/(?:core|collections|resources)";/g, found => " ".repeat(found.length));
    return arrays(free).replace(/\bFin([.<])/g, "Index$1");
}

// The language has a text for each failure.
const failures = await failureTexts();

// A script that uses the output: arrays are ordinary, and the message of an error is a text.
export function respelledScript(text) {
    return text.replace(/new (?:Int|Uint|Float)\d+Array\((\[[^\]]*\])\)(?!\.buffer)/g, "$1")
        .replace(/new (?:Int|Uint|Float)\d+Array\((\d+)\)/g, "new Array($1).fill(0)")
        .replace(/\b(?:Int|Uint|Float)\d+Array\.from\(/g, "Array.from(")
        .replace('manifest.json", import.meta.url), "utf8")).entries', 'manifest.json", import.meta.url), "utf8")).exports')
        .replace("assert.ok(e instanceof RangeError);", "assert.ok(e instanceof Error && e.name === 'Error');")
        .replace(".message, category)", ".message, (" + JSON.stringify(failures) + ")[category])");
}
