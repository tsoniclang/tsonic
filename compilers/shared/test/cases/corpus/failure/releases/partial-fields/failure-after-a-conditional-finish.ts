import { started } from "./boundary";
function* pending(): Sequence<int32> { try { yield 1; } finally { throw new Error("closed"); } }
class File { @finish close(this: owned<File>): void {} }
class Reader { @drop end(this: mut<Reader>): void { const items = started(pending()); } }
class Holder {
    value: File | Reader | null;
    constructor(which: int32) {
        if (which === 0) this.value = null;
        else if (which === 1) this.value = new File();
        else this.value = new Reader();
    }
    @finish end(this: owned<Holder>): void { if (is<File>(this.value)) move(this.value).close(); }
}
export function run(which: int32): int32 {
    let n: int32 = 0;
    try { const h = new Holder(which); move(h).end(); n = 88; }
    catch { n = 99; }
    return n;
}