class Pair<U extends Copyable> {
    value: U;
    constructor(value: owned<U>) { this.value = move(value); }
    show<T extends Copyable>(x: T): string {
        return code<(x: T, y: U) => string>({ text: "(x, y) => { const a: T = copy(x); const b: U = copy(y); return 'g'; }", types: [] })(x, this.value);
    }
}
export function run(): string { return new Pair<int32>(3).show<string>("s"); }