import { Item, Log, make } from "./item";
function clear(items: mut<Item[]>): void { items.clear(); }
export function run(): int32 {
    const log = new Shared<Log>(new Log());
    let items = make(log);
    clear(items);
    return log.value.n.load();
}