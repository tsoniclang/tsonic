import {
    previous,
    code as textCode,
    Position,
    contains,
    end as textEnd,
    find,
    findLast,
    isEmpty,
    join as textJoin,
    slice,
    split,
    start as textStart,
    startsWith,
    toLowercase,
    toUppercase,
} from "common:text";
// The rules of `path.win32` of Node. Nothing here reads the file system or depends on a platform.
import { workingFolder as cwd, variable } from "../system/context";
import { ParsedPath } from "./parts";
import { extensionOf, formatted, reduced, withoutSuffix } from "./lexical";
import { matchesGlobFor } from "./glob";
import { Root, after, isSeparator, rootOf, shareOf, startsWithDrive } from "./win32root";

export { ParsedPath } from "./parts";

export function basename(path: string): string {
    return basename(path, "");
}

export function basename(path: string, suffix: string): string {
    const floor = startsWithDrive(path) ? after(path, after(path, path.textStart())) : path.textStart();
    let end = path.textEnd();
    while (end.compare(floor) !== 0 && endsWithSeparator(path, end)) {
        end = path.previous(end) ?? floor;
    }
    let start = end;
    while (start.compare(floor) !== 0 && !endsWithSeparator(path, start)) {
        start = path.previous(start) ?? floor;
    }
    return withoutSuffix(path, start, end, suffix);
}

export function dirname(path: string): string {
    if (path.isEmpty()) {
        return ".";
    }
    const second = after(path, path.textStart());
    if (second.compare(path.textEnd()) === 0) {
        return isSeparator(path.textCode(path.textStart())) ? path : ".";
    }
    // Where the root ends, if there is one, and from where separators count.
    let root: Position | null = null;
    let floor = path.textStart();
    if (isSeparator(path.textCode(path.textStart()))) {
        floor = second;
        const share = shareOf(path);
        if (share !== null) {
            if (share.end.compare(path.textEnd()) === 0) {
                return path;
            }
            floor = after(path, share.end);
        }
        root = floor;
    } else if (startsWithDrive(path)) {
        floor = after(path, second);
        if (isSeparator(path.textCode(floor))) {
            floor = after(path, floor);
        }
        root = floor;
    }
    const found = lastSeparator(path, floor) ?? root;
    if (found === null) {
        return ".";
    }
    return path.slice(path.textStart(), found);
}

export function delimiter(): string {
    return ";";
}

export function extname(path: string): string {
    return extensionOf(basename(path));
}

export function format(path: ParsedPath): string {
    return formatted(path, "\\");
}

export function isAbsolute(path: string): boolean {
    if (isSeparator(path.textCode(path.textStart()))) {
        return true;
    }
    if (!startsWithDrive(path)) {
        return false;
    }
    return isSeparator(path.textCode(after(path, after(path, path.textStart()))));
}

export function join(...parts: Slice<string>): string {
    return joinAll(parts);
}

export function matchesGlob(path: string, pattern: string): boolean {
    return matchesGlobFor(path, pattern, true);
}

export function normalize(path: string): string {
    if (path.isEmpty()) {
        return ".";
    }
    if (after(path, path.textStart()).compare(path.textEnd()) === 0) {
        return path === "/" ? "\\" : path;
    }
    let root = rootOf(path);
    if (isSeparator(path.textCode(path.textStart()))) {
        const share = shareOf(path);
        if (share !== null && share.server !== "." && share.server !== "?" && share.end.compare(path.textEnd()) === 0) {
            // Only the share: there is nothing to normalize behind it.
            return "\\\\" + share.server + "\\" + share.name + "\\";
        }
        if (share !== null && (share.server === "." || share.server === "?")) {
            root = deviceRoot(path, root);
        }
    } else if (root.device.isEmpty()) {
        const reserved = reservedRoot(path);
        if (reserved !== null) {
            root = move(reserved);
        }
    }
    let tail = root.end.compare(path.textEnd()) === 0 ? "" : cleaned(path.slice(root.end), !root.absolute);
    if (tail.isEmpty() && !root.absolute) {
        tail = ".";
    }
    if (!tail.isEmpty() && endsWithSeparator(path, path.textEnd())) {
        tail += "\\";
    }
    return guarded(path, root, tail);
}

