
interface Value { read(): int32; }
interface Other { read(): int32; }
class Both implements Value, Other { read(): int32 { return 1; } }

        class View implements Value {
            n: borrow<int32, input>;
            constructor(input: int32) { this.n = input; }
            read(): int32 { return this.n; }
        }
        function hide(input: int32): Value { let local = 2; return new View(local); }
    export function main(): void {}