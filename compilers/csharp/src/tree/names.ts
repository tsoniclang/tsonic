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
        if (lines[middle].compare(item) < 0) {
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
