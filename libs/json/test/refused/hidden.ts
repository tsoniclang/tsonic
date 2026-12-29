import { parse } from "@tsonic/json";
class Secret {
    private id: int32;
    constructor(id: int32) { this.id = id; }
}
export function main(): void { parse<Secret>('{"id":1}'); }
