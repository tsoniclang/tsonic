import { Mutex, View } from "./guard.ts";
import { replace } from "lang:storage";

type Box = { slot: { value: View } | null };

export function main(): void {
    let n: int32 = 1;
    const owner = new Mutex<Box>({ slot: null });
    let guard = owner.lock();
    const old = replace(guard.value.slot, { value: new View(n) });
}
