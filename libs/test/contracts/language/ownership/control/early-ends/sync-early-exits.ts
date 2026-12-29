import { Arc } from "common:arc";
import {record, notes} from "./boundary";
class Part {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Part>): void { record(this.id + 10); }
}
class Owner {
    value: Arc<Part>;
    names: string[];
    constructor(id: int32) {
        this.value = new Arc<Part>(new Part(id));
        this.names = ["one", "two"];
        record(-id);
    }
    @drop end(this: mut<Owner>): void { record(this.value.value.id); }
}

function* items(id: owned<int32>, mode: owned<int32>): Sequence<int32> {
    const retained = new Owner(id);
    try {
        yield 1;
        if (mode === 4) throw new Error("next");
        yield 2;
    } finally {
        record(20 + id);
        if (mode === 5 || (mode === 7 && id === 4)) throw new Error("close");
    }
}

function read(mode: owned<int32>): void {
    const enclosing = new Owner(1);
    rows: for (let i: int32 = 0; i < 2; i += 1) {
        for (const x of items(2, mode)) {
            const local = new Owner(3);
            if (mode === 0) break;
            if (mode === 1) return;
            if (mode === 2) throw new Error("body");
            if (mode === 3) continue rows;
            if (mode === 4) continue;
            if (mode === 5) break;
            for (const y of items(4, mode)) {
                if (x === y) break rows;
            }
        }
        record(40);
        break;
    }
}

export function run(mode: owned<int32>): int32[] {
    try { read(mode); } catch (e) {
        record(e.message === "body" ? 31 : e.message === "next" ? 32 : e.message === "close" ? 33 : 99);
    }
    return notes();
}