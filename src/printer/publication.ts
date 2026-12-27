import type { Notices } from "./attribute.js";
import { typeName } from "./types.js";
import { projections } from "./projection.js";
import { converted, returned } from "./native.js";
import type { Transport } from "../tree/binding.js";
import type { Publication } from "../tree/publication.js";

const tasks = "global::System.Threading.Tasks.Task";

function signature(row: Publication): string {
    const result = row.result.native;
    if (!row.waits) return result;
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
    pins: string[];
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
        this.pins = [];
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
            if (waits && slot.mode !== "") this.waits = true;
            this.leases.add(`        using var lease${i} = a${i}.Cell.Acquire(${slot.mode !== "in "});`);
            this.args.add(slot.mode === "" ? `lease${i}.Take()` : `${slot.mode}lease${i}.Value`);
            if (mutable && slot.type.indirect) this.writes.add(`            a${i} = ${slot.native}.Receive(lease${i}.Take());`);
            return;
        }
        if (slot.mode === "span") {
            this.pins.add(`        fixed (${slot.scalar.keyword}* p${i} = a${i})`);
            this.args.add(`new ${slot.type.keyword}(p${i}, (uint)a${i}.Length)`);
            return;
        }
        if (slot.mode === "writeSlice" || slot.mode === "readSlice") {
            if (waits) this.waits = true;
            this.locals.add(`        ${slot.type.keyword} t${i} = default;`);
            this.conversions.add(`            t${i} = ${slot.conversion}.Import(a${i});`);
            this.args.add(`t${i}.Part()`);
            this.ends.add(`            t${i}.End();`);
            if (slot.mode === "writeSlice") this.writes.add(`            ${slot.conversion}.Export(t${i}).CopyTo(a${i}, 0);`);
            return;
        }
        const width = slot.extent;
        if (!slot.type.block && width !== null) {
            this.conversions.add(`            if (a${i} >= ${width}U) throw new global::System.ArgumentOutOfRangeException("${parameter}");`);
        }
        if (waits && slot.conversion === "LentDelegate") this.waits = true;
        const stable = waits && slot.mode !== "";
        if (!stable && !slot.type.storage() && slot.armIndex === 0 && slot.type.keyword !== "BFloat" && !slot.conversion.startsWith("Projection")) {
            if (mutable) {
                this.pins.add(`        fixed (${slot.type.keyword}* p${i} = &a${i})`);
                this.args.add(`ref *p${i}`);
            } else this.args.add(`${slot.mode}a${i}`);
            return;
        }
        const type = slot.type.keyword;
        const name = stable ? `t${i}.Data<${type}>()` : `t${i}`;
        if (stable) {
            this.waits = true;
            this.locals.add(`        Owner t${i} = Owner.Create<${type}>();`);
            this.ends.add(`            t${i}.End();`);
        } else this.locals.add(`        ${type} t${i} = default;`);
        const source = slot.conversion === "LentDelegate" ? `Binding.Lend(a${i})` : returned(slot, `a${i}`);
        this.conversions.add(`            ${name} = ${source};`);
        if (slot.type.storage()) this.ends.add(`            ${name}.End();`);
        if (mutable) this.writes.add(`            a${i} = ${converted(slot, name)};`);
        if (slot.type.union && slot.mode === "in ") this.args.add(`UnionLoan.Of(${name}.Tag, in ${name}.Data)`);
        else if (slot.type.storage() && slot.mode === "" && slot.conversion !== "LentDelegate") this.args.add(`${name}.Take()`);
        else this.args.add(`${slot.mode}${name}`);
    }
}

