// The native packages needed by the installed Tsonic modules of this program.
// Not here: the versions in a Pixi environment (find) or npm resolution (the shared command).
// Design: LLD 06 section 2.
import { existsSync, readFileSync } from "node:fs";
import { join as joinPath } from "node:path";
import type { Library } from "@command/project/question";
import { between } from "@command/settings/paths";
import { Installation } from "./find";

function valid(text: string, digits: boolean): boolean {
    if (text.isEmpty()) {
        return false;
    }
    let at = text.start();
    while (text.code(at) !== null) {
        const c = text.code(at) ?? 0;
        if (c < char("0").code || c > char("9").code) {
            if (digits) {
                return false;
            }
            if (!(
                (c >= char("a").code && c <= char("z").code) ||
                (c >= char("A").code && c <= char("Z").code) ||
                c === char("_").code ||
                c === char(".").code ||
                c === char("-").code
            )) {
                return false;
            }
        }
        at = text.next(at) ?? at;
    }
    return true;
}

function numeric(parts: string[]): boolean {
    for (const part of parts) {
        if (!valid(part, true)) {
            return false;
        }
    }
    return parts.len() !== 0;
}

// Compare digits without converting package versions to machine integers.
function component(left: string, right: string): int32 {
    let a = left.start();
    let b = right.start();
    while ((left.code(a) ?? 0) === char("0").code) {
        a = left.next(a) ?? a;
    }
    while ((right.code(b) ?? 0) === char("0").code) {
        b = right.next(b) ?? b;
    }
    let difference: int32 = 0;
    while (left.code(a) !== null && right.code(b) !== null) {
        const x = left.code(a) ?? 0;
        const y = right.code(b) ?? 0;
        if (difference === 0 && x !== y) {
            difference = x < y ? -1 : 1;
        }
        a = left.next(a) ?? a;
        b = right.next(b) ?? b;
    }
    return left.code(a) !== null ? 1 : right.code(b) !== null ? -1 : difference;
}

function compare(have: string[], want: string[]): int32 {
    for (let i: uint32 = 0; i < have.len() || i < want.len(); i += 1) {
        const difference = component(i < have.len() ? have[i] : "0", i < want.len() ? want[i] : "0");
        if (difference !== 0) {
            return difference;
        }
    }
    return 0;
}

function matches(installed: string, bound: string): boolean | null {
    if (bound === "*") {
        return !installed.isEmpty();
    }
    for (const op of ["==", ">=", "<=", "=", ">", "<"]) {
        const digits = between(bound, op, "");
        if (digits === null) {
            continue;
        }
        const wanted = digits.split(".");
        if (!numeric(wanted)) {
            return null;
        }
        const have = installed.split(".");
        if (!numeric(have)) {
            return false;
        }
        const order = compare(have, wanted);
        if (op === ">=") {
            return order >= 0;
        }
        if (op === "<=") {
            return order <= 0;
        }
        if (op === ">") {
            return order > 0;
        }
        if (op === "<") {
            return order < 0;
        }
        return order === 0;
    }
    return null;
}

function add(row: string, needed: mut<Map<string, string>>): boolean {
    const equals = row.find("=");
    if (equals === null) {
        return false;
    }
    const name = row.slice(row.start(), equals).trim();
    if (!valid(name, false) || name.startsWith("-")) {
        return false;
    }
    const value = row.slice(row.next(equals) ?? equals).trim();
    const version = between(value, '"', '"') ?? between(value, "'", "'");
    if (version === null) {
        return false;
    }
    let bounds = needed.get(name) ?? "";
    for (const part of version.split(",")) {
        const bound = part.trim();
        if (matches("", bound) === null) {
            return false;
        }
        if (bound !== "*" && !`,${bounds},`.contains(`,${bound},`)) {
            bounds = bounds.isEmpty() ? bound : `${bounds},${bound}`;
        }
    }
    needed.set(name, bounds);
    return true;
}

function collect(file: string, needed: mut<Map<string, string>>): string | null {
    let dependencies = false;
    let line: uint32 = 0;
    for (const raw of readFileSync(file, "utf8").split("\n")) {
        line += 1;
        const row = raw.split("#")[0].trim();
        if (row.isEmpty()) {
            continue;
        }
        if (row === "[dependencies]") {
            dependencies = true;
        } else if (!dependencies || !add(row, needed)) {
            return `Invalid native requirement in ${file}:${line}.`;
        }
    }
    return null;
}

export function requirements(libraries: Library[], installed: Installation, inputs: mut<string[]>): string | null {
    let needed = new Map<string, string>();
    for (const library of libraries) {
        const file = joinPath(library.folder, "pixi.toml");
        if (!existsSync(file)) {
            continue;
        }
        inputs.push(file);
        const problem = collect(file, needed);
        if (problem !== null) {
            return problem;
        }
    }
    let missing: string[] = [];
    for (const entry of needed) {
        const version = installed.version(entry.key);
        let satisfied = !version.isEmpty();
        if (!entry.value.isEmpty()) {
            for (const bound of entry.value.split(",")) {
                if (!(matches(version, bound) ?? false)) {
                    satisfied = false;
                }
            }
        }
        if (!satisfied) {
            missing.push(`"${entry.key}${entry.value}"`);
        }
    }
    return missing.len() === 0 ? null : `Run pixi add ${missing.join(" ")}`;
}
