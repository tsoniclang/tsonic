import { finish } from "lang:classes";
import { parse } from "@tsonic/json";
class Obligated {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @finish close(this: owned<Obligated>): void {}
}
export function main(): void { const t = parse<Obligated>('{"id":1}'); move(t).close(); }
