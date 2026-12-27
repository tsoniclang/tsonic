function use<T extends Plain>(left: T, right: T, result: owned<T>): T { return move(result); }
function take<T extends Copyable & Plain>(left: T, right: T): T { return copy(right); }
export function run(): int32 { return use<int32>(1, 2, take<int32>(3, 4)); }