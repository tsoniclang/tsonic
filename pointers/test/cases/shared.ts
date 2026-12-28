import { unsafe } from "lang:unsafe";
import { AllocatedList } from "@tsonic/pointers";
import { Arena } from "./arena";

export function main(): void {
    const arena = new Arena(10);
    let a = unsafe(() => new AllocatedList<uint32, Arena>(arena));
    let b = unsafe(() => new AllocatedList<uint32, Arena>(arena));
    if (a.slice().count !== 0 || b.count() !== 0) throw new Error("empty");
    a.add(10);
    b.reserve(2);
    b.add(30);
    a.add(20);
    b.add(40);
    a.add(50);
    if (arena.used() !== 10) throw new Error("growth");
    let failed = false;
    try {
        b.add(60);
    } catch (error) {
        if (error.message !== "Arena full") throw move(error);
        failed = true;
    }
    if (!failed || b.count() !== 2 || arena.used() !== 10) throw new Error("limit");
    {
        let tail: mut<Slice<uint32>> = a.slice(1);
        tail[1] = 55;
    }
    if ((a.pop() ?? 0) !== 55) throw new Error("pop");
    a.add(50);
    b.clear();
    if (b.pop() !== null) throw new Error("empty pop");
    b.add(30);
    b.add(40);
    if (arena.used() !== 10 || b.slice(2).count !== 0) throw new Error("reuse");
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
    if (x.count !== 3 || x[0] !== 10 || x[1] !== 20 || x[2] !== 50) throw new Error("first");
    if (y.count !== 2 || y[0] !== 30 || y[1] !== 40) throw new Error("second");
}
