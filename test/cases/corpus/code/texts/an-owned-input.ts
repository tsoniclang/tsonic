import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Slot<T extends Clone> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
    put(this: mut<Slot<T>>, next: owned<T>): int32 {
        return code<(d: mut<T>, n: owned<T>) => int32>({ text: "(d, n) => { d = move(n); return 7; }", types: [] })(this.item, move(next));
    }
}
export function run(): string { let slot = new Slot<int32>(5); const seven = slot.put(6); return `${seven} ${slot.item}`; }