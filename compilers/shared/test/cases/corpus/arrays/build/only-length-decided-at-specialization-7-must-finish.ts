function build<T,N extends comptime<uint32>>():void{new T[N]();}function run():void{build<string,0>();}export function main(): void {}
class Ticket { constructor() {} @finish close(this: owned<Ticket>): void {} }
function endArray<T, N extends comptime<uint32>>(xs: owned<T[N]>): void {}
function request(v: owned<Ticket[1]>): void { endArray<Ticket, 1>(move(v)); }
