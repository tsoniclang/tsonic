const value=pick<127>();function pick<N extends comptime<int8>>():int8{return N;}export function main(): void {}
export function readValue():int8{return value;}