// Public argument names may hide any local, type or helper used for conversion.
// The reserved private name is outside the image of memberName.
function method(lines: mut<string[]>, row: Publication, hosted: boolean, notice: string, index: uint32): void {
    let plan = new Arguments();
    for (let i: uint32 = 0; i < row.inputs.count; i += 1) {
        plan.add(row.inputs[i], row.waits && !row.inlineTask, row.parameters[i]);
    }
    const prefix = plan.waits ? "async " : "";
    const target = `Encoded_Call${index}`;
    const result = signature(row);
    lines.add(`    ${notice}public static ${result} @${row.native}(${plan.publicInputs.join(", ")}) => ${target}(${plan.forward.join(", ")});`);
    lines.add(`    private static ${prefix}${result} ${target}(${plan.inputs.join(", ")})`);
    lines.add("    {");
    if (hosted) lines.add("        _ = Loop.Current;");
    for (const lease of plan.leases) lines.add(lease);
    for (const local of plan.locals) lines.add(local);
    if (plan.pins.count !== 0) {
        lines.add("        // Borrowed locations stay pinned through the synchronous call and writeback.");
        lines.add("        unsafe {");
    }
    for (const pin of plan.pins) lines.add(pin);
    if (plan.pins.count !== 0) lines.add("        {");
    if (plan.ends.count !== 0) lines.add("        try {");
    for (const convert of plan.conversions) lines.add(convert);
    if (plan.writes.count !== 0) lines.add("            try {");
    const call = `M0.F${row.id}(${plan.args.join(", ")})`;
    const transfer = row.result.handleId !== null;
    const exported = transfer ? `${row.result.native}.Receive(result)` : converted(row.result, row.readResult && !row.result.type.scalar ? "result.Value" : "result");
    const empty = row.result.native === "void";
    if (row.waits) {
        const method = empty ? "Publish" : `Publish<${row.result.native}>`;
        const task = `${call}.${method}(static result => ${exported}${transfer ? ", true" : ""})`;
        if (!plan.waits) lines.add(`            return ${task};`);
        else lines.add(`            ${empty ? "" : "return "}await ${task}.ConfigureAwait(false);`);
    } else if (empty) lines.add(`            ${call};`);
    else {
        lines.add(`            var result = ${call};`);
        if (!transfer && row.result.type.storage() && !row.readResult) lines.add(`            try { return ${exported}; } finally { result.End(); }`);
        else lines.add(`            return ${exported};`);
    }
    if (plan.writes.count !== 0) {
        lines.add("            } finally {");
        for (const write of plan.writes) lines.add(write);
        lines.add("            }");
    }
    if (plan.ends.count !== 0) {
        lines.add("        } finally {");
        for (let i = plan.ends.count; i !== 0; i -= 1) lines.add(plan.ends[i - 1]);
        lines.add("        }");
    }
    if (plan.pins.count !== 0) lines.add("        } }");
    lines.add("    }");
}

export function library(namespaceName: string, rows: Publication[], hosted: Set<uint32>, notices: Notices): string {
    let lines: string[] = ["using global::Tsonic.Generated;", `namespace ${namespaceName};`];
    if (hosted.count !== 0) {
        lines.add("public static class Host {");
        lines.add(`    public static void Run(global::System.Func<${tasks}> entry) => global::Tsonic.Generated.Host.Run(entry);`);
        lines.add("}");
    }
    let handles = new Set<uint32>();
    for (const row of rows) {
        handle(lines, handles, row.result, notices);
        for (const input of row.inputs) handle(lines, handles, input, notices);
    }
    projections(lines, rows, notices);
    let owners = new Set<string>();
    for (const row of rows) {
        if (!owners.add(row.owner)) continue;
        lines.add(`public static class ${row.owner.startsWith("@") ? "" : "@"}${row.owner}`);
        lines.add("{");
        for (let i: uint32 = 0; i < rows.count; i += 1) {
            const item: borrow<Publication> = rows[i];
            if (item.owner === row.owner) method(lines, item, hosted.has(item.id), notices.methods.get(item.id) ?? "", i);
        }
        lines.add("}");
    }
    return lines.join("\n") + "\n";
}

function handle(lines: mut<string[]>, seen: mut<Set<uint32>>, slot: Transport, notices: Notices): void {
    const id = slot.handleId;
    if (id === null || !seen.add(id)) return;
    const name = slot.native;
    lines.add(`${notices.types.get(slot.type.keyword) ?? ""}public sealed class ${name.startsWith("@") ? "" : "@"}${name} : global::System.IDisposable {`);
    lines.add(`    private ${name}() {}`);
    const type = typeName(slot.type);
    const gate = slot.type.indirect ? ", ReferenceHandles.Gate" : "";
    lines.add(`    internal HandleCell<${type}> Cell { get; } = new(nameof(${name})${gate});`);
    if (slot.type.indirect) {
        lines.add(`    internal static ${name} Receive(Owner value) => ReferenceHandles.Receive(value, static () => new ${name}(), static item => item.Cell);`);
    } else {
        lines.add(`    internal static ${name} Receive(${type} value) {`);
        lines.add(`        var item = new ${name}();`);
        lines.add("        item.Cell.Attach(value);");
        lines.add("        return item;");
        lines.add("    }");
    }
    lines.add("    public void Dispose() {");
    lines.add(`        if (Cell.Detach(out var value)) M0.R${id}.End(ref value);`);
    lines.add("    }");
    lines.add("}");
}
