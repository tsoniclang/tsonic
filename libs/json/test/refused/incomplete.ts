import { parse } from "@tsonic/json";
class Partial {
    id: int32;
    other: string;
    constructor(id: int32) { this.id = id; this.other = ""; }
}
export function main(): void { parse<Partial>('{"id":1}'); }
