type Rows=Dim<extent>;const extent:uint32=comptime(width());class Dim<N extends comptime<uint32>> implements Copy{}function width():uint32{const board:Board|null=null;return 1;}type Board=Dim<size>;const size:uint32=comptime(base());function base():uint32{return 4;}export function main(): void {}
export function readExtent():uint32{return extent;}
export function readSize():uint32{return size;}