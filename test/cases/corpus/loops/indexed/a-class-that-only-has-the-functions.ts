class Bag { count(): uint32 { return 0; } at(position: uint32): borrow<int32, this> { throw new Error("none"); } }
export function run(bag: Bag): void { for (const item of bag) {} }