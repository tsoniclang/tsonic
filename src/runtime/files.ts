import type { Runtime } from "./catalog.js";

export function runtimeFiles(used: Runtime): string[] {
    let files: string[] = [];
    if (used.pending || used.bindings || used.numbers || used.faults || used.mutex || used.tables || used.text || used.collections) files.add("Fault.cs");
    if (used.numbers) files.add("numbers/Number.cs");
    if (used.message) files.add("text/Message.cs");
    if (used.parse) files.add("text/Parse.cs");
    if (used.small || used.parse) files.add("numbers/SmallFloat.cs");
    if (used.addresses || used.bindings) files.add("storage/Cell.cs");
    if (used.bindings) files.add("storage/Binding.cs");
    if (used.pending || used.bindings) files.add("storage/Pending.cs");
    if (used.pending || used.bindings || used.objects || used.shared || used.tables || used.collections || used.text) files.add("storage/Allocation.cs");
    if (used.letters) {
        files.add("text/Case.cs");
        files.add("text/Unicode.cs");
    }
    if (used.format) {
        files.add("text/Format.cs");
        files.add("numbers/NumberText.cs");
    }
    if (used.encoding) files.add("text/Encoding.cs");
    if (used.positions) files.add("text/Position.cs");
    if (used.text) {
        files.add("storage/TextBlock.cs");
        files.add("text/Text.cs");
        files.add("text/Search.cs");
    }
    if (used.tables) {
        files.add("collections/Map.cs");
        files.add("collections/Entries.cs");
        if (used.textKey) files.add("collections/TextKey.cs");
    }
    if (used.records || used.tables || used.shared || used.collections) files.add("collections/Items.cs");
    if (used.shared) {
        files.add("sharing/Count.cs");
        files.add("sharing/Block.cs");
        files.add("sharing/Shared.cs");
        if (used.atomic) files.add("sharing/Atomic.cs");
        if (used.mutex) files.add("sharing/Mutex.cs");
    }
    if (used.textItems) files.add("text/TextItems.cs");
    if (used.collections) {
        if (used.textItems) files.add("text/Parts.cs");
        files.add("collections/List.cs");
        files.add("collections/Slice.cs");
    }
    if (used.objects) {
        files.add("storage/Object.cs");
    }
    return move(files);
}
