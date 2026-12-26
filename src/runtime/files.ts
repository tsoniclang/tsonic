import type { Runtime } from "./catalog.js";

export function runtimeFiles(used: Runtime): string[] {
    let files: string[] = [];
    if (used.numbers || used.faults || used.collections) files.add("Fault.cs");
    if (used.numbers) files.add("numbers/Number.cs");
    if (used.small) files.add("numbers/SmallFloat.cs");
    if (used.addresses) files.add("storage/Cell.cs");
    if (used.objects || used.collections || used.text) files.add("storage/Allocation.cs");
    if (used.text) {
        files.add("storage/TextBlock.cs");
        files.add("text/Text.cs");
        files.add("text/Search.cs");
    }
    if (used.collections) {
        files.add("collections/List.cs");
        files.add("collections/Slice.cs");
    }
    if (used.objects) {
        files.add("storage/Object.cs");
    }
    return move(files);
}
