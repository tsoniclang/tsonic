import { Assemblies } from "./packages/assemblies";

export function locate(set: Assemblies, name: string): uint32 | null {
    let found: uint32 | null = null;
    for (let i: uint32 = 0; i < set.rows.count; i += 1) {
        if (!set.rows[i].members.names.has(name)) { continue; }
        if (found !== null) { throw new Error("Ambiguous " + name + " in " + set.rows[found].id + " and " + set.rows[i].id); }
        found = i;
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
