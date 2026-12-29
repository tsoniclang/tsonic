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

    add(this: mut<Arguments>, slot: Transport, waits: boolean, parameter: string): void {
        const i = this.inputs.count;
        const mutable = slot.mode === "ref ";
        const mode = mutable ? "ref " : "";
        this.publicInputs.add(`${mode}${slot.native} @${parameter}`);
        this.forward.add(`${mode}@${parameter}`);
        this.inputs.add(`${mode}${slot.native} a${i}`);
        if (slot.handleId !== null) {
            if (waits && slot.mode !== "") {
                this.waits = true;
            }
            this.leases.add(`        using var lease${i} = a${i}.Encoded_Cell.Acquire(${slot.mode !== "in "});`);
            const place = slot.kept
                ? `global::Tsonic.Runtime.Loan.Of(() => ref lease${i}.Value)`
                : `${slot.mode}lease${i}.Value`;
            this.args.add(slot.mode === "" ? `lease${i}.Take()` : place);
            if (mutable && slot.type.indirect) {
                this.writes.add(`            a${i} = ${slot.native}.Encoded_Receive(lease${i}.Take());`);
            }
            return;
        }
        if (slot.mode === "span") {
            this.args.add(`a${i}`);
            return;
        }
        if (slot.mode === "writeSlice" || slot.mode === "readSlice") {
            if (waits) {
                this.waits = true;
            }
            this.locals.add(`        ${slot.type.keyword} t${i} = default;`);
            this.conversions.add(`            t${i} = global::Tsonic.Runtime.${slot.conversion}.Import(a${i});`);
            this.args.add(`t${i}.Part()`);
            this.ends.add(`            t${i}.End();`);
            if (slot.mode === "writeSlice") {
                this.writes.add(
                    `            global::Tsonic.Runtime.${slot.conversion}.Export(t${i}).CopyTo(a${i}, 0);`,
                );
            }
            return;
        }
        const width = slot.extent;
        if (!slot.type.block && width !== null) {
            this.conversions.add(
                `            if (a${i} >= ${width}U) throw new global::System.ArgumentOutOfRangeException("${parameter}");`,
            );
        }
        if (waits && slot.conversion === "LentDelegate") {
            this.waits = true;
        }
        if (slot.mode === "ref " && slot.native === slot.type.keyword && slot.conversion.isEmpty) {
            this.args.add(`ref a${i}`);
            return;
        }
        const type = slot.type.keyword;
        if (!slot.kept && slot.native === type && slot.armIndex === 0 && slot.conversion.isEmpty) {
            this.args.add(`${slot.mode}a${i}`);
            return;
        }
        if (waits && slot.mode !== "") {
            this.waits = true;
        }
        const name = slot.kept ? `t${i}.Value` : `t${i}`;
        if (slot.kept) {
            this.locals.add(`        var t${i} = new Cell<${type}>(default!);`);
        } else {
            this.locals.add(`        ${type} t${i} = default!;`);
        }
        const source =
            slot.conversion === "LentDelegate" ? `global::Tsonic.Runtime.Binding.Lend(a${i})` : returned(slot, `a${i}`);
        this.conversions.add(`            ${name} = ${source};`);
        if (slot.type.storage()) {
            this.ends.add(`            ${name}.End();`);
        }
        if (mutable) {
            this.writes.add(`            a${i} = ${converted(slot, name)};`);
        }
        if (slot.type.union && slot.mode === "in ") {
            this.args.add(`global::Tsonic.Runtime.UnionLoan.From(global::Tsonic.Runtime.Loan.Snapshot(${name}))`);
        } else if (slot.kept) {
            this.args.add(`global::Tsonic.Runtime.Loan.Of(t${i})`);
        } else if (slot.type.storage() && slot.mode === "" && slot.conversion !== "LentDelegate") {
            this.args.add(`${name}.Take()`);
        } else {
            this.args.add(`${slot.mode}${name}`);
        }
    }
}

// Only the forwarder lives among user types. The implementation sees
// the native types of this program without a competing public spelling.
class Output {
    api: string[];
    calls: string[];
    readonly notices: borrow<Notices, notices>;
    constructor(space: string, runtime: boolean, notices: Notices) {
        this.notices = notices;
        this.api = ["using Encoded_Program = global::Tsonic.Generated;", `namespace ${space} {`];
        this.calls = ["namespace Tsonic.Generated {"];
        if (runtime) {
            this.calls.add("using global::Tsonic.Runtime;");
        }
        this.calls.add("internal static class ExportCalls {");
    }
}

