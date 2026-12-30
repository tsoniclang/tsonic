import { Add } from "lang:capabilities";
import { operators } from "lang:arithmetic";

class Count {
    value: int32;
    constructor(value: int32) {
        this.value = value;
    }
    static [operators.add](left: Count, right: Count): Count {
        return new Count(left.value + right.value);
    }
}

function twice<T extends Add>(value: T): T {
    return value + value;
}

export function run(): int32 {
    const n = twice<int32>(3);
    const f = twice<float64>(1.5);
    const s = twice<string>("ab");
    const c = twice<Count>(new Count(4));
    const okf: int32 = f === 3.0 ? 1 : 0;
    const oks: int32 = s === "abab" ? 1 : 0;
    return n + c.value + okf + oks;
}
