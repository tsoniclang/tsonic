import { slot, process, thread, executor } from "common:threads";

function reject(): uint32 {
    throw new Error("Factory failed");
}

export function main(): void {
    let failed = false;
    try {
        slot<uint32>(process, reject);
    } catch {
        failed = true;
    }
    if (!failed) {
        throw new Error("Lost factory failure");
    }
    const a = slot<uint32>(process, (): uint32 => 1);
    const again = slot<uint32>(process, reject);
    const t = slot<uint32>(thread, (): uint32 => 3);
    const e = slot<uint32>(executor, (): uint32 => 4);
    if (!a.ptrEq(again) || a.value !== 1 || t.value !== 3 || e.value !== 4 || t.ptrEq(e)) {
        throw new Error("Scope");
    }
}
