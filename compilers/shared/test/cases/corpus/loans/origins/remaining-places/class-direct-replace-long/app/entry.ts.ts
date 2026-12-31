import { Mutex, View } from "./guard.ts";
import { replace } from "lang:storage";

class Box { slot: origins<{ value: View } | null, item>; constructor(item: owned<{ value: View } | null>) { this.slot = move(item); } }

export function main(): void {
    let n: int32 = 1;
    const owner = new Mutex<Box>(new Box(null));
    let guard = owner.lock();
    const old = replace(guard.value.slot, { value: new View(n) });
}
