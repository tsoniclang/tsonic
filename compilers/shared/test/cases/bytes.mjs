// The compiler of this repository on a platform whose texts have units of UTF-8, as that of Mojo has.
import { cp, mkdir, mkdtemp, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// The functions of `platform/strings`, and the length of a source.
const platform = `
import { chooseLeft, isLeft, leftValue } from "./platform/choice.js";
import { decodeSource as decode } from "./node.mjs";
export * from "./node.mjs";

const known = new Map();

// By an offset in bytes the one in the text of Node, or -1 inside of a character. Null if both are the same.
function placesOf(text) {
    let places = known.get(text);
    if (places !== undefined) return places;
    places = null;
    if (/[^\\0-\\x7f]/.test(text)) {
        places = [];
        let offset = 0;
        for (const character of text) {
            places.push(offset, ...new Array(Buffer.byteLength(character) - 1).fill(-1));
            offset += character.length;
        }
        places.push(offset);
    }
    known.set(text, places);
    return places;
}

const inner = (text, offset) => { const places = placesOf(text); return places === null ? offset : places[offset] ?? -1; };
const outer = (text, offset) => Buffer.byteLength(text.slice(0, offset));
const bytes = text => Buffer.from(text);

export function unitLength(text) { const places = placesOf(text); return places === null ? text.length : places.length - 1; }

// How often somebody looked at a character.
export const looks = { count: 0 };

export function scalarAt(text, offset) {
    looks.count += 1;
    const place = inner(text, offset);
    const scalar = place < 0 ? undefined : text.codePointAt(place);
    return scalar === undefined || (scalar >= 0xdc00 && scalar <= 0xdfff) ? null : scalar;
}

export function sliceUnits(text, start, end) {
    const first = inner(text, start), last = inner(text, end);
    return first < 0 || last < first || last > text.length ? null : text.slice(first, last);
}

export function startsAt(text, start, expected) { return bytes(text).subarray(start, start + unitLength(expected)).equals(bytes(expected)); }

export function findUnits(text, part, start) {
    if (part === "") return null;
    const found = bytes(text).indexOf(bytes(part), start);
    return found < 0 ? null : found;
}

export function lastUnits(text, part) {
    const found = part === "" ? -1 : text.lastIndexOf(part);
    return found < 0 ? null : outer(text, found);
}

export function decodeSource(content, limit) {
    const decoded = decode(content, limit);
    if (!isLeft(decoded)) return decoded;
    const source = leftValue(decoded);
    return chooseLeft({ ...source, length: unitLength(source.text) });
}
`;

// The compiler, and how often it has looked at a character.
export async function inBytes(entry = import.meta.resolve("@tsonic/host")) {
    const temp = resolve(".temp");
    await mkdir(temp, { recursive: true });
    const folder = await mkdtemp(join(temp, "bytes-")),
        compiler = join(folder, "compiler");
    await cp(fileURLToPath(new URL("./", entry)), folder, { recursive: true });
    await rename(join(compiler, "platform.mjs"), join(compiler, "node.mjs"));
    await writeFile(join(compiler, "platform.mjs"), platform, { flag: "wx" });
    const { looks } = await import(pathToFileURL(join(compiler, "platform.mjs")));
    return { api: await import(pathToFileURL(join(folder, "index.js"))), looks };
}
