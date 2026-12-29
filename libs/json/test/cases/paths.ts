import { Map } from "common:collections";
import { parse, stringify } from "@tsonic/json";

class Positive {
    readonly id: int32;
    constructor(id: int32) {
        this.id = id;
        if (id <= 0) throw new Error("expected positive id");
    }
}

function rejected(input: string, expected: string): void {
    try { parse<Map<string, int32>>(input); }
    catch (e) {
        if (e.message !== expected) throw move(e);
        return;
    }
    throw new Error("accepted invalid entry");
}

export function main(): void {
    rejected('{"😀":3,"":false}', '$[""] — expected number at UTF-16 offset 11');
    rejected('{"😀":3,"":[?]}', '$[""][0] at UTF-16 offset 12 — expected digit');
    rejected('{"a1":true}', '$.a1 — expected number at UTF-16 offset 6');

    let data = new Map<string, float64[]>();
    const zero: float64 = 0.0;
    data.set('a"b', [1.0, 0.0 / zero]);
    data.set("later", [1.0 / zero]);
    let seen = false;
    try { stringify<Map<string, float64[]>>(data, 1); }
    catch (e) {
        if (e.message !== '$["a\\"b"][1] — nonfinite number') throw move(e);
        seen = true;
    }
    if (!seen || data.len() !== 2) throw new Error("failed write must leave the map with its owner");

    try { parse<{ nodes: Positive[] }>('{"nodes":[{"id":0}]}'); }
    catch (e) {
        if (e.message !== "$.nodes[0] — expected positive id at UTF-16 offset 10") throw move(e);
        return;
    }
    throw new Error("ignored constructor failure");
}
