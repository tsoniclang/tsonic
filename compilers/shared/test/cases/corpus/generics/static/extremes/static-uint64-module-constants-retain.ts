const low:uint64=9007199254740992;const high:uint64=9007199254740993;const named=width<high>();const literal=width<9007199254740993>();const lower=width<low>();const minimum:int64=-9223372036854775808;const selected=edge<minimum>();function width<N extends comptime<uint64>>():uint64{return N;}function edge<N extends comptime<int64>>():int64{return N;}export function main(): void {}
export function readNamed():uint64{return named;}
export function readLiteral():uint64{return literal;}
export function readLower():uint64{return lower;}
export function readSelected():int64{return selected;}