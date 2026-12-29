import { timeoutWait } from "common:timers";
import { Counts, Meter, change, count, counted, last, later, mark, parse, reset, delay, twice } from "./clock";
import { kind } from "./files";
import { depth } from "./files/deep";
import { greeting } from "greeter";

function same(name: string, found: string, wanted: string): void {
    if (found !== wanted) {
        throw new Error(`${name}: ${found} and not ${wanted}`);
    }
}

function checked(text: string): string {
    if (text === "") {
        throw new Error("empty input");
    }
    return text;
}

function failure(work: () => string): string {
    try {
        return work();
    } catch (error) {
        return error.message;
    }
}

class Box {
    meter: Meter;
    constructor(meter: owned<Meter>) {
        this.meter = move(meter);
    }
}

// Each one ends where its scope ends, also if a loan of something else is used later.
function ends(names: string[]): void {
    const name: borrow<string> = names[0];
    {
        const alone = new Meter(100);
        const rows: Meter[] = [new Meter(101), new Meter(102)];
        const box = new Box(new Meter(103));
        mark(`${alone.total() + rows[0].total() + box.meter.total()} ${name}`);
    }
    mark(`outside ${name}`);
}

function meters(): void {
    let counts = new Counts();
    let meter = new Meter(3);
    meter.add(4);
    same("total", `${meter.total()}`, "7");
    reset(meter);
    counted(counts, meter, "own");
    counted(counts, meter, "own");
    same("counted", `${meter.total()}`, "3");
    meter.add(4);
    let meters: Meter[] = [move(meter), new Meter(1)];
    meters[1].add(1);
    same("total", `${meters[0].total() + meters[1].total()} ${Meter.largest()}`, "9 4294967295");
    let failed = "";
    try {
        meters[0].add(0);
    } catch (error) {
        failed = error.message;
    }
    same("add", failed, "a step of nothing");
}

export async function main(): Task<void> {
    let counts = new Counts();
    await timeoutWait(delay(1), true);
    ends(["name"]);
    same("later", await later("a", false), "<a>");
    let failed = "";
    try {
        await later("b", true);
    } catch (error) {
        failed = error.message;
    }
    same("later", failed, "no b");
    try {
        twice(counts, "");
    } catch (error) {
        failed = error.message;
    }
    same("twice", failed, "no label");
    same("count", `${count(counts, "x")} ${count(counts, "y")} ${twice(counts, "x")} ${count(counts, "x")}`, "1 1 3 4");
    same("checked input", `${parse(checked("31"))}`, "31");
    same(
        "argument failure",
        failure(() => `${parse(checked(""))}`),
        "empty input",
    );
    same("parse", `${parse("12") + parse("30")} ${failure(() => `${parse("x")}`) === "" ? "" : "fails"}`, "42 fails");
    const texts: string[] = ["a", `${1}b`];
    const numbers: int32[] = [1, 2, 3];
    let bytes: uint8[] = [1, 2, 3, 4];
    change(bytes.slice(1, 4));
    same("slice", `${bytes[0]} ${bytes[1]} ${bytes[2]} ${bytes[3]}`, "1 2 9 4");
    same("last", `${last(texts)} ${last(numbers)}`, "1b 3");
    meters();
    same("kind", `${kind()} ${depth()}`, "files 2");
    same("greeting", greeting("ada"), "Hello <ada> 1");
}
