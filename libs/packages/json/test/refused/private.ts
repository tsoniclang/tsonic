import { parse } from "@tsonic/json";
class Restricted {
    readonly id: int32;
    private constructor(id: int32) { this.id = id; }
}
export function main(): void { parse<Restricted>('{"id":1}'); }
