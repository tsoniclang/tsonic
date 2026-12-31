// The types of the runtime. Generated code reads them without their namespace, so a class of the program
// with such a name gets a suffix. Members with such a name are left to Symbols.support.
// A test compares the list with the files of the runtime.
const runtimeNames: string =
    "Advance Arrays AsyncIterator BFloat Binding Block BorrowedRange BoundedJob Bounds CallbackOwner Capacity " +
    "Cell ChildGate Closed Cursor Dedicated Entry ErrorValue Execution Extent Fault Fixed FixedViews Flow Foreign ForeignValue Frame " +
    "Gate HandleCell IHostFailure Imported Interior Items Iterator Job ListBlock ListOps Loan Location Managed " +
    "ManagedArrays Native Number NumberText OwnedFixed Owner Pending PendingAction Place PlainItems " +
    "Producer PublishedAsyncValues PublishedCursor PublishedValues Ref ReferenceHandles Registration ReleaseItem " +
    "Root Scalar ScopeBody Slice SmallFloat Source StoredItems StoredValue Text TextArrays Turn UnionLoan Unit " +
    "Wait Wake Word Work";

export function reserveRuntime(taken: mut<Set<string>>): void {
    for (const name of runtimeNames.split(" ")) {
        taken.insert(name);
    }
}
