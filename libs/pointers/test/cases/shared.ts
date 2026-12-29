import { unsafe } from "lang:unsafe";
import { AllocatedList } from "@tsonic/pointers";
import { Arena } from "./arena";

export function main(): void {
    const arena = new Arena(10);
    let a = unsafe(() => new AllocatedList<uint32, Arena>(arena));
    let b = unsafe(() => new AllocatedList<uint32, Arena>(arena));
    if (a.slice().len() !== 0 || b.len() !== 0) throw new Error("empty");
    a.push(10);
    b.reserve(2);
    b.push(30);
    a.push(20);
    b.push(40);
    a.push(50);
    if (arena.used() !== 10) throw new Error("growth");
    let failed = false;
    try {
        b.push(60);
    } catch (error) {
        if (error.message !== "Arena full") throw move(error);
        failed = true;
    }
    if (!failed || b.len() !== 2 || arena.used() !== 10) throw new Error("limit");
    {
        let tail: mut<Slice<uint32>> = a.slice(1);
        tail[1] = 55;
    }
    if ((a.pop() ?? 0) !== 55) throw new Error("pop");
    a.push(50);
    b.clear();
    if (b.pop() !== null) throw new Error("empty pop");
    b.push(30);
    b.push(40);
    if (arena.used() !== 10 || b.slice(2).len() !== 0) throw new Error("reuse");
    let refused = false;
    try {
        const outside = b.slice(3);
    } catch (error) {
        if (error.message !== "Slice start exceeds list length") throw move(error);
        refused = true;
    }
    if (!refused) throw new Error("invalid start");
    const x = a.slice();
    const y = b.slice();
    if (x.len() !== 3 || x[0] !== 10 || x[1] !== 20 || x[2] !== 50) throw new Error("first");
    if (y.len() !== 2 || y[0] !== 30 || y[1] !== 40) throw new Error("second");
}
