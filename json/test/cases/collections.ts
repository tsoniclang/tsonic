import { Map } from "common:collections";
import { parse, stringify } from "@tsonic/json";
export function main(): void {
    if (stringify<int32[0]>(parse<int32[0]>("[]")) !== "[]") throw new Error("round int32[0]");
    if (stringify<int32[3]>(parse<int32[3]>("[1,2,3]")) !== "[1,2,3]") throw new Error("round int32[3]");
    if (stringify<string[][]>(parse<string[][]>('[["a"],[],["b","c"]]')) !== '[["a"],[],["b","c"]]') throw new Error("round string[][]");
    if (stringify<Map<string, int32>>(parse<Map<string, int32>>('{"z":1,"a":2}')) !== '{"z":1,"a":2}') throw new Error("round Map<string, int32>");
    if (stringify<Map<int32, string>>(parse<Map<int32, string>>('[[4,"a"],[0,"b"]]')) !== '[[4,"a"],[0,"b"]]') throw new Error("round Map<int32, string>");
    if (stringify<Map<boolean, int32[]>>(parse<Map<boolean, int32[]>>('[[false,[2,3]],[true,[42]]]')) !== '[[false,[2,3]],[true,[42]]]') throw new Error("round Map<boolean, int32[]>");
    const a = parse<int32[][]>("[[1],[],[4,5]]");
    const text = stringify<int32[][]>(a, 2);
    if (text !== '[\n  [\n    1\n  ],\n  [],\n  [\n    4,\n    5\n  ]\n]') throw new Error(text);
}
