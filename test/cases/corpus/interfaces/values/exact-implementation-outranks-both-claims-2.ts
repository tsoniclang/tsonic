
interface Value { read(): int32; }
interface Other { read(): int32; }
class Both implements Value, Other { read(): int32 { return 1; } }

        function pick(n: Value): int32 { return 2; }
        function pick(n: Other): int32 { return 3; }
    function pick(n: Both): int32 { return 1; }const result = pick(new Both());export function main(): void {}
export function readResult():int32{return result;}