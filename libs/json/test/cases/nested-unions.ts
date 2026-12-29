import { contains, find } from "common:text";
import { Map } from "common:collections";
import { parse } from "@tsonic/json";

type A = { a: int32 };
type Both = { a: int32, b: int32 };
type Small = { p: A };
type Large = { p: Both };
type Choice = { p: int32 | string };
type Numbers = { p: int32 | uint32 };

class Rejected {
    readonly p: A;
    constructor(p: owned<A>) {
        this.p = move(p);
        throw new Error("unselected constructor");
    }
}

export function main(): void {
    const picked = parse<Choice | boolean>('{"p":"label"}');
    if (!is<Choice>(picked)) throw new Error("nested choice");
    const selected = picked.p;
    if (!is<string>(selected) || selected !== "label") throw new Error("nested text");
    try { parse<Numbers | boolean>('{"p":1}'); throw new Error("accepted a nested tie"); }
    catch (error) {
        if (!error.message.contains("no union member")) throw move(error);
    }
    const nested = '{"p":{"a":1,"b":2}}';
    const object = parse<Small | Large>(nested);
    if (!is<Large>(object) || object.p.b !== 2) throw new Error("record");
    const value = parse<Rejected | Large>(nested);
    if (!is<Large>(value)) throw new Error("class");
    const list = parse<Both[] | A[]>('[{"a":1,"b":2}]');
    if (!is<Both[]>(list)) throw new Error("list");
    const fixed = parse<A[1] | Both[1]>('[{"a":1,"b":2}]');
    if (!is<Both[1]>(fixed)) throw new Error("fixed array");
    const map = parse<Map<string, A> | Map<string, Both>>(nested);
    if (!is<Map<string, Both>>(map)) throw new Error("map");
    const pairs = parse<Map<int32, A> | Map<int32, Both>>('[[5,{"a":1,"b":2}]]');
    if (!is<Map<int32, Both>>(pairs)) throw new Error("key-value pairs");
    const partial = parse<Small | Large>('{"p":{"a":1,"b":false}}');
    if (!is<Small>(partial)) throw new Error("unique partial");
    try { parse<Small | Large>('{"p":{"a":1,"b":2,"extra":3}}'); }
    catch (e) {
        if (e.message.find("ambiguous union") !== null) return;
        throw move(e);
    }
    throw new Error("nested tie");
}
