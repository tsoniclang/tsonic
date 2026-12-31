import { drop } from "lang:classes";
class Mark {
    name: string;
    constructor(name: owned<string>) { this.name = move(name); }
    @drop end(this: mut<Mark>): void {}
}
interface Look { size(what: string | Mark): int32; }
class Plain implements Look {
    constructor() {}
    size(what: string | Mark): int32 { return measure(what); }
}
function measure(what: string | Mark): int32 { return is<Mark>(what) ? 1 : what === "four" ? 4 : 9; }
function through(look: Look): int32 { return look.size("four") * 10 + look.size(new Mark("m")); }
export function run(): int32 { return through(new Plain()) * 10 + measure("four") + measure("other"); }
