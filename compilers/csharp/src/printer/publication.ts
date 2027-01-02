import { distinct } from "../tree/item.js";
import type { Symbols } from "./types.js";
import type { Notices } from "./attribute.js";
import { typeName } from "./types.js";
import { projections } from "./projection.js";
import { converted, returned } from "./native.js";
import type { Transport } from "../tree/binding.js";
import type { Publication } from "../tree/publication.js";

const tasks = "global::System.Threading.Tasks.Task";

function signature(row: Publication): string {
    const result = row.result.native;
    if (!row.waits) {
        return result;
    }
    return result === "void" ? tasks : `${tasks}<${result}>`;
}

class Arguments {
    inputs: string[];
    publicInputs: string[];
    forward: string[];
    args: string[];
    conversions: string[];
    ends: string[];
    writes: string[];
    leases: string[];
    locals: string[];
    waits: boolean;
    constructor() {
        this.inputs = [];
        this.publicInputs = [];
        this.forward = [];
        this.args = [];
        this.conversions = [];
        this.ends = [];
        this.writes = [];
        this.leases = [];
        this.locals = [];
        this.waits = false;
    }

    add(this: mut<Arguments>, symbols: Symbols, slot: Transport, waits: boolean, parameter: string): void {
        const i = this.inputs.len();
        const mutable = slot.mode === "ref ";
        const passed = slot.mode === "in " && slot.type.interior ? "ref " : slot.mode;
        const mode = mutable ? "ref " : "";
        this.publicInputs.push(`${mode}${slot.native} @${parameter}`);
        this.forward.push(`${mode}@${parameter}`);
        this.inputs.push(`${mode}${slot.native} a${i}`);
        if (slot.handleId !== null) {
            if (waits && slot.mode !== "") {
                this.waits = true;
            }
            this.leases.push(`        global::System.ArgumentNullException.ThrowIfNull(a${i});`);
            this.leases.push(`        using var lease${i} = a${i}.Encoded_Cell.Acquire(${slot.mode !== "in "});`);
            const place = slot.kept
                ? `${symbols.support("Loan")}.From(lease${i}, static place => ref place.Value)`
                : `${passed}lease${i}.Value`;
            this.args.push(slot.mode === "" ? `lease${i}.Take()` : place);
            if (mutable && slot.type.indirect) {
                this.writes.push(`            a${i} = ${slot.native}.Encoded_Receive(lease${i}.Take());`);
            }
            return;
        }
        if (slot.mode === "span") {
            this.args.push(`a${i}`);
            return;
        }
        if (slot.mode === "writeSlice" || slot.mode === "readSlice") {
            if (waits) {
                this.waits = true;
            }
            this.locals.push(`        ${slot.type.keyword} t${i} = default;`);
            this.conversions.push(`            t${i} = ${returned(symbols, slot, `a${i}`)};`);
            this.args.push(`t${i}.Part()`);
            this.ends.push(`            t${i}.End();`);
            if (slot.mode === "writeSlice") {
                this.writes.push(`            ${converted(symbols, slot, `t${i}`)}.CopyTo(a${i}, 0);`);
            }
            return;
        }
        const width = slot.extent;
        if (!slot.type.block && width !== null) {
            this.conversions.push(
                `            if (a${i} >= ${width}U) throw new global::System.ArgumentOutOfRangeException("${parameter}");`,
            );
        }
        if (waits && slot.conversion === "LentDelegate") {
            this.waits = true;
        }
        // A string of the caller can be null or malformed, so it is checked on its way in.
        const checked = slot.scalar.keyword === "string";
        if (
            !checked &&
            !slot.kept &&
            slot.mode === "ref " &&
            slot.native === slot.type.keyword &&
            slot.conversion.isEmpty()
        ) {
            this.args.push(`ref a${i}`);
            return;
        }
        const type = slot.type.keyword;
        if (
            !checked &&
            !slot.kept &&
            !(slot.type.union && slot.mode === "in ") &&
            slot.native === type &&
            slot.armIndex === 0 &&
            slot.conversion.isEmpty()
        ) {
            this.args.push(`${passed}a${i}`);
            return;
        }
        if (waits && slot.mode !== "") {
            this.waits = true;
        }
        const name = slot.kept ? `t${i}.Value` : `t${i}`;
        if (slot.kept) {
            this.locals.push(`        var t${i} = new Cell<${type}>(default!);`);
        } else {
            this.locals.push(`        ${type} t${i} = default!;`);
        }
        const source =
            slot.conversion === "LentDelegate"
                ? `${symbols.support("Binding")}.Lend(a${i})`
                : returned(symbols, slot, `a${i}`);
        this.conversions.push(`            ${name} = ${source};`);
        if (slot.type.storage()) {
            this.ends.push(`            ${name}${slot.type.operation("End")};`);
        }
        if (mutable) {
            this.writes.push(`            a${i} = ${converted(symbols, slot, name)};`);
        }
        if (slot.type.union && slot.mode === "in ") {
            this.args.push(`${symbols.support("UnionLoan")}.Snapshot(${name})`);
        } else if (slot.kept) {
            this.args.push(`${symbols.support("Loan")}.Of(t${i})`);
        } else if (slot.type.storage() && slot.mode === "" && slot.conversion !== "LentDelegate") {
            this.args.push(`${name}${slot.type.operation("Take")}`);
        } else {
            this.args.push(`${passed}${name}`);
        }
    }
}

