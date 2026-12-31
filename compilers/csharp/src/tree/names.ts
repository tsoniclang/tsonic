import { compareScalars } from "@base/text/text-order";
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

export class Imports {
    usingNames: Set<string>;
    usingClasses: Set<string>;
    bindings: Map<string, string>;
    constructor() {
        this.usingNames = new Set<string>();
        this.usingClasses = new Set<string>();
        this.bindings = new Map<string, string>();
    }

    bind(this: mut<Imports>, name: string, owner: string): void {
        const previous = this.bindings.get(name);
        this.bindings.set(name, previous === null || previous === owner ? owner : "");
    }

    directives(): string {
        let lines: string[] = [];
        for (const name of this.usingNames) {
            if (name !== "Tsonic.Generated") {
                insertUsing(lines, "using global::" + name + ";");
            }
        }
        return lines.len() === 0 ? "" : lines.join("\n") + "\n";
    }

    header(space: string, runtime: boolean): string {
        let lines: string[] = [];
        for (const name of this.usingNames) {
            if (name !== space) {
                insertUsing(lines, "using global::" + name + ";");
            }
        }
        if (space !== "Tsonic.Generated" && !this.usingNames.contains("Tsonic.Generated")) {
            insertUsing(lines, "using global::Tsonic.Generated;");
        }
        if (runtime) {
            insertUsing(lines, "using global::Tsonic.Runtime;");
        }
        for (const name of this.usingClasses) {
            insertUsing(lines, "using static global::" + name + ";");
        }
        if (lines.len() !== 0) {
            lines.push("");
        }
        return "namespace " + space + ";\n" + lines.join("\n") + "\n";
    }
}

function insertUsing(lines: mut<string[]>, item: string): void {
    let lo: uint32 = 0;
    let hi = lines.len();
    while (lo < hi) {
        const middle = lo + (hi - lo) / 2;
        if (compareScalars(lines[middle], item) < 0) {
            lo = middle + 1;
        } else {
            hi = middle;
        }
    }
    lines.push(item);
    for (let i = lines.len() - 1; i > lo; i -= 1) {
        lines[i] = lines[i - 1];
    }
    lines[lo] = item;
}
