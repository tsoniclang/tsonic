import { Map } from "common:collections";
export function run(): int32 {
    let ages = new Map<string, int32>();
    ages.reserve(10);
    ages.set("ann", 30);
    ages.set("bob", 40);
    ages.set("ann", 31);
    const old = ages.replace("bob", 41) ?? 0;
    const none = ages.replace("eve", 5) ?? 1;
    const gone = ages.remove("eve") ?? 0;
    const missing = ages.remove("eve") ?? 2;
    const got = ages.get("ann") ?? 0;
    const nobody = ages.get("dan") ?? 3;
    const both = ages.containsKey("ann") && !ages.containsKey("eve") ? 1000 : 0;
    const all = int32(ages.len());
    ages.clear();
    return old + none + gone + missing + got + nobody + both + all * 10000 + int32(ages.len());
}