// Only the forwarder lives among user types. The implementation sees
// the native types of this program without a competing public spelling.
class Output {
    api: string[];
    calls: string[];
    readonly notices: borrow<Notices, notices>;
    constructor(symbols: Symbols, notices: Notices) {
        this.notices = notices;
        this.api = ["using Encoded_Program = global::Tsonic.Generated;"];
        if (symbols.runtime) {
            this.api.push("using global::Tsonic.Runtime;");
        }
        this.calls = ["namespace Tsonic.Generated {", symbols.supportImports];
        this.calls.push("internal static class ExportCalls {");
    }
}

function method(symbols: Symbols, output: mut<Output>, row: Publication, index: uint32): void {
    let plan = new Arguments();
    if (!row.executor.isEmpty()) {
        let names = new Set<string>();
        for (const label of row.parameters) {
            names.insert(label);
        }
        const name = distinct("executor", names);
        plan.publicInputs.push(row.executor + " " + name);
        plan.forward.push(name);
        plan.inputs.push(row.executor + " executor");
        if (symbols.takesExecutor(row.id)) {
            plan.args.push("executor");
        }
    }
    const offset = plan.publicInputs.len();
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        plan.add(symbols, row.inputs[i], row.waits && !row.inlineTask, row.parameters[i]);
        const marker = output.notices.parameters.get(`${row.id}/${i}`);
        if (marker !== null) {
            plan.publicInputs[offset + i] = marker + plan.publicInputs[offset + i];
        }
    }
    const prefix = plan.waits ? "async " : "";
    const target = `Encoded_Call${index}`;
    const result = signature(row);
    output.api.push(
        `    public static ${result} @${row.native}(${plan.publicInputs.join(", ")}) => Encoded_Program.ExportCalls.${target}(${plan.forward.join(", ")});`,
    );
    output.calls.push(`    internal static ${prefix}${result} ${target}(${plan.inputs.join(", ")})`);
    output.calls.push("    {");
    for (const lease of plan.leases) {
        output.calls.push(lease);
    }
    for (const local of plan.locals) {
        output.calls.push(local);
    }
    if (plan.ends.len() !== 0) {
        output.calls.push("        try {");
    }
    for (const convert of plan.conversions) {
        output.calls.push(convert);
    }
    if (plan.writes.len() !== 0) {
        output.calls.push("            try {");
    }
    const call = `${symbols.applied(row.id)}(${plan.args.join(", ")})`;
    const transfer = row.result.handleId !== null;
    if (row.result.needsFrame) {
        output.calls.push(
            `            global::System.Action<global::Tsonic.Runtime.Root, bool> admit = ${symbols.admission()};`,
        );
    }
    const exported = transfer
        ? `${row.result.native}.Encoded_Receive(result)`
        : converted(symbols, row.result, "result");
    const empty = row.result.native === "void";
    if (row.waits) {
        const method = empty ? "Publish" : `Publish<${row.result.native}>`;
        const admit = row.result.needsFrame ? "admit" : symbols.admission();
        const capture = row.result.needsFrame ? "" : "static ";
        const task = `${call}.${method}(${admit}, ${capture}result => ${exported}${transfer ? ", true" : ""})`;
        if (!plan.waits) {
            output.calls.push(`            return ${task};`);
        } else {
            output.calls.push(`            ${empty ? "" : "return "}await ${task}.ConfigureAwait(false);`);
        }
    } else if (empty) {
        output.calls.push(`            ${call};`);
    } else {
        output.calls.push(`            var result = ${call}${row.descriptorResult ? ".Value" : ""};`);
        if (!transfer && row.result.type.storage() && !row.readResult) {
            output.calls.push(
                `            try { return ${exported}; } finally { result${row.result.type.operation("End")}; }`,
            );
        } else {
            output.calls.push(`            return ${exported};`);
        }
    }
    if (plan.writes.len() !== 0) {
        output.calls.push("            } finally {");
        for (const write of plan.writes) {
            output.calls.push(write);
        }
        output.calls.push("            }");
    }
    if (plan.ends.len() !== 0) {
        output.calls.push("        } finally {");
        for (let i = plan.ends.len(); i !== 0; i -= 1) {
            output.calls.push(plan.ends[i - 1]);
        }
        output.calls.push("        }");
    }
    output.calls.push("    }");
}

