export class Engine {
    #plain;
    #groups;

    constructor(pattern, flags) {
        this.#plain = new RegExp(pattern, flags + "u");
        this.#groups = new RegExp(pattern, flags + "ugd");
    }

    test(text) { return this.#plain.test(text); }

    search(text, from) {
        this.#groups.lastIndex = from;
        try {
            const match = this.#groups.exec(text);
            if (match === null) return null;
            const pairs = [];
            for (const span of match.indices) {
                if (span === undefined) pairs.push(-1n, -1n);
                else pairs.push(BigInt(span[0]), BigInt(span[1]));
            }
            return pairs;
        } finally {
            this.#groups.lastIndex = 0;
        }
    }
}

// A delimiter outside the flag alphabet keeps the two parts unambiguous.
const entries = new Map();

function literal(pattern, flags) {
    const key = flags + ":" + pattern;
    const present = entries.get(key);
    if (present !== undefined) return present;
    const engine = new Engine(pattern, flags);
    if (entries.size === 256) entries.delete(entries.keys().next().value);
    entries.set(key, engine);
    return engine;
}

export function test(pattern, flags, text) {
    return literal(pattern, flags).test(text);
}

export function search(pattern, flags, text, from) {
    return literal(pattern, flags).search(text, from);
}
