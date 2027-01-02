import type { Runtime } from "../tree/catalog.js";

export function needsFault(used: Runtime): boolean {
    return (
        used.scalarUnits ||
        used.managed ||
        used.tasks ||
        used.pending ||
        used.bindings ||
        used.functions ||
        used.numbers ||
        used.faults ||
        used.collections ||
        used.boundary ||
        used.message
    );
}

export function runtimeFiles(used: Runtime): string[] {
    let files: string[] = [];
    if (used.blocks) {
        files.push("storage/Block.cs");
    }
    if (used.interiors) {
        files.push("storage/Interior.cs");
    }
    if (used.words) {
        files.push("storage/Word.cs");
    }
    if (used.scalarUnits) {
        files.push("numbers/Scalar.cs");
    }
    if (used.place) {
        files.push("storage/Place.cs");
    }
    if (used.managed) {
        files.push("storage/Managed.cs");
    }
    if (used.foreign) {
        files.push("storage/Foreign.cs");
    }
    if (used.foreignValue) {
        files.push("storage/ForeignValue.cs");
    }
    arrays(used, files);
    tasks(used, files);
    const faults = needsFault(used);
    if (faults) {
        files.push("Fault.cs");
        files.push("text/Boundary.cs");
    }
    if (used.numbers) {
        files.push("numbers/Number.cs");
    }
    if (used.message || used.tasks) {
        files.push("text/Message.cs");
    }
    if (used.small) {
        files.push("numbers/SmallFloat.cs");
    }
    const loans =
        used.tasks || used.addresses || used.bindings || used.functions || used.objects || used.records || used.foreign;
    if (used.readJoin) {
        files.push("storage/Ref.cs");
    }
    if (loans) {
        files.push("storage/Loan.cs");
        if (used.variants) {
            files.push("storage/Variant.cs");
        }
    }
    if (used.bindings) {
        files.push("storage/Binding.cs");
    }
    const functions = used.functions || used.bindings || used.tasks;
    if (functions) {
        files.push("storage/Callable.cs");
    }
    if (used.pending || functions) {
        files.push("storage/Pending.cs");
    }
    if (used.scalarReader) {
        files.push("text/Scalars.cs");
    }
    if (used.format) {
        files.push("text/Format.cs");
        files.push("numbers/NumberText.cs");
    }
    if (loans || used.answers || used.managed || used.message || used.collections) {
        files.push("collections/Items.cs");
        files.push("collections/Maybe.cs");
    }
    if (used.blocks || used.collections) {
        files.push("storage/Capacity.cs");
    }
    if (used.collections) {
        files.push("collections/Fixed.cs");
        files.push("collections/List.cs");
        files.push("collections/Slice.cs");
        if (used.longLists) {
            files.push("collections/LongList.cs");
        }
        if (used.pending) {
            files.push("collections/ListStep.cs");
        }
    }
    return move(files);
}

function tasks(used: Runtime, files: mut<string[]>): void {
    if (used.workers) {
        files.push("sharing/Entry.cs");
    }
    if (used.imports) {
        files.push("async/Imports.cs");
        files.push("async/Native.cs");
    }
    if (used.sequences) {
        files.push("async/Sequence.cs");
        files.push("async/AsyncSequence.cs");
    }
    if (used.publications) {
        files.push("async/Publication.cs");
    }
    if (used.tasks) {
        files.push("async/Closed.cs");
        files.push("async/Registration.cs");
        files.push("async/Wait.cs");
        files.push("async/Outcome.cs");
        files.push("async/Task.cs");
        files.push("async/Background.cs");
    }
}

function arrays(used: Runtime, files: mut<string[]>): void {
    if (used.managedArrays) {
        files.push("collections/ManagedArrays.cs");
    }
    if (used.arrays) {
        files.push("collections/Arrays.cs");
    }
    if (used.textArrays) {
        files.push("collections/TextArrays.cs");
    }
}
