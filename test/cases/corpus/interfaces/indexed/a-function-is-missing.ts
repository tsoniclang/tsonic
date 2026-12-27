class Bag implements Indexed<int32> { count(): uint32 { return 0; } }
export function run(bag: Bag): void { for (const item of bag) {} }