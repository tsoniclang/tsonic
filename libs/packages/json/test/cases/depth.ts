import { endsWith, join, startsWith } from "common:text";
import { parse, stringify } from "@tsonic/json";

class Link {
    readonly items: Link[];
    constructor(items: owned<Link[]>) { this.items = move(items); }
}

function text(count: int32): string {
    let parts: string[] = [];
    for (let i = 0; i < count; i += 1) parts.push('{"items":[');
    for (let i = 0; i < count; i += 1) parts.push("]}");
    return parts.join("");
}

function chain(count: int32): Link {
    let value = new Link([]);
    for (let i = 1; i < count; i += 1) value = new Link([move(value)]);
    return move(value);
}

function check(failure: Error, rootList: boolean): void {
    let path: string[] = ["$"];
    if (rootList) path.push("[0]");
    for (let k = 0; k < 499; k += 1) path.push(".items[0]");
    path.push(rootList ? ".items" : ".items[0]");
    if (!failure.message.startsWith(path.join("") + " ") || !failure.message.endsWith("nested more than 1000 deep")) {
        throw new Error(failure.message);
    }
}

export function main(): void {
    const source = text(500);
    const accepted = parse<Link>(source);
    if (stringify<Link>(accepted) !== source) throw new Error("1000 containers");

    let caught = 0;
    try { parse<Link[]>("[" + source + "]"); }
    catch (e) { check(e, true); caught += 1; }
    const list: Link[] = [chain(500)];
    try { stringify<Link[]>(list); }
    catch (e) { check(e, true); caught += 1; }

    try { parse<Link>(text(50000)); }
    catch (e) { check(e, false); caught += 1; }
    const top = chain(50000);
    try { stringify<Link>(top); }
    catch (e) { check(e, false); caught += 1; }
    if (caught !== 4) throw new Error("missed depth limit");
}
