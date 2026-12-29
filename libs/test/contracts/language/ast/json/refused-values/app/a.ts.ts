import { Map } from "common:collections";
import { parse, stringify } from "./json.ts";
type Person = { name: string, age: int32 | null };
type Age = { age: int32 };
type TextAge = { age: string };
export function missingField(): string {
    try { const x = parse<Person>("{\"name\":\"A\"}"); return "accepted"; } catch(e) { return e.message; }
}
export function unknownField(): string {
    try { const x = parse<Person>("{\"name\":\"A\",\"age\":null,\"x\":1}"); return "accepted"; } catch(e) { return e.message; }
}
export function duplicateField(): string {
    try { const x = parse<Person>("{\"age\":2,\"name\":\"A\",\"age\":3}"); return "accepted"; } catch(e) { return e.message; }
}
export function wrongArm(): string {
    try { const x = parse<Age | TextAge>("{\"age\":false}"); return "accepted"; } catch(e) { return e.message; }
}
export function wrongArray(): string {
    try { const x = parse<int32[3]>("[1,2]"); return "accepted"; } catch(e) { return e.message; }
}
export function duplicateKey(): string {
    try { const x = parse<Map<boolean, int32>>("[[true,1],[true,2]]"); return "accepted"; } catch(e) { return e.message; }
}
export function badSurrogate(): string {
    try { const x = parse<string>("\"\\uDE00\""); return "accepted"; } catch(e) { return e.message; }
}
export function leadingZero(): string {
    try { const x = parse<int32>("01"); return "accepted"; } catch(e) { return e.message; }
}
export function badExponent(): string {
    try { const x = parse<float64>("1e+"); return "accepted"; } catch(e) { return e.message; }
}
export function overflow(): string {
    try { const x = parse<int64>("9223372036854775808"); return "accepted"; } catch(e) { return e.message; }
}
export function trailing(): string {
    try { const x = parse<string>("\"a\" \"b\""); return "accepted"; } catch(e) { return e.message; }
}
export function nan(): string {
    try { return stringify<float64>(0.0 / 0.0); } catch(e) { return e.message; }
}
export function infinity(): string {
    try { return stringify<float64>(1.0 / 0.0); } catch(e) { return e.message; }
}
export function negativeInfinity(): string {
    try { return stringify<float64>(-1.0 / 0.0); } catch(e) { return e.message; }
}