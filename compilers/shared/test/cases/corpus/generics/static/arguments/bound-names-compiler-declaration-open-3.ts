type uint32=boolean;function width<N extends comptime<uint32>>():uint32{return N;}const flag=width<true>();export function main(): void {}
export function readFlag():boolean{return flag;}