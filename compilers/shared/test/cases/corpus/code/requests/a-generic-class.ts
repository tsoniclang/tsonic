import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Box<T> {
    constructor() {}
    @drop end(this: mut<Box<T>>): void {
        const g = code<(x: int32) => int32>({ text: "x => 1", types: [] });
        const n = g(1);
    }
}
export function run(): int32 { const x = new Box<int32>(); return 3; }