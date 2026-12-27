const extent: uint32 = 5;
interface Sized<N extends comptime<uint32>> {}
class Four implements Sized<extent> {}
function needs<T extends Sized<4>>(item: T): void {}
export function main(): void { needs(new Four()); }