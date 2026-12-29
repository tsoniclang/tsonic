import { find } from "common:text";
import { Map } from "common:collections";
import { parse, stringify } from "@tsonic/json";
export function main(): void {
    let fixed = false;
    try { parse<int32[2]>("[1]"); } catch(e) { fixed = e.message.find("array length") !== null; }
    if (!fixed) throw new Error("wrong length");
    let twice = false;
    try { parse<Map<int32, string>>('[[1,"x"],[1,"y"]]'); } catch(e) { twice = e.message.find("$[1][0]") !== null; }
    if (!twice) throw new Error("duplicate key");
    let pair = false;
    try { parse<Map<boolean, int32>>('[[true]]'); } catch(e) { pair = e.message.find("$[0]") !== null; }
    if (!pair) throw new Error("invalid pair");
    const value = parse<Map<int32, int32> | int32[][]>("[[1,2],[1,4]]");
    if (!is<int32[][]>(value)) throw new Error("duplicate map arm");
    let bad = false;
    const zero: float64 = 0.0;
    const list: float64[] = [1.0, 1.0 / zero];
    try { stringify<float64[]>(list); } catch(e) { bad = e.message.find("$[1]") !== null; }
    if (!bad) throw new Error("non-finite output");
}
