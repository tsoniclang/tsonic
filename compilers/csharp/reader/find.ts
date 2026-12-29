import { Spellings } from "./packages/identity";
import { Assemblies, Assembly } from "./packages/assemblies";

export function locate(set: Assemblies, name: string): uint32 | null {
    let found: uint32 | null = null;
    for (let i: uint32 = 0; i < set.rows.len(); i += 1) {
        if (!set.rows[i].members.names.containsKey(name) && !set.rows[i].aliases.containsKey(name)) {
            continue;
        }
        const target = follow(set, i, name);
        if (target === null) {
            continue;
        }
        if (found !== null && found === target) {
            continue;
        }
        if (found !== null) {
            throw new Error("Ambiguous " + name + " in " + set.rows[found].id + " and " + set.rows[i].id);
        }
        found = target;
    }
    return found;
}

export function follow(set: Assemblies, start: uint32, name: string): uint32 | null {
    let at = start;
    let seen = new Set<uint32>();
    while (seen.insert(at)) {
        if (set.rows[at].members.names.containsKey(name)) {
            return at;
        }
        const next = set.rows[at].aliases.get(name);
        if (next === null) {
            return null;
        }
        let found = false;
        for (let i: uint32 = 0; i < set.rows.len(); i += 1) {
            if (set.rows[i].id !== next) {
                continue;
            }
            at = i;
            found = true;
            break;
        }
        if (!found) {
            return null;
        }
    }
    throw new Error("Circular forward of " + name);
}

export class Scope {
    readonly source: borrow<Assembly, source>;
    readonly names: borrow<Spellings, names>;
    constructor(source: Assembly, names: Spellings) {
        this.source = source;
        this.names = names;
    }
}
