const left=read<3>();const right=read<8>();function read<N extends comptime<uint32>>():uint32{const alias=N;return width<alias>();}function width<N extends comptime<uint32>>():uint32{return N;}export function main(): void {}
export function readLeft():uint32{return left;}
export function readRight():uint32{return right;}