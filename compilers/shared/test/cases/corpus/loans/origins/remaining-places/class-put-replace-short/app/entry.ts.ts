import { Mutex, View } from "./guard.ts";
import { replace } from "lang:storage";

class Box { slot: origins<{ value: View } | null, item>; constructor(item: owned<{ value: View } | null>) { this.slot = move(item); } }

export function put(owner: Mutex<Box>): void {
    let guard = owner.lock();
    let n: int32 = 1;
    const old = replace(guard.value.slot, { value: new View(n) });
}
