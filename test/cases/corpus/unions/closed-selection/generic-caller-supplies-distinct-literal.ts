const first=outer<3>();const second=outer<8>();function outer<N extends comptime<uint32>>():uint32{const local=N;return read<local>();}function read<M extends comptime<uint32>>():uint32{return M;}export function main(): void {}
export function readFirst():uint32{return first;}
export function readSecond():uint32{return second;}