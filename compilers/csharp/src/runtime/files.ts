import type { Runtime } from "./catalog.js";

export function needsFault(used: Runtime): boolean {
    return (
        used.scalarUnits ||
        used.managed ||
        used.tasks ||
        used.pending ||
        used.bindings ||
        used.numbers ||
        used.faults ||
        used.text ||
        used.collections ||
        used.boundary ||
        used.message
    );
}

export function runtimeFiles(used: Runtime): string[] {
    let files: string[] = [];
    if (used.blocks) {
        files.add("storage/Block.cs");
    }
    if (used.interiors) {
        files.add("storage/Interior.cs");
    }
    if (used.words) {
        files.add("storage/Word.cs");
    }
    if (used.scalarUnits) {
        files.add("numbers/Scalar.cs");
    }
    if (used.place) {
        files.add("storage/Place.cs");
    }
    if (used.managed) {
        files.add("storage/Managed.cs");
    }
    if (used.endpoints) {
        files.add("storage/Endpoint.cs");
    }
    if (used.foreign) {
        files.add("storage/Foreign.cs");
    }
    arrays(used, files);
    tasks(used, files);
    const faults = needsFault(used);
    if (faults) {
        files.add("Fault.cs");
        files.add("text/Text.cs");
        files.add("text/Boundary.cs");
    }
    if (used.numbers) {
        files.add("numbers/Number.cs");
    }
    if (used.message || used.tasks) {
        files.add("text/Message.cs");
    }
    if (used.small) {
        files.add("numbers/SmallFloat.cs");
    }
    if (used.tasks || used.addresses || used.bindings || used.objects || used.records || used.foreign) {
        files.add("storage/Loan.cs");
    }
    if (used.bindings) {
        files.add("storage/Binding.cs");
    }
    if (used.pending || used.bindings) {
        files.add("storage/Pending.cs");
    }
    if (used.format) {
        files.add("text/Format.cs");
        files.add("numbers/NumberText.cs");
    }
    if (used.policies || used.managed || used.message || used.tasks || used.records || used.collections) {
        files.add("collections/Items.cs");
    }
    if (used.bounded) {
        files.add("sharing/Bounded.cs");
    }
    if (used.blocks || used.collections) {
        files.add("storage/Capacity.cs");
    }
    if (used.collections) {
        files.add("collections/Fixed.cs");
        files.add("collections/List.cs");
        files.add("collections/Slice.cs");
    }
    return move(files);
}

function tasks(used: Runtime, files: mut<string[]>): void {
    if (used.workers) {
        files.add("sharing/Entry.cs");
    }
    if (used.alarms) {
        files.add("async/Alarm.cs");
    }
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
        files.add("async/Registration.cs");
        files.add("async/Wait.cs");
        files.add("async/Outcome.cs");
        files.add("async/Task.cs");
        files.add("async/Background.cs");
        files.add("sharing/Uncaught.cs");
    }
}

function arrays(used: Runtime, files: mut<string[]>): void {
    if (used.managedArrays) {
        files.add("collections/ManagedArrays.cs");
    }
    if (used.arrays) {
        files.add("collections/Arrays.cs");
    }
    if (used.textArrays) {
        files.add("collections/TextArrays.cs");
    }
}
