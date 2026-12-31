import { Mutex, View } from "./guard.ts";

type Box = { slot: { value: View } | null };

export function put(owner: Mutex<Box>): void {
    let guard = owner.lock();
    let n: int32 = 1;
    guard.value.slot = { value: new View(n) };
}