export function parse(path: string): ParsedPath {
    if (path.isEmpty()) {
        return new ParsedPath("", "", "", "", "");
    }
    const root = rootOf(path);
    let rootEnd = root.end;
    if (
        root.device.startsWith("\\\\") &&
        root.device !== "\\\\." &&
        root.device !== "\\\\?" &&
        rootEnd.compare(path.textEnd()) !== 0 &&
        isSeparator(path.textCode(rootEnd))
    ) {
        rootEnd = after(path, rootEnd);
    }
    const rootText = path.slice(path.textStart(), rootEnd);
    let end = path.textEnd();
    while (end.compare(rootEnd) !== 0 && endsWithSeparator(path, end)) {
        end = path.previous(end) ?? rootEnd;
    }
    if (end.compare(rootEnd) === 0) {
        if (root.device.isEmpty() && !root.absolute) {
            return new ParsedPath("", "", "", "", "");
        }
        return new ParsedPath(rootText, rootText, "", "", "");
    }
    let start = end;
    while (start.compare(rootEnd) !== 0 && !endsWithSeparator(path, start)) {
        start = path.previous(start) ?? rootEnd;
    }
    const base = path.slice(start, end);
    const ext = extensionOf(base);
    let name = base;
    if (!ext.isEmpty()) {
        const dot = base.findLast(".");
        if (dot !== null) {
            name = base.slice(base.textStart(), dot);
        }
    }
    let dir = "";
    if (start.compare(rootEnd) !== 0) {
        const before = path.previous(start);
        if (before !== null) {
            dir = path.slice(path.textStart(), before);
        }
    } else if (!root.device.isEmpty() || root.absolute) {
        dir = rootText;
    }
    return new ParsedPath(rootText, dir, base, ext, name);
}

export function relative(from: string, to: string): string {
    if (from === to) {
        return "";
    }
    const source = resolve(from);
    const target = resolve(to);
    if (source.toLowercase() === target.toLowercase()) {
        return "";
    }
    const left = names(source);
    const right = names(target);
    let shared: uint32 = 0;
    while (shared < left.len() && shared < right.len() && left[shared].toLowercase() === right[shared].toLowercase()) {
        shared += 1;
    }
    if (shared === 0 && left.len() > 0 && right.len() > 0) {
        return target;
    }
    let result: string[] = [];
    for (let i: uint32 = shared; i < left.len(); i += 1) {
        result.push("..");
    }
    for (let i: uint32 = shared; i < right.len(); i += 1) {
        result.push(right[i]);
    }
    return result.textJoin("\\");
}

export function resolve(...parts: Slice<string>): string {
    if (parts.len() === 1) {
        const a = parts[0];
        // Node gives the working folder itself for these, with the separators of Windows.
        if (a.isEmpty() || a === ".") {
            const folder = cwd();
            if (isSeparator(folder.textCode(folder.textStart()))) {
                return folder.split("/").textJoin("\\");
            }
        }
    }
    return resolveAll(parts);
}

export function sep(): string {
    return "\\";
}

export function toNamespacedPath(path: string): string {
    if (path.isEmpty()) {
        return path;
    }
    const resolved = resolve(path);
    const first = resolved.textCode(resolved.textStart()) ?? 0;
    if (first === char("\\").code) {
        const second = after(resolved, resolved.textStart());
        if ((resolved.textCode(second) ?? 0) === char("\\").code) {
            const third = after(resolved, second);
            const code = resolved.textCode(third);
            if (code !== null && code !== char("?").code && code !== char(".").code) {
                return "\\\\?\\UNC\\" + resolved.slice(third);
            }
        }
    } else if (startsWithDrive(resolved)) {
        const second = after(resolved, resolved.textStart());
        const third = after(resolved, second);
        if ((resolved.textCode(third) ?? 0) === char("\\").code) {
            return "\\\\?\\" + resolved;
        }
    }
    return resolved;
}

function cleaned(path: string, above: boolean): string {
    return reduced(path.split("\\").textJoin("/"), above, false, false).split("/").textJoin("\\");
}

// "\\?\COM1:" keeps the reserved name as a part of its root.
function deviceRoot(path: string, root: Root): Root {
    const colon = path.find(":");
    if (colon === null || colon.compare(root.end) < 0) {
        return new Root(root.device, root.end, true);
    }
    const name = path.slice(root.end, after(path, colon));
    if (!isReserved(path.slice(root.end, colon))) {
        return new Root(root.device, root.end, true);
    }
    return new Root("\\\\?\\" + name, after(path, colon), true);
}

// The working folder of a drive, as the system of Windows keeps it in a variable.
function driveFolder(device: string): string {
    const folder = variable("=" + device) ?? cwd();
    const second = after(folder, folder.textStart());
    const third = after(folder, second);
    const start = folder.slice(folder.textStart(), third);
    if (start.toLowercase() !== device.toLowercase() && (folder.textCode(third) ?? 0) === char("\\").code) {
        return device + "\\";
    }
    return folder;
}

function endsWithSeparator(path: string, end: Position): boolean {
    return isSeparator(path.textCode(path.previous(end) ?? path.textStart()));
}

