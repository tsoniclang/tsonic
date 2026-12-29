import { parse, stringify } from "./json.ts";
class Missing { x: int32; y: int32; constructor(x: int32) { this.x = x; this.y = 2; } }
class Hidden { private z: int32; x: int32; constructor(x: int32) { this.z = 2; this.x = x; } }
class Finish { x: int32; constructor(x: int32) { this.x = x; } @finish end(this: owned<Finish>): void {} }
class BadCtor { x: int32; constructor(other: int32) { this.x = other; } }
export function parseMissing(): string {
    const v = parse<Missing>("{\"x\":1}"); return "accepted";
}
export function writeMissing(): string {
    return stringify<Missing>(new Missing(1));
}
export function parseHidden(): string {
    const v = parse<Hidden>("{\"x\":1}"); return "accepted";
}
export function writeHidden(): string {
    return stringify<Hidden>(new Hidden(1));
}
export function parseFinish(): string {
    const v = parse<Finish>("{\"x\":1}"); move(v).end(); return "accepted";
}
export function parseBadCtor(): string {
    const v = parse<BadCtor>("{\"x\":1}"); return "accepted";
}
export function writeBadCtor(): string {
    return stringify<BadCtor>(new BadCtor(1));
}