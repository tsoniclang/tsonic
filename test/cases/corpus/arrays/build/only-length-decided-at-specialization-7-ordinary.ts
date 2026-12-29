function build<T,N extends comptime<uint32>>():void{new T[N]();}function run():void{build<string,0>();}export function main(): void {}
function endArray<T, N extends comptime<uint32>>(xs: owned<T[N]>): void {}
function request(v: owned<int32[1]>): void { endArray<int32, 1>(move(v)); }
