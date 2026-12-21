import { invalidRange, isUint32, type mut, type uint32 } from "./core.js";

class Names {
    readonly #ordinals = new Map<string, uint32>();
    readonly #keys: string[] = [];

    private constructor() {}

    static createNames(): Names {
        return new Names();
    }

    static nameCount(names: Names): uint32 {
        return names.#keys.length;
    }

    static findName(names: Names, key: string): uint32 | null {
        return names.#ordinals.get(key) ?? null;
    }

    static nameAt(names: Names, index: uint32): string {
        if (!isUint32(index) || index >= names.#keys.length) invalidRange("Unknown text ordinal");
        const key = names.#keys[index];
        if (key === undefined) throw new Error("Missing interned text");
        return key;
    }

    static internName(names: mut<Names>, key: string): uint32 | null {
        const prior = findName(names, key);
        if (prior !== null) return prior;
        const next = nameCount(names);
        if (next === 0xffff_ffff) return null;
        try {
            names.#keys.push(key);
            names.#ordinals.set(key, next);
        } catch (error) {
            if (names.#keys.length > next) names.#keys.pop();
            if (error instanceof RangeError) return null;
            throw error;
        }
        return next;
    }
}

export type { Names };
export const createNames = Names.createNames;
export const nameCount = Names.nameCount;
export const findName = Names.findName;
export const nameAt = Names.nameAt;
export const internName = Names.internName;
