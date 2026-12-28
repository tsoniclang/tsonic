import { parseInt64 } from "../numbers/integer";

type ReadLimit = (path: string, optional: boolean) => string | null;

function controller(names: string): boolean {
    for (const name of names.split(",")) if (name === "memory") return true;
    return false;
}

function membership(groups: string, unified: boolean): string | null {
    for (const line of groups.split("\n")) {
        const first = line.find(":");
        if (first === null) continue;
        const names = first.next();
        if (names === null) continue;
        const second = line.find(":", names);
        if (second === null) continue;
        const after = second.next();
        if (after === null) continue;
        const set = line.slice(names, second);
        if (unified ? set.isEmpty && line.slice(line.start, first) === "0" : controller(set)) {
            return line.slice(after);
        }
    }
    return null;
}

function unescapePath(text: string): string {
    return text.replaceAll("\\040", " ").replaceAll("\\011", "\t").replaceAll("\\012", "\n").replaceAll("\\134", "\\");
}

function components(path: string): string[] | null {
    if (!path.startsWith("/")) return null;
    let result: string[] = [];
    for (const part of path.split("/")) {
        if (part === "..") return null;
        if (!part.isEmpty && part !== ".") result.add(part);
    }
    return move(result);
}

function directories(group: string, root: string, mount: string): string[] {
    const here = components(group);
    const base = components(root);
    if (here === null || base === null || here.count < base.count) return [];
    for (let i: uint32 = 0; i < base.count; i += 1) {
        if (base[i] !== here[i]) return [];
    }
    let result: string[] = [mount];
    let current = mount;
    for (let i = base.count; i < here.count; i += 1) {
        current = (current === "/" ? "" : current) + "/" + here[i];
        result.add(current);
    }
    return move(result);
}

function counter(path: string, optional: boolean, read: ReadLimit): int64 | null {
    const contents = read(path, optional);
    if (contents === null) {
        if (optional) return null;
        throw new Error("Missing memory counter " + path);
    }
    const text = contents.trim();
    if (optional && text === "max") return null;
    const value = parseInt64(text);
    if (value === null || value < 0 || text.startsWith("+") || text.startsWith("-")) {
        throw new Error("Invalid memory counter " + path);
    }
    return value;
}

function minimum(a: int64 | null, b: int64 | null): int64 | null {
    if (a === null) return b;
    if (b === null || a < b) return a;
    return b;
}

function amount(dir: string, unified: boolean, remaining: boolean, read: ReadLimit): int64 | null {
    const prefix = dir === "/" ? "/" : dir + "/";
    const hard = counter(prefix + (unified ? "memory.max" : "memory.limit_in_bytes"), true, read);
    const soft = counter(prefix + (unified ? "memory.high" : "memory.soft_limit_in_bytes"), true, read);
    const limit = minimum(hard, soft);
    if (limit === null || (!unified && limit >= 9223372036854771712)) return null;
    if (!remaining) return limit;
    const path = prefix + (unified ? "memory.current" : "memory.usage_in_bytes");
    const used = counter(path, false, read);
    if (used === null) throw new Error("Missing memory counter " + path);
    return used >= limit ? 0 : limit - used;
}

export function hierarchy(groups: string, mounts: string, remaining: boolean, read: ReadLimit): int64 | null {
    const v1 = membership(groups, false);
    const v2 = membership(groups, true);
    let bound: int64 | null = null;
    for (const line of mounts.split("\n")) {
        const separator = line.find(" - ");
        if (separator === null) continue;
        const after = separator.after(" - ");
        if (after === null) continue;
        const kind = line.slice(after).split(" ");
        if (kind.count < 3) continue;
        const unified = kind[0] === "cgroup2";
        if (!unified && (kind[0] !== "cgroup" || !controller(kind[2]))) continue;
        const group = unified ? v2 : v1;
        if (group === null) continue;
        const fields = line.slice(line.start, separator).split(" ");
        if (fields.count < 5) throw new Error("Incomplete memory controller mount");
        const root = unescapePath(fields[3]);
        const mount = unescapePath(fields[4]);
        const places = directories(group, root, mount);
        for (let i = places.count; i > 0; i -= 1) {
            bound = minimum(bound, amount(places[i - 1], unified, remaining, read));
        }
    }
    return bound;
}
