import { parse, stringify } from "@tsonic/json";

type Item = { id: int64, note: string | null };

export function main(): void {
    const item = parse<Item>('{"id":9007199254740993,"extra":true}');
    const compact = stringify<Item>(item);
    const indented = stringify<Item>(item, 2);
    if (compact !== '{"id":9007199254740993,"note":null}') throw new Error(compact);
    if (indented !== '{\n  "id": 9007199254740993,\n  "note": null\n}') throw new Error(indented);
}
