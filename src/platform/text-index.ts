import { isUint32, type mut, type uint32 } from "./core.js";

export class TextIndex {
    private readonly ordinals = new Map<string, uint32>();
    private readonly limit: uint32;

    constructor(limit: uint32) {
        if (!isUint32(limit)) throw new RangeError("Invalid text index limit");
        this.limit = limit;
    }

    count(): uint32 {
        return this.ordinals.size;
    }

    lookup(key: string): uint32 | null {
        return this.ordinals.get(key) ?? null;
    }

    intern(this: mut<TextIndex>, key: string): uint32 | null {
        const found = this.lookup(key);
        if (found !== null) return found;
        const next = this.count();
        if (next === this.limit) return null;
        try {
            this.ordinals.set(key, next);
        } catch (error) {
            if (error instanceof RangeError) return null;
            throw error;
        }
        return next;
    }
}
