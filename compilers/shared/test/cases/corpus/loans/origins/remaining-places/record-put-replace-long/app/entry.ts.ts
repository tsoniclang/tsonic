import { Mutex, View } from "./guard.ts";
import { replace } from "lang:storage";

type Box = { slot: { value: View } | null };

export function put(owner: Mutex<Box>): void {
    let guard = owner.lock();
    const item = replace(guard.value.slot, null);
    const old = replace(guard.value.slot, move(item));
}
