import { Document } from "./document";
import { Members } from "./members";
import { qualified } from "./identity";

// HasCustomAttribute tags for method, field, type, parameter, module and assembly.
export class Attributes {
    private records: Map<string, uint32>;
    constructor(doc: Document, members: Members) {
        this.records = new Map<string, uint32>();
        for (let i: uint32 = 1; i <= doc.count(12); i += 1) {
            const parent = doc.get(12, i, 0);
            const ctor = doc.get(12, i, 1);
            let name = "";
            if ((ctor & 7) === 2) {
                const owner = members.parents.get(ctor >> 3);
                if (owner !== null) {
                    name = qualified(doc, 2, owner);
                }
            } else if ((ctor & 7) === 3) {
                const owner = doc.get(10, ctor >> 3, 0);
                if ((owner & 7) === 1) {
                    name = qualified(doc, 1, owner >> 3);
                }
                if ((owner & 7) === 0) {
                    name = qualified(doc, 2, owner >> 3);
                }
            }
            if (!name.isEmpty()) {
                this.records.set(`${parent}:${name}`, doc.get(12, i, 2));
            }
        }
    }

    index(parent: uint32, name: string): uint32 {
        return this.records.get(`${parent}:${name}`) ?? 0;
    }
    has(parent: uint32, name: string): boolean {
        return this.records.containsKey(`${parent}:${name}`);
    }
    memorySafetyV2(doc: Document): boolean {
        // HasCustomAttribute encodes Module row 1 as (1 << 5) | 7.
        const index = this.index(39, "System.Runtime.CompilerServices.MemorySafetyRulesAttribute");
        if (index === 0) {
            return false;
        }
        const blob = doc.blob(index);
        return (
            blob.end - blob.at === 8 &&
            blob.bytes.word(blob.at) === 1 &&
            blob.bytes.long(blob.at + 2) === 2 &&
            blob.bytes.word(blob.at + 6) === 0
        );
    }

    context(doc: Document, parent: uint32): uint32 {
        const index = this.records.get(`${parent}:System.Runtime.CompilerServices.NullableContextAttribute`);
        if (index === null) {
            return 3;
        }
        let flags = new Nulls(3);
        flags.read(doc, index);
        return flags.next();
    }
}

export class Usage {
    sites: uint32;
    repeatable: boolean;
    constructor(doc: Document, index: uint32) {
        this.sites = 32767;
        this.repeatable = false;
        if (index === 0) {
            return;
        }
        let cursor = doc.blob(index);
        if (cursor.take() !== 1 || cursor.take() !== 0) {
            throw new Error("Invalid attribute usage");
        }
        this.sites = cursor.bytes.long(cursor.at);
        cursor.at += 4;
        const count = cursor.take() + 256 * cursor.take();
        for (let i: uint32 = 0; i < count; i += 1) {
            if (cursor.take() !== 84 || cursor.take() !== 2) {
                throw new Error("Invalid attribute usage option");
            }
            const length = cursor.number();
            let name = "";
            for (let j: uint32 = 0; j < length; j += 1) {
                name += fromCode(cursor.take()) ?? "";
            }
            const value = cursor.take();
            if (value > 1) {
                throw new Error("Invalid attribute usage flag");
            }
            if (name === "AllowMultiple") {
                this.repeatable = value === 1;
            } else if (name !== "Inherited") {
                throw new Error("Unknown attribute usage option");
            }
        }
        if (cursor.at !== cursor.end) {
            throw new Error("Trailing attribute usage");
        }
    }
}

// NullableAttribute uses either one byte for the whole signature or a
// preorder vector. Non-generic value types occupy no position in it.
export class Nulls {
    private values: uint32[];
    private at: uint32;
    private fallback: uint32;

    constructor(context: uint32) {
        this.values = [];
        this.at = 0;
        this.fallback = context;
    }

    read(this: mut<Nulls>, doc: Document, index: uint32): void {
        if (index === 0) {
            return;
        }
        let blob = doc.blob(index);
        if (blob.take() !== 1 || blob.take() !== 0) {
            throw new Error("Invalid nullable attribute");
        }
        if (blob.end - blob.at === 3) {
            this.fallback = blob.take();
            if (this.fallback > 2) {
                throw new Error("Invalid nullability");
            }
        } else {
            if (blob.end - blob.at < 6) {
                throw new Error("Short nullable attribute");
            }
            const count = blob.bytes.long(blob.at);
            blob.at += 4;
            if (blob.end - blob.at !== count + 2) {
                throw new Error("Invalid nullable vector");
            }
            for (let i: uint32 = 0; i < count; i += 1) {
                const value = blob.take();
                if (value > 2) {
                    throw new Error("Invalid nullability");
                }
                this.values.push(value);
            }
        }
        if (blob.take() !== 0 || blob.take() !== 0) {
            throw new Error("Unexpected nullable options");
        }
    }

    next(this: mut<Nulls>): uint32 {
        if (this.values.len() === 0) {
            return this.fallback;
        }
        if (this.at >= this.values.len()) {
            throw new Error("Missing nested nullability");
        }
        const tag = this.values[this.at];
        this.at += 1;
        return tag;
    }
}
