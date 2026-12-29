import { Map } from "common:collections";
function tag<T>(items: Map<string, T>): int32 {
    if (!items.containsKey("n")) return 0;
    return is<int32>(items["n"]) ? 1 : 2;
}
export function run(): int32 {
    let numbers = new Map<string, int32>();
    let labels = new Map<string, string>();
    labels.set("n", "blue");
    const empty = tag<int32>(numbers);
    numbers.set("n", 7);
    return empty * 100 + tag<int32>(numbers) * 10 + tag<string>(labels);
}