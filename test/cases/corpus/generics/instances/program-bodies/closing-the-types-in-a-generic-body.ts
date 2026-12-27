function describe<T>(value: T): string { return "generic"; }
function describe(value: int32): string { return "integer"; }
function display<T>(value: T): string { return describe(value); }
export function run(): string { return display<int32>(42); }