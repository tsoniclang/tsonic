const first=width<4>();const second=width<8>();const again=width<0x4>();function width<N extends comptime<uint32>>():uint32{return N;}export function main(): void {}
export function readFirst():uint32{return first;}
export function readSecond():uint32{return second;}
export function readAgain():uint32{return again;}