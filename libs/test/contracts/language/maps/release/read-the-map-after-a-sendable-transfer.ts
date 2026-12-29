import { Map } from "common:collections";
function send<T extends Send>(t: owned<T>): T { return move(t); }
export function run(n: int32): int32 {
    let items = new Map<string, int32>();
    items.set("a", n);
    items.set("b", n + 1);
    const received = send(move(items));
    let total: int32 = 0;
    for (const entry of received) total += entry.value;
    return total;
}