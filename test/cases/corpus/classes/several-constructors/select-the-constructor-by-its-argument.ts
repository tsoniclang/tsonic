class A {
    value: int32;
    constructor(n: int32) { this.value = n; }
    constructor(flag: boolean) { this.value = flag ? 2 : 3; }
}
export function run(): int32 { return new A(7).value * 10 + new A(true).value; }