// Keeps a relative result from being read as a path with a drive or a device.
function guarded(path: string, root: Root, tail: string): string {
    if (!root.absolute && root.device.isEmpty() && path.contains(":")) {
        if (startsWithDrive(tail)) {
            return ".\\" + tail;
        }
        const pieces = path.split(":");
        for (let i: uint32 = 1; i < pieces.len(); i += 1) {
            const open = i + 1 === pieces.len() && pieces[i].isEmpty();
            if (open || isSeparator(pieces[i].textCode(pieces[i].textStart()))) {
                return ".\\" + tail;
            }
        }
    }
    if (isReserved(beforeColon(path))) {
        return ".\\" + root.device + tail;
    }
    return root.absolute ? root.device + "\\" + tail : root.device + tail;
}

// The text before the first ":". Without one Node takes all but the last character.
function beforeColon(path: string): string {
    const colon = path.find(":") ?? path.previous(path.textEnd()) ?? path.textStart();
    return path.slice(path.textStart(), colon);
}

function isReserved(name: string): boolean {
    const upper = name.toUppercase();
    if (upper === "CON" || upper === "PRN" || upper === "AUX" || upper === "NUL") {
        return true;
    }
    if (!upper.startsWith("COM") && !upper.startsWith("LPT")) {
        return false;
    }
    const digit = upper.slice(after(upper, after(upper, after(upper, upper.textStart()))));
    return (
        digit === "1" ||
        digit === "2" ||
        digit === "3" ||
        digit === "4" ||
        digit === "5" ||
        digit === "6" ||
        digit === "7" ||
        digit === "8" ||
        digit === "9" ||
        digit === "¹" ||
        digit === "²" ||
        digit === "³"
    );
}

function joinAll(inputs: Slice<string>): string {
    let used: string[] = [];
    for (const input of inputs) {
        if (!input.isEmpty()) {
            used.push(input);
        }
    }
    if (used.len() === 0) {
        return ".";
    }
    let joined = used.textJoin("\\");
    if (!beginsShare(used[0])) {
        joined = withOneSeparator(joined);
    }
    // Reserved names are not normalized.
    for (const part of joined.split("\\")) {
        const colon = part.find(":");
        if (colon !== null && isReserved(part.slice(part.textStart(), colon))) {
            return joined.split("/").textJoin("\\");
        }
    }
    return normalize(joined);
}

// Exactly two separators and then a name: the caller means a share of a server.
function beginsShare(path: string): boolean {
    const second = after(path, path.textStart());
    if (!isSeparator(path.textCode(path.textStart())) || !isSeparator(path.textCode(second))) {
        return false;
    }
    const third = after(path, second);
    return third.compare(path.textEnd()) !== 0 && !isSeparator(path.textCode(third));
}

function withOneSeparator(path: string): string {
    let place = path.textStart();
    let found: uint32 = 0;
    while (isSeparator(path.textCode(place))) {
        place = after(path, place);
        found += 1;
    }
    return found < 2 ? path : "\\" + path.slice(place);
}

// The separator in front of the last part, at `floor` or behind it.
function lastSeparator(path: string, floor: Position): Position | null {
    let place = path.textEnd();
    let inName = false;
    while (place.compare(floor) !== 0) {
        const before = path.previous(place) ?? floor;
        if (!isSeparator(path.textCode(before))) {
            inName = true;
        } else if (inName) {
            return before;
        }
        place = before;
    }
    return null;
}

// The parts of a resolved path.
function names(path: string): string[] {
    let found: string[] = [];
    for (const part of path.split("\\")) {
        if (!part.isEmpty()) {
            found.push(part);
        }
    }
    return move(found);
}

// "CON:x" has the reserved name as its device.
function reservedRoot(path: string): Root | null {
    const colon = path.find(":");
    if (colon === null || colon.compare(path.textStart()) === 0 || !isReserved(path.slice(path.textStart(), colon))) {
        return null;
    }
    const end = after(path, colon);
    return new Root(path.slice(path.textStart(), end), end, false);
}

function resolveAll(inputs: Slice<string>): string {
    let device = "";
    let tail = "";
    let absolute = false;
    let left = inputs.len();
    let last = false;
    while (!last) {
        let path = "";
        if (left > 0) {
            left -= 1;
            path = inputs[left];
        } else {
            path = device.isEmpty() ? cwd() : driveFolder(device);
            last = true;
        }
        if (path.isEmpty()) {
            continue;
        }
        const root = rootOf(path);
        if (!root.device.isEmpty()) {
            if (device.isEmpty()) {
                device = root.device;
            }
            // A path of another device does not apply.
            else if (root.device.toLowercase() !== device.toLowercase()) {
                continue;
            }
        }
        if (!absolute) {
            tail = path.slice(root.end) + "\\" + tail;
            absolute = root.absolute;
        }
        if (absolute && !device.isEmpty()) {
            break;
        }
    }
    const cleanedTail = cleaned(tail, !absolute);
    if (absolute) {
        return device + "\\" + cleanedTail;
    }
    const result = device + cleanedTail;
    return result.isEmpty() ? "." : result;
}
