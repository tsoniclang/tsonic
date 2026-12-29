import { parse, stringify } from "./json.ts";
type Age = { age: int32 };
type Label = { label: string };
type TextAge = { age: string };
export function union25(): string {
    const v = parse<Age | Label>("{\"label\":\"A\"}");
    return stringify<Age | Label>(v);
}
export function union26(): string {
    const v = parse<Age | Label>("{\"age\":9}");
    return stringify<Age | Label>(v);
}
export function union27(): string {
    const v = parse<Age | TextAge>("{\"age\":\"9\"}");
    return stringify<Age | TextAge>(v);
}
export function union28(): string {
    const v = parse<Age | TextAge>("{\"age\":9}");
    return stringify<Age | TextAge>(v);
}