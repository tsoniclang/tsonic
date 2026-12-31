import { Mutex, View } from "./guard.ts";

type Box = { slot: { value: View } | null };

export function main(): void {
    let n: int32 = 1;
    const owner = new Mutex<Box>({ slot: null });
    let guard = owner.lock();
    guard.value.slot = { value: new View(n) };
}
