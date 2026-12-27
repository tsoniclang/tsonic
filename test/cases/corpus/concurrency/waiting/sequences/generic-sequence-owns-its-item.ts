import { later } from "./turn";
async function* one<T extends Sendable & Copyable>(item: owned<T>): AsyncSequence<T> {
    await later();
    yield move(item);
}
export async function run(): Task<int32> {
    for await (const item of one<int32>(9)) return item;
    return 0;
}