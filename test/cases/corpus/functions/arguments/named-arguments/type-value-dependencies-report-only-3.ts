const out:uint32=width<x>();const x:uint32=true?3:out;function width<N extends comptime<uint32>>():uint32{return N;}export function main(): void {}
export function readOut():uint32{return out;}