function test(): void {}
function test<T>(): boolean { return true; }
const size = 3;
export function run(): boolean { return test<size>(); }