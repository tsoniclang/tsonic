type Whole = int8 | uint8 | int16 | uint16 | int32 | uint32 | int64 | uint64 | int128 | uint128;
type Scalar = string | boolean | Whole;

function code(x: boolean): uint32 {
    return x ? 1 : 0;
}
function code(x: string): uint32 {
    let h: uint32 = 0;
    for (const c of x) {
        h = h * 31 + c.code;
    }
    return h;
}
function code<I extends Whole>(x: I): uint32 {
    return uint32(x);
}

class Lookup<K extends Scalar> {
    private readonly key: K;
    private readonly tag: uint32;
    constructor(key: K) {
        this.key = key;
        this.tag = code(key);
    }
    has(key: K): boolean {
        return this.tag === code(key) && this.key === key;
    }
}

import { operators } from "lang:arithmetic";
class Pair<K extends Scalar, V> {
    private readonly keys: Lookup<K>;
    private value: origins<V, v>;
    constructor(k: K, v: owned<V>) {
        this.keys = new Lookup<K>(k);
        this.value = move(v);
    }
    [operators.index](this: Pair<K, V>, k: K): borrow<V, this> {
        if (!this.keys.has(k)) {
            throw new Error("Missing");
        }
        return this.value;
    }
    [operators.indexMut](this: mut<Pair<K, V>>, k: K): mut<V, this> {
        if (!this.keys.has(k)) {
            throw new Error("Missing");
        }
        return this.value;
    }
}
export function main(): void {
    let row = new Pair<uint64, uint32>(9, 12);
    row[9] += 1;
    if (row[9] !== 13) {
        throw new Error("Projection");
    }
}
