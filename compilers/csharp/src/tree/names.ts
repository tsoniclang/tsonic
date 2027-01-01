export class Imports {
    usingNames: Set<string>;
    usingClasses: Set<string>;
    bindings: Map<string, string>;
    products: Map<string, string>;
    declared: Map<string, string>;
    aliases: Map<string, string>;
    visible: Set<string>;
    referencedSupport: Set<string>;
    runtimeAlias: string;
    roots: Set<string>;
    constructor() {
        this.usingNames = new Set<string>();
        this.usingClasses = new Set<string>();
        this.bindings = new Map<string, string>();
        this.products = new Map<string, string>();
        this.declared = new Map<string, string>();
        this.aliases = new Map<string, string>();
        this.visible = new Set<string>();
        this.runtimeAlias = "";
        this.referencedSupport = new Set<string>();
        this.roots = new Set<string>();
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
        for (const alias of this.aliases) {
            insertUsing(
                lines,
                "using " +
                    alias.value +
                    " = global::" +
                    this.products[alias.key] +
                    "." +
                    (this.declared.get(alias.key) ?? alias.key) +
                    ";",
            );
        }
        return lines.len() === 0 ? "" : lines.join("\n") + "\n";
    }

    spelling(type: string): string {
        if (this.aliases.len() === 0 && this.declared.len() === 0) {
            return type;
        }
        const direct = this.aliases.get(type) ?? this.declared.get(type);
        if (direct !== null) {
            return direct;
        }
        if (!type.contains("<") && !type.contains(" ") && !type.contains("?") && !type.contains("[")) {
            return type;
        }
        let result = "";
        for (const part of nameParts(type)) {
            result += this.aliases.get(part) ?? this.declared.get(part) ?? part;
        }
        return result;
    }

    private path(name: string): string {
        const pieces = name.split(".");
        return this.roots.contains(pieces[0]) ? "global::" + name : name;
    }

    header(space: string, runtime: boolean): string {
        let lines: string[] = [];
        if (runtime && !this.runtimeAlias.isEmpty()) {
            insertUsing(lines, "using " + this.runtimeAlias + " = global::Tsonic.Runtime;");
        }
        for (const name of this.usingNames) {
            if (name !== space) {
                insertUsing(lines, "using " + this.path(name) + ";");
            }
        }
        if (space !== "Tsonic.Generated" && !this.usingNames.contains("Tsonic.Generated")) {
            insertUsing(lines, "using " + this.path("Tsonic.Generated") + ";");
        }
        for (const name of this.usingClasses) {
            insertUsing(lines, "using static " + this.path(name) + ";");
        }
        for (const alias of this.aliases) {
            const target = this.products[alias.key] + "." + (this.declared.get(alias.key) ?? alias.key);
            insertUsing(lines, "using " + alias.value + " = " + this.path(target) + ";");
        }
        if (lines.len() !== 0) {
            lines.push("");
        }
        return (runtime ? "using Tsonic.Runtime;\n" : "") + "namespace " + space + ";\n" + lines.join("\n") + "\n";
    }
}

// The names in a written type and the signs between them, in their order.
export function nameParts(type: string): string[] {
    let parts: string[] = [];
    let name = "";
    for (const character of type) {
        const c = character.code;
        const unit = fromCode(c) ?? "";
        if (c === 60 || c === 62 || c === 44 || c === 91 || c === 93 || c === 32 || c === 63) {
            parts.push(name);
            parts.push(unit);
            name = "";
        } else {
            name += unit;
        }
    }
    parts.push(name);
    return move(parts);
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
