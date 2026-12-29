import { find } from "common:text";
import { Map } from "common:collections";
import { parse, stringify } from "@tsonic/json";

class Empty { constructor() {} }
type Choice = { child: int32 | null };
type Required = { a: int32, h: int32, i: int32 | null, j: int32 | null };
type Text = { child: string };

export function main(): void {
    const empty = parse<Empty>("{}");
    if (stringify<Empty>(empty, 3) !== "{}") throw new Error("empty object");
    const map = parse<Map<string, string>>("{}");
    if (stringify<Map<string, string>>(map, 2) !== "{}") throw new Error("empty map");

    const pairs = parse<Map<boolean, string>>('[[true,"x"],[false,"y"]]');
    if (stringify<Map<boolean, string>>(pairs) !== '[[true,"x"],[false,"y"]]') throw new Error("compact pairs");
    const pretty = stringify<Map<boolean, string>>(pairs, 1);
    if (pretty !== '[\n [\n  true,\n  "x"\n ],\n [\n  false,\n  "y"\n ]\n]') throw new Error(pretty);
    if (pairs[false] !== "y") throw new Error("writer consumed input");

    const missing = parse<Choice | Text>("{}");
    if (!is<Choice>(missing) || missing.child !== null) throw new Error("missing nullable field");
    const explicit = parse<Choice | Text>('{"child":null}');
    if (stringify<Choice | Text>(explicit) !== '{"child":null}') throw new Error("explicit null");
    const number = parse<Choice | Text>('{"child":8}');
    if (!is<Choice>(number) || (number.child ?? 0) !== 8) throw new Error("nullable number");

    const prefix = '{"a":1,"b":{"a":99,"h":99,"i":99,"j":99,"deep":{"x":[1,2]}},"c":[{"k":1},[2,3]],"d":{"skip":{"h":0}},"e":"skip","f":false,"g":{"i":{"j":[4,5]}}';
    const o8 = parse<Required>(prefix + ',"h":8}');
    if (o8.a !== 1 || o8.h !== 8 || o8.i !== null || o8.j !== null) throw new Error("object with 8 members");
    const o9 = parse<Required>(prefix + ',"h":8,"i":9}');
    if (o9.a !== 1 || o9.h !== 8 || (o9.i ?? 0) !== 9 || o9.j !== null) throw new Error("object with 9 members");
    const o10 = parse<Required>(prefix + ',"h":8,"i":9,"j":10}');
    if (o10.a !== 1 || o10.h !== 8 || (o10.i ?? 0) !== 9 || (o10.j ?? 0) !== 10) throw new Error("object with 10 members");

    for (const suffix of [',"h":8,"\\u0061":2}', ',"h":8,"i":9,"i":10}']) {
        let duplicate = false;
        try { parse<Required>(prefix + suffix); }
        catch (e) { duplicate = e.message.find("duplicate name") !== null; }
        if (!duplicate) throw new Error("duplicate before or after indexing");
    }
}
