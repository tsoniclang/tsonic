import { find } from "common:text";
import { parse, stringify } from "@tsonic/json";

class Branch {
    readonly children: Branch[];
    readonly id: int32;
    constructor(id: int32, children: owned<Branch[]>) {
        this.children = move(children);
        this.id = id + 1;
    }
}

class Reject {
    value: int32;
    constructor(value: int32) { this.value = value; throw new Error("selected constructor"); }
}

class Other {
    name: string;
    constructor(name: string) { this.name = name; throw new Error("wrong constructor"); }
}

export function main(): void {
    const t = parse<Branch>('{"children":[{"id":1,"children":[]}],"id":5}');
    if (t.id !== 6 || t.children[0].id !== 2) throw new Error("construction");
    if (stringify<Branch>(t) !== '{"children":[{"children":[],"id":2}],"id":6}') throw new Error("write " + stringify<Branch>(t));
    try { parse<Reject | Other>('{"value":5}'); }
    catch (e) {
        if (e.message.find("selected constructor") === null) throw new Error(e.message);
        return;
    }
    throw new Error("ignored failure");
}
