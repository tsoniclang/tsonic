import { find } from "common:text";
import { parse, stringify } from "@tsonic/json";
type Leaf = { id: int32 };
type Wrapper = { leaf: Leaf | null, notes: string[] | null };
export function main(): void {
    const v = parse<Wrapper>('{"leaf":{"id":4}}');
    if (stringify<Wrapper>(v) !== '{"leaf":{"id":4},"notes":null}') throw new Error("object");
    const empty = parse<Wrapper>('{"notes":[]}');
    if (stringify<Wrapper>(empty) !== '{"leaf":null,"notes":[]}') throw new Error("list");
    try { parse<Wrapper>('{"leaf":{}}'); }
    catch (e) {
        if (e.message.find("$.leaf.id") === null) throw new Error(e.message);
        return;
    }
    throw new Error("missing error");
}
