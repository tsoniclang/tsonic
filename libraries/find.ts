import { Assemblies } from "./packages/assemblies";

export function locate(set: Assemblies, name: string): uint32 | null {
    let found: uint32 | null = null;
    for (let i: uint32 = 0; i < set.rows.count; i += 1) {
        if (!set.rows[i].members.names.has(name) && !set.rows[i].aliases.has(name)) { continue; }
        const target = follow(set, i, name);
        if (target === null) { continue; }
        if (found !== null && found === target) { continue; }
        if (found !== null) { throw new Error("Ambiguous " + name + " in " + set.rows[found].id + " and " + set.rows[i].id); }
        found = target;
    }
    return found;
}

export function follow(set: Assemblies, start: uint32, name: string): uint32 | null {
    let at = start;
    let seen = new Set<uint32>();
    while (seen.add(at)) {
        if (set.rows[at].members.names.has(name)) { return at; }
        const next = set.rows[at].aliases.get(name);
        if (next === null) { return null; }
        let found = false;
        for (let i: uint32 = 0; i < set.rows.count; i += 1) {
            if (set.rows[i].id !== next) { continue; }
            at = i;
            found = true;
            break;
        }
        if (!found) { return null; }
    }
    throw new Error("Circular forward of " + name);
}

export function resolve(set: Assemblies, request: string): string {
    let match = "";
    let overload = "";
    for (const source of set.rows) {
        for (const path of source.members.paths) {
            const parts = path.split("\u0060");
            // A nested type such as List`1_Enumerator is not another arity of List.
            if (parts.count > 1 && (parts.count !== 2 || uint32.parse(parts[1]) === null)) {
                if (path === request) match = path;
                continue;
            }
            if (parts.count === 2 && parts[0] + "_" + parts[1] === request) { overload = path; }
            if (parts[0] !== request) { continue; }
            if (match.isEmpty || path === request) { match = path; }
            else if (match !== request && match !== path) { match = "ambiguous"; }
        }
    }
    if (!overload.isEmpty && !match.isEmpty) { throw new Error("Projected spelling collides for " + request); }
    if (match === "ambiguous") { throw new Error("Select an arity for " + request); }
    return match.isEmpty ? (overload.isEmpty ? request : overload) : match;
}
