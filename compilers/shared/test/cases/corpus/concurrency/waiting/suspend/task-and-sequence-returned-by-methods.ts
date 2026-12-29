import { later } from "./turn";
class A {
    async read(): Task<int32> { await later(); return 5; }
    *items(this: owned<A>): Sequence<int32> { yield 3; }
}
export async function run(): Task<int32> {
    const a = new A();
    const task = a.read();
    const items = new A().items();
    let total: int32 = 0;
    for (const item of move(items)) total += item;
    return total + await move(task);
}