type size = int32;
const size = 3;
function test<T>(): boolean { return true; }
function test<N extends comptime<int32>>(): boolean { return false; }
export function run(): boolean { return test<size>(); }