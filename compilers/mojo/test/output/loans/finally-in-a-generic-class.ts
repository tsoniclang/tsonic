// Methods with finally blocks have one definition for all applications.
// once: put, last, rest, clear
class Rows<V> {
    private data: V[];
    used: uint32;
    constructor() {
        this.data = [];
        this.used = 0;
    }
    put(this: mut<Rows<V>>, value: owned<V>): void {
        this.data.push(move(value));
        this.used += 1;
    }
    private last(this: mut<Rows<V>>): void {
        this.used -= 1;
        if (this.used === 100) {
            throw new Error("last");
        }
    }
    private rest(this: mut<Rows<V>>, slots: uint32): void {
        if (slots === 0 || this.used === 0) {
            return;
        }
        if (slots === 1) {
            this.last();
            return;
        }
        const half = slots / 2;
        try {
            this.rest(half);
        } finally {
            this.rest(slots - half);
        }
    }
    clear(this: mut<Rows<V>>): void {
        try {
            while (this.used > 2) {
                this.last();
            }
        } finally {
            try {
                if (this.used !== 0) {
                    this.rest(this.used);
                }
            } finally {
                this.used = 0;
            }
        }
    }
}
class First {
    readonly n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Second {
    readonly text: string;
    constructor(text: string) {
        this.text = text;
    }
}
export function main(): void {
    let first = new Rows<First>();
    let second = new Rows<Second>();
    for (let i: int32 = 0; i < 5; i += 1) {
        first.put(new First(i));
        second.put(new Second("x"));
    }
    first.clear();
    second.clear();
    if (first.used + second.used !== 0) {
        throw new Error("rows");
    }
}
