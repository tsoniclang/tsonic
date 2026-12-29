import { find } from "common:text";
import { Map } from "common:collections";
import { parse, stringify } from "@tsonic/json";

type A = { a: int32 };
type Both = { a: int32, b: int32 };
type B = { b: int32 };
type C = { c: string };
type Pair = A | Both;

type Scalar = int32 | boolean | string;
type Pairs = Map<int32, string> | string[1];

function invalidPairs(input: string): void {
    try { parse<Pairs>(input); }
    catch (e) {
        if (e.message !== "$ — no union member at UTF-16 offset 0") throw move(e);
        return;
    }
    throw new Error("accepted invalid pairs");
}

export function main(): void {
    const i = parse<Scalar>("1");
    const b = parse<Scalar>("false");
    const s = parse<Scalar>('"x"');
    if (!is<int32>(i) || stringify<Scalar>(i) !== "1") throw new Error("integer");
    if (!is<boolean>(b) || stringify<Scalar>(b) !== "false") throw new Error("boolean");
    if (!is<string>(s) || stringify<Scalar>(s) !== '"x"') throw new Error("text");
    invalidPairs('{}');
    invalidPairs('[[1]]');
    invalidPairs('[[1,2]]');
    invalidPairs('[[1,"x"],[1,"y"]]');
    invalidPairs('[["1","x"]]');
    invalidPairs('[false,false]');
    const fixed = parse<Pairs>('["z"]');
    if (!is<string[1]>(fixed) || fixed[0] !== "z") throw new Error("fixed alternative");
    const pairs = parse<Pairs>('[[7,"ok"]]');
    if (!is<Map<int32, string>>(pairs) || pairs[7] !== "ok") throw new Error("pairs alternative");
    const big = parse<Pair>('{"b":2,"a":1}');
    if (!is<Both>(big)) throw new Error("must prefer both names");
    if (big.a + big.b !== 3) throw new Error("fields");
    if (stringify<Pair>(big) !== '{"a":1,"b":2}') throw new Error("union output");
    const small = parse<Pair>('{"a":1,"extra":[] }');
    if (!is<A>(small)) throw new Error("unique partial match");
    let tested1 = false;
    try { parse<A | B>('{"a":1,"b":2}'); } catch (e) { tested1 = e.message.find("ambiguous union") !== null; }
    if (!tested1) throw new Error("rejection 1");
    let tested2 = false;
    try { parse<A | B>('{"a":1,"b":2,"unknown":1}'); } catch (e) { tested2 = e.message.find("ambiguous union") !== null; }
    if (!tested2) throw new Error("rejection 2");
    let tested3 = false;
    try { parse<A | C>('{"b":2}'); } catch (e) { tested3 = e.message.find("no union member") !== null; }
    if (!tested3) throw new Error("rejection 3");
    let tested4 = false;
    try { parse<int8 | int32>("23"); } catch (e) { tested4 = e.message.find("ambiguous union") !== null; }
    if (!tested4) throw new Error("rejection 4");
    const n = parse<int8 | int32>("500");
    if (!is<int32>(n)) throw new Error("range");
    if (parse<string | null>("null") !== null) throw new Error("null");
}
