function test<N extends comptime<int32>>(): boolean { return false; }
function test<T>(): boolean { return true; }
export function run(): boolean { const size: int32 = 3; return test<size>(); }