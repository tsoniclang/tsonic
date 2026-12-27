const value=pick<255>();function pick<N extends comptime<uint8>>():uint8{return N;}export function main(): void {}
export function readValue():uint8{return value;}