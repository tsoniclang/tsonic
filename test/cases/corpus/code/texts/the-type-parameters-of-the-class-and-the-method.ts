import { FunctionAst, TypeAst, TypeReference } from "foreign";
class Pair<U extends Clone> {
    value: U;
    constructor(value: owned<U>) { this.value = move(value); }
    show<T extends Clone>(x: T): string {
        return code<(x: T, y: U) => string>({ text: "(x, y) => { const a: T = x.clone(); const b: U = y.clone(); return 'g'; }", types: [] })(x, this.value);
    }
}
export function run(): string { return new Pair<int32>(3).show<string>("s"); }