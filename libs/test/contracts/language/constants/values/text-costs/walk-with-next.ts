import { next as textNext, start } from "common:text";
function long(): string {
    let s = "x";
    for (let i: int32 = 0; i < 15; i += 1) s = s + s;
    return s;
}
function f(): uint32 {
    const s = long();
    let k: uint32 = 0;
    let at = s.start();
    while (true) {
        const next = s.textNext(at);
        if (next === null) return k;
        k += 1;
        at = next;
    }
}
export const total: uint32 = f();
