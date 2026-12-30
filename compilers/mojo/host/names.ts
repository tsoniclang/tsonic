// A number for each different text, in the order in which they come.
export class Names {
    ordinals: Map<string, uint32>;
    keys: string[];

    constructor() {
        this.ordinals = new Map<string, uint32>();
        this.keys = [];
    }
}

export function createNames(): Names {
    return new Names();
}

export function nameCount(names: Names): uint32 {
    return names.keys.len();
}

export function findName(names: Names, key: string): uint32 | null {
    return names.ordinals.get(key);
}

export function nameAt(names: Names, index: uint32): string {
    return names.keys[index];
}

export function internName(names: mut<Names>, key: string): uint32 | null {
    const prior = names.ordinals.get(key);
    if (prior !== null) {
        return prior;
    }
    const next = names.keys.len();
    names.keys.push(key);
    names.ordinals.set(key, next);
    return next;
}
