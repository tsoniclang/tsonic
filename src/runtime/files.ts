import type { Runtime } from "./catalog.js";

export function runtimeFiles(used: Runtime): string[] {
    let files: string[] = [];
    if (used.numbers || used.faults) files.add("Fault.cs");
    if (used.numbers) files.add("numbers/Number.cs");
    if (used.small) files.add("numbers/SmallFloat.cs");
    if (used.addresses) files.add("storage/Cell.cs");
    if (used.objects) {
        files.add("storage/Allocation.cs");
        files.add("storage/Object.cs");
    }
    return move(files);
}
