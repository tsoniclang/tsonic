function test<T>(): boolean { return true; }
function test<N extends comptime<int32>>(): boolean { return false; }
const size = 3;
export function run(): boolean { return test<size>(); }