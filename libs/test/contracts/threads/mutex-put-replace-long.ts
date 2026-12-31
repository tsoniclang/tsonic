import { Mutex } from "common:mutex";
import { replace } from "lang:storage";

class View {
    n: borrow<int32, n>;
    constructor(n: int32) {
        this.n = n;
    }
}

type Box = { slot: { value: View } | null };

function put(owner: Mutex<Box>): void {
    let guard = owner.lock();
    const item = replace(guard.value.slot, null);
    const old = replace(guard.value.slot, move(item));
}

export function main(): void {
    let n: int32 = 7;
    const owner = new Mutex<Box>({ slot: null });
    {
        let guard = owner.lock();
        guard.value.slot = { value: new View(n) };
    }
    put(owner);
    let guard = owner.lock();
    const slot = replace(guard.value.slot, null);
    if (slot === null || slot.value.n !== 7) {
        throw new Error("lost");
    }
}
