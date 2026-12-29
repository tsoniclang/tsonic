import { split, join } from "common:text";
import { later } from "./turn";

const first: string = "one";
const second: string = "the other text is long enough to need storage";

function observe(v: string): int32 {
    return v === "one" ? 1 : v === "the other text is long enough to need storage" ? 7 : 0;
}

function conditional(flag: boolean, tag: int32 | null): borrow<string> {
    return flag ? first : second;
}

function branch(flag: boolean, tag: int32 | null): borrow<string> {
    switch (tag) { case null: return second; case is<int32>: return first; }
}

function block(flag: boolean, tag: int32 | null): borrow<string> {
    if (flag) { const part: borrow<string> = first; return part; }
    return second;
}

function missing(flag: boolean, tag: int32 | null): borrow<string> {
    const p: borrow<string | null> = flag ? first : null;
    return p ?? second;
}

function direct(v: string | null): int32 {
    const s = (v ?? "local").split("?").join("");
    return s === "one" ? 1 : s === "local" ? 7 : 0;
}

export async function run(): Task<int32> {
    let result: int32 = 0;
    const flags = [true, false, true];
    for (const flag of flags) {
        const tag: int32 | null = flag ? 0 : null;
        const candidate: string | null = flag ? first : null;
        const a: borrow<string> = conditional(flag, tag);
        const b: borrow<string> = branch(flag, tag);
        const c: borrow<string> = block(flag, tag);
        const d: borrow<string> = missing(flag, tag);
        result *= 100;
        result += direct(candidate);
        result += observe(a);
        result += observe(b);
        result += observe(c);
        result += observe(d);
    }
    const before: borrow<string> = first;
    const other: borrow<string> = second;
    await later();
    return result * 100 + observe(before) * 10 + observe(other);
}
