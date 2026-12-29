import { Map } from "common:collections";
import { parse, stringify } from "./json.ts";
type Person = { name: string, age: int32 | null };
type Place = { visits: int32[], person: Person };
export function spaceAndOrder(): string {
    const v = parse<Person>(" \n { \"name\" : \"Ada\", \"age\": null } \t");
    return stringify<Person>(v);
}
export function nested(): string {
    const v = parse<Place>("{\"person\":{\"age\":9,\"name\":\"B\"},\"visits\":[1,2]}");
    return stringify<Place>(v);
}
export function emptyArray(): string {
    const v = parse<int32[0]>("[]");
    return stringify<int32[0]>(v);
}
export function fixedArray(): string {
    const v = parse<int32[3]>("[1,2,3]");
    return stringify<int32[3]>(v);
}
export function stringMap(): string {
    const v = parse<Map<string, int64>>("[[\"a\",9007199254740993],[\"b\",2]]");
    return stringify<Map<string, int64>>(v);
}
export function booleanMap(): string {
    const v = parse<Map<boolean, int32>>("[[false,1],[true,2]]");
    return stringify<Map<boolean, int32>>(v);
}
export function integerMap(): string {
    const v = parse<Map<uint64, string>>("[[18446744073709551615,\"a\"]]");
    return stringify<Map<uint64, string>>(v);
}