function method(symbols: Symbols, output: mut<Output>, row: Publication, hosted: boolean, index: uint32): void {
    let plan = new Arguments();
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        plan.add(row.inputs[i], row.waits && !row.inlineTask, row.parameters[i]);
        const marker = output.notices.parameters.get(`${row.id}/${i}`);
        if (marker !== null) {
            plan.publicInputs[i] = marker + plan.publicInputs[i];
        }
    }
    const prefix = plan.waits ? "async " : "";
    const target = `Encoded_Call${index}`;
    const result = signature(row);
    output.api.add(
        `    public static ${result} @${row.native}(${plan.publicInputs.join(", ")}) => Encoded_Program.ExportCalls.${target}(${plan.forward.join(", ")});`,
    );
    output.calls.add(`    internal static ${prefix}${result} ${target}(${plan.inputs.join(", ")})`);
    output.calls.add("    {");
    if (hosted) {
        output.calls.add("        global::Tsonic.Runtime.Loop.Current.CheckContext();");
    }
    for (const lease of plan.leases) {
        output.calls.add(lease);
    }
    for (const local of plan.locals) {
        output.calls.add(local);
    }
    if (plan.ends.count !== 0) {
        output.calls.add("        try {");
    }
    for (const convert of plan.conversions) {
        output.calls.add(convert);
    }
    if (plan.writes.count !== 0) {
        output.calls.add("            try {");
    }
    const call = `M0.${symbols.method(row.id)}(${plan.args.join(", ")})`;
    const transfer = row.result.handleId !== null;
    const exported = transfer
        ? `${row.result.native}.Encoded_Receive(result)`
        : converted(row.result, row.readResult && !row.result.type.scalar ? "result.Value" : "result");
    const empty = row.result.native === "void";
    if (row.waits) {
        const method = empty ? "Publish" : `Publish<${row.result.native}>`;
        const task = `${call}.${method}(static result => ${exported}${transfer ? ", true" : ""})`;
        if (!plan.waits) {
            output.calls.add(`            return ${task};`);
        } else {
            output.calls.add(`            ${empty ? "" : "return "}await ${task}.ConfigureAwait(false);`);
        }
    } else if (empty) {
        output.calls.add(`            ${call};`);
    } else {
        output.calls.add(`            var result = ${call};`);
        if (!transfer && row.result.type.storage() && !row.readResult) {
            output.calls.add(`            try { return ${exported}; } finally { result.End(); }`);
        } else {
            output.calls.add(`            return ${exported};`);
        }
    }
    if (plan.writes.count !== 0) {
        output.calls.add("            } finally {");
        for (const write of plan.writes) {
            output.calls.add(write);
        }
        output.calls.add("            }");
    }
    if (plan.ends.count !== 0) {
        output.calls.add("        } finally {");
        for (let i = plan.ends.count; i !== 0; i -= 1) {
            output.calls.add(plan.ends[i - 1]);
        }
        output.calls.add("        }");
    }
    output.calls.add("    }");
}

export function library(
    symbols: Symbols,
    namespaceName: string,
    rows: Publication[],
    hosted: Set<uint32>,
    notices: Notices,
): string {
    let output = new Output(namespaceName, symbols.runtime, notices);
    if (hosted.count !== 0) {
        output.api.add("public static class Host {");
        output.api.add(
            `    public static void Run(global::System.Func<${tasks}> entry) => global::Tsonic.Runtime.Host.Run(entry);`,
        );
        output.api.add("}");
    }
    let handles = new Set<uint32>();
    for (const row of rows) {
        handle(output.api, handles, row.result, notices);
        for (const input of row.inputs) {
            handle(output.api, handles, input, notices);
        }
    }
    let owners = new Set<string>();
    for (const row of rows) {
        if (!owners.add(row.owner)) {
            continue;
        }
        output.api.add(`public static class ${row.owner.startsWith("@") ? "" : "@"}${row.owner}`);
        output.api.add("{");
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const item: borrow<Publication> = rows[i];
            if (item.owner !== row.owner) {
                continue;
            }
            const notice = notices.methods.get(item.id);
            if (notice !== null && !notice.isEmpty) {
                output.api.add("    " + notice);
            }
            method(symbols, output, item, hosted.has(item.id), i);
        }
        output.api.add("}");
    }
    output.calls.add("}");
    projections(symbols, output.api, output.calls, rows, notices);
    output.api.add("}");
    output.calls.add("}");
    return output.api.join("\n") + "\n" + output.calls.join("\n") + "\n";
}

function handle(lines: mut<string[]>, seen: mut<Set<uint32>>, slot: Transport, notices: Notices): void {
    const id = slot.handleId;
    if (id === null || !seen.add(id)) {
        return;
    }
    const name = slot.spelling;
    lines.add(
        `${notices.types.get(slot.type.keyword) ?? ""}public sealed class ${name.startsWith("@") ? "" : "@"}${name} : global::System.IDisposable {`,
    );
    lines.add(`    private ${name}() {}`);
    const type = slot.type.indirect ? "global::Tsonic.Runtime.Owner" : "Encoded_Program." + typeName(slot.type);
    const gate = slot.type.indirect ? ", global::Tsonic.Runtime.ReferenceHandles.Gate" : "";
    lines.add(
        `    internal global::Tsonic.Runtime.HandleCell<${type}> Encoded_Cell { get; } = new(nameof(${name})${gate});`,
    );
    if (slot.type.indirect) {
        lines.add(
            `    internal static ${name} Encoded_Receive(${type} value) => global::Tsonic.Runtime.ReferenceHandles.Receive(value, static () => new ${name}(), static item => item.Encoded_Cell);`,
        );
    } else {
        lines.add(`    internal static ${name} Encoded_Receive(${type} value) {`);
        lines.add(`        var item = new ${name}();`);
        lines.add("        item.Encoded_Cell.Attach(value);");
        lines.add("        return item;");
        lines.add("    }");
    }
    lines.add("    public void Dispose() {");
    lines.add(`        if (Encoded_Cell.Detach(out var value)) Encoded_Program.M0.R${id}.End(ref value);`);
    lines.add("    }");
    lines.add("}");
}