export function library(symbols: Symbols, namespaceName: string, rows: Publication[], notices: Notices): string {
    let output = new Output(symbols, notices);
    let handles = new Set<uint32>();
    for (const row of rows) {
        handle(output.api, handles, row.result, notices, symbols);
        for (const input of row.inputs) {
            handle(output.api, handles, input, notices, symbols);
        }
    }
    let owners = new Set<string>();
    for (const row of rows) {
        if (!owners.insert(row.owner)) {
            continue;
        }
        const path = row.owner.split(".");
        const file = path[path.len() - 1];
        const directory = row.owner.slice(row.owner.start(), row.owner.findLast(".") ?? row.owner.start());
        const space = directory.isEmpty() ? namespaceName : namespaceName + "." + directory;
        output.api.push(`namespace ${space} {`);
        output.api.push(`public static class ${file.startsWith("@") ? "" : "@"}${file}`);
        output.api.push("{");
        for (let i: uint32 = 0; i < rows.len(); i += 1) {
            const item: borrow<Publication> = rows[i];
            if (item.owner !== row.owner) {
                continue;
            }
            const notice = notices.methods.get(item.id);
            if (notice !== null && !notice.isEmpty()) {
                output.api.push("    " + notice);
            }
            method(symbols, output, item, i);
        }
        output.api.push("}");
        output.api.push("}");
    }
    output.calls.push("}");
    projections(symbols, output.api, output.calls, rows, notices);
    output.calls.push("}");
    return output.api.join("\n") + "\n" + output.calls.join("\n") + "\n";
}

// One policy ends a type with cleanup. A generic struct ends itself. Plain data has nothing to end.
function handleEnd(symbols: Symbols, slot: Transport, id: uint32): string | null {
    const policy: borrow<string | null> = symbols.executor.endNames.get(id);
    if (policy !== null) {
        return `Encoded_Program.CompilerServices.Release${policy}.End(ref value)`;
    }
    return slot.type.storage() ? symbols.spelling(slot.type.endOf("value", "")) : null;
}

function handle(
    lines: mut<string[]>,
    seen: mut<Set<uint32>>,
    slot: Transport,
    notices: Notices,
    symbols: Symbols,
): void {
    const id = slot.handleId;
    if (id === null || !seen.insert(id)) {
        return;
    }
    const name = slot.spelling;
    const full = slot.native.split("global::")[1];
    const space = full.slice(full.start(), full.findLast(".") ?? full.start());
    lines.push(`namespace ${space} {`);
    lines.push(
        `${notices.types.get(slot.type.keyword) ?? ""}public sealed class ${name.startsWith("@") ? "" : "@"}${name} : global::System.IDisposable {`,
    );
    lines.push(`    private ${name}() {}`);
    const type = symbols.modules.qualified(typeName(slot.type));
    const gate = slot.type.indirect ? ", global::Tsonic.Runtime.ReferenceHandles.Gate" : "";
    lines.push(
        `    internal global::Tsonic.Runtime.HandleCell<${type}> Encoded_Cell { get; } = new(nameof(${name})${gate});`,
    );
    if (slot.type.indirect) {
        lines.push(
            `    internal static ${name} Encoded_Receive(${type} value) => global::Tsonic.Runtime.ReferenceHandles.Receive(value, static () => new ${name}(), static item => item.Encoded_Cell);`,
        );
    } else {
        lines.push(`    internal static ${name} Encoded_Receive(${type} value) {`);
        lines.push(`        var item = new ${name}();`);
        lines.push("        item.Encoded_Cell.Attach(value);");
        lines.push("        return item;");
        lines.push("    }");
    }
    const end = handleEnd(symbols, slot, id);
    lines.push("    public void Dispose() {");
    lines.push(
        end === null
            ? "        Encoded_Cell.Detach(out _);"
            : `        if (Encoded_Cell.Detach(out var value)) ${end};`,
    );
    lines.push("    }");
    lines.push("}");
    lines.push("}");
}
