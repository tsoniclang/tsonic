import { Mutex } from "common:mutex";
import { replace } from "lang:storage";

class View {
    n: borrow<int32, n>;
    constructor(n: int32) { this.n = n; }
}

type Box = { slot: { value: View } | null };

export function main(): void {
    const owner = new Mutex<Box>({ slot: null });
    {
        let guard = owner.lock();
        let n: int32 = 1;
        const old = replace(guard.value.slot, { value: new View(n) });
    }
    const read = owner.lock();
    if (read.value.slot === null) { throw new Error("empty"); }
}
