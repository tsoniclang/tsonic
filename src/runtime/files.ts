import type { Runtime } from "./catalog.js";

export function needsFault(used: Runtime): boolean {
    return used.managed || used.tasks || used.pending || used.bindings || used.numbers
        || used.faults || used.mutex || used.tables || used.text || used.collections || used.boundary || used.message;
}

export function runtimeFiles(used: Runtime): string[] {
    let files: string[] = [];
    if (used.place) files.add("storage/Place.cs");
    if (used.managed) files.add("storage/Managed.cs");
    if (used.managed || used.message || used.matcher) files.add("storage/Root.cs");
    if (used.foreign) files.add("storage/Foreign.cs");
    arrays(used, files);
    tasks(used, files);
    patterns(used, files);
    const faults = needsFault(used);
    if (faults) {
        files.add("Fault.cs");
        files.add("storage/TextBlock.cs");
        files.add("text/Text.cs");
        files.add("text/Boundary.cs");
    }
    if (used.numbers) files.add("numbers/Number.cs");
    if (used.message) files.add("text/Message.cs");
    if (used.parse) files.add("text/Parse.cs");
    if (used.managed || used.small || used.parse) files.add("numbers/SmallFloat.cs");
    if (used.tasks || used.addresses || used.bindings) files.add("storage/Cell.cs");
    if (used.bindings) files.add("storage/Binding.cs");
    if (used.pending || used.bindings) files.add("storage/Pending.cs");
    if (faults || used.objects || used.shared || used.records) files.add("storage/Allocation.cs");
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
    if (used.text) files.add("text/Search.cs");
    if (used.tables) {
        files.add("collections/Map.cs");
        files.add("collections/Entries.cs");
        if (used.textKey) files.add("collections/TextKey.cs");
    }
    if (used.policies || used.managed || used.message || used.tasks || used.records || used.tables || used.shared || used.collections) files.add("collections/Items.cs");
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
        files.add("collections/Fixed.cs");
        files.add("collections/List.cs");
        files.add("collections/Slice.cs");
    }
    if (used.tasks || used.objects) files.add("storage/Object.cs");
    return move(files);
}

function tasks(used: Runtime, files: mut<string[]>): void {
    if (used.imports) {
        files.add("async/Imports.cs");
        files.add("async/Native.cs");
    }
    if (used.sequences) {
        files.add("async/Sequence.cs");
        files.add("async/AsyncSequence.cs");
    }
    if (used.tasks) {
        files.add("async/Closed.cs");
        files.add("async/Events.cs");
        files.add("async/Loop.cs");
        files.add("async/Wait.cs");
        files.add("async/Outcome.cs");
        files.add("async/Task.cs");
        files.add("async/Background.cs");
        files.add("sharing/Uncaught.cs");
    }
}

function patterns(used: Runtime, files: mut<string[]>): void {
    if (!used.matcher) return;
    files.add("patterns/Pattern.cs");
    files.add("patterns/PatternCreate.cs");
    files.add("patterns/PatternData.cs");
    files.add("patterns/PatternSets.cs");
    files.add("patterns/PatternSearch.cs");
    files.add("patterns/PatternSteps.cs");
    if (used.replacements) files.add("patterns/PatternMatches.cs");
    if (used.matches) files.add("patterns/PatternIterator.cs");
    if (used.rewrites) files.add("patterns/PatternRewrite.cs");
}

function arrays(used: Runtime, files: mut<string[]>): void {
    if (used.managedArrays) files.add("collections/ManagedArrays.cs");
    if (used.arrays) files.add("collections/Arrays.cs");
    if (used.textArrays) files.add("collections/TextArrays.cs");
}
