import { functionCall } from "./runtime/callable.js";
import { type Type } from "../tree/type.js";
import { printRawCall } from "./machine/pointer.js";
import type { Symbols } from "./types.js";
import { type Adapter, Transport } from "../tree/binding.js";
import { printForeign } from "./foreign.js";
import { printRuntime } from "./runtime/operations.js";
import { typeName } from "./types.js";

function absentTest(type: Type, name: string): string {
    return type.optional
        ? `!${name}.HasValue`
        : type.lentOptional
          ? `global::Tsonic.Runtime.Absent.Is(in ${name})`
          : `${name}.Tag == 0`;
}

function presentPart(symbols: Symbols, input: Transport, name: string): string {
    return input.type.optional
        ? `${name}.Item`
        : input.type.lentOptional
          ? name
          : `${name}.Data.${symbols.arm(input.armIndex)}`;
}

export function converted(symbols: Symbols, input: Transport, name: string): string {
    if (input.conversion === "Transfer") {
        return input.type.taken(name);
    }
    if (input.conversion === "Descriptor") {
        return name;
    }
    if (input.conversion === "ClrScalar") {
        return `checked((${input.spelling})${name})`;
    }
    if (input.conversion.startsWith("Projection")) {
        return `${input.conversion}.Export(${name}${input.needsFrame ? ", admit" : ""})`;
    }
    if (input.conversion === "PublicError") {
        if (input.armIndex === 0) {
            return `${name}.Export()`;
        }
        return `(${absentTest(input.type, name)} ? null : ${presentPart(symbols, input, name)}.Export())`;
    }
    if (input.conversion === "TextInput") {
        return name;
    }
    if (input.conversion === "ByteInput") {
        return `new ${symbols.support("Arrays")}.Input(${name}.Part())`;
    }
    if (input.conversion === "Exception") {
        return `${name}.Exception`;
    }
    if (input.type.view && input.conversion === "Arrays") {
        return `${symbols.support("Arrays")}.Export(${name})`;
    }
    if (input.conversion === "Enumerator") {
        return `${name}.Publish()`;
    }
    if (input.type.brain()) {
        return `(float)(double)${name}`;
    }
    const keyword = input.scalar.keyword;
    if (input.conversion === "Inline") {
        return `${name}.Data`;
    }
    if (!input.type.inlineStorage.isEmpty() && input.conversion === "TextArrays") {
        return `${symbols.support("TextArrays")}.Export(${name}.ReadPart())`;
    }
    if (!input.type.inlineStorage.isEmpty()) {
        return `${name}.Export()`;
    }
    if (input.type.block && input.conversion === "Range") {
        return `${name}.Part().Range()`;
    }
    if (input.conversion === "ManagedArrays") {
        return `${symbols.support("ManagedArrays")}.Export<${input.spelling}>(${name})`;
    }
    if (input.type.block) {
        return `${symbols.support(input.conversion)}.Export(${name})`;
    }
    if (keyword === "object") {
        const suffix = input.type.nullable() ? "?" : "";
        return `((${input.spelling}${suffix})${name})`;
    }
    if (input.scalar.foreign() && input.armIndex === 0) {
        return input.scalar.foreignValue ? `${name}.Value` : `${name}.As<${input.native}>()`;
    }
    if (input.type.view) {
        return `${name}.${input.conversion}()`;
    }
    if (input.armIndex === 0 || input.type.nullable()) {
        return input.conversion + name;
    }
    const read = input.scalar.scalar ? "Read" : "As";
    const arm = input.type.unionLoan ? `${name}.${read}<${keyword}>()` : presentPart(symbols, input, name);
    if (input.scalar.block) {
        return `(${absentTest(input.type, name)} ? null : ${symbols.support(input.conversion)}.Export(${arm}))`;
    }
    if (input.scalar.foreign()) {
        const owned = input.scalar.foreignValue ? `(${input.native}?)${arm}.Value` : `${arm}.As<${input.native}>()`;
        return `(${absentTest(input.type, name)} ? null : ${owned})`;
    }
    const present = keyword === "string" ? arm : `(${keyword}?)${arm}`;
    return `(${absentTest(input.type, name)} ? null : ${present})`;
}

export function returned(symbols: Symbols, output: Transport, call: string): string {
    if (output.conversion === "Descriptor") {
        return call;
    }
    if (output.conversion === "ClrScalar") {
        return `checked((${symbols.spelling(output.scalar.keyword)})${call})`;
    }
    if (output.conversion.startsWith("Projection")) {
        return `${output.conversion}.Import(${call})`;
    }
    if (output.conversion === "PublicError") {
        if (output.armIndex === 0) {
            return `${symbols.support("ErrorValue")}.Import(${call} ?? throw new global::System.ArgumentNullException())`;
        }
        return `${presentFrom(symbols, output.type)}(${symbols.support("ErrorValue")}.Optional(${call}))`;
    }
    if (output.conversion === "TextLoan") {
        return `a0.Borrow(${call})`;
    }
    if (output.conversion === "Delegate") {
        return output.type.callable
            ? `CompilerServices.Imported${output.callback ?? 0}.From(${call})`
            : `${symbols.support("Binding")}.Import(${call})`;
    }
    if (output.conversion === "Enumerator") {
        return `${symbols.spelling(output.type.keyword)}.Import(${call})`;
    }
    if (output.type.brain()) {
        return `${symbols.support("SmallFloat")}.ToBFloat((double)${call})`;
    }
    if (output.conversion === "Range") {
        return `${typeName(output.type)}.Restore(${call})`;
    }
    if (output.conversion === "Adopt") {
        const count = output.extent;
        const extent = count === null ? "" : `, ${count}U`;
        return `${typeName(output.type)}.${output.conversion}(${call}${extent})`;
    }
    if (output.conversion === "Inline") {
        return `${presentFrom(symbols, output.type)}(${call})`;
    }
    if (output.type.emptyArray && output.conversion === "TextArrays") {
        return `${symbols.support("TextArrays")}.Empty(${call})`;
    }
    if (!output.type.inlineStorage.isEmpty() && output.conversion === "TextArrays") {
        return `${symbols.support("TextArrays")}.FixedImport<${output.type.inlineStorage}>(${call})`;
    }
    if (!output.type.inlineStorage.isEmpty()) {
        return `${symbols.spelling(output.type.keyword)}.Import(${call})`;
    }
    if (output.conversion === "Owners") {
        return `${symbols.spelling(output.type.keyword)}.ImportOwners(${call}, static x => ${symbols.spelling(output.scalar.keyword)}.Create(x))`;
    }
    if (output.type.block) {
        const extent = output.extent;
        const count = extent === null ? "" : `, ${extent}U`;
        const managed = output.conversion === "ManagedArrays";
        const copy = `${symbols.support(output.conversion)}.${managed ? "Import" : "Copy"}(${call}${count})`;
        return managed ? copy : `${symbols.spelling(output.type.keyword)}.Adopt(${copy})`;
    }
    if (output.armIndex !== 0 && !output.scalar.inlineStorage.isEmpty()) {
        return `${presentFrom(symbols, output.type)}(${symbols.spelling(output.scalar.keyword)}.ImportOptional(${call}))`;
    }
    if (output.armIndex !== 0 && output.scalar.block) {
        const count = output.extent;
        const extent = count === null ? "" : `, ${count}U`;
        const copy = `${symbols.support(output.conversion)}.CopyOptional(${call}${extent})`;
        return `${presentFrom(symbols, output.type)}(${symbols.spelling(output.scalar.keyword)}.AdoptOptional(${copy}))`;
    }
    if (output.scalar.keyword === "object") {
        if (output.armIndex === 0) {
            const managed = `${symbols.support("Managed")}.Required(${call})`;
            return output.type.address ? `${symbols.support("Loan")}.Snapshot(${managed})` : managed;
        }
        return call;
    }
    if (output.scalar.foreign()) {
        if (output.armIndex === 0) {
            return `${symbols.spelling(output.scalar.keyword)}.Create(${call})`;
        }
        return `${presentFrom(symbols, output.type)}(${symbols.spelling(output.scalar.keyword)}.Optional(${call}))`;
    }
    if (output.type.nullable()) {
        return output.type.keyword === "string?"
            ? `${symbols.support("StringBoundary")}.ImportOptional(${call})`
            : call;
    }
    const text = output.scalar.keyword === "string";
    if (output.armIndex === 0) {
        return text ? `${symbols.support("StringBoundary")}.Import(${call})` : call;
    }
    return `${presentFrom(symbols, output.type)}(${call})`;
}

// Do all potentially failing argument conversions before releasing a
// provider handle. From that point the callee owns it, even on failure.
function transfer(input: Transport): boolean {
    return input.scalar.foreign() && input.mode === "" && !input.type.unionLoan;
}

function argument(symbols: Symbols, row: Adapter, input: Transport, name: string): string {
    const product = input.product;
    if (product === null) {
        return converted(symbols, input, name);
    }
    let parts: string[] = [];
    for (let i: uint32 = 0; i < row.products[product].len(); i += 1) {
        parts.push(
            argument(symbols, row, row.products[product][i], `${name}.${symbols.field(input.type.struct(), i)}`),
        );
    }
    return "(" + parts.join(", ") + ")";
}

function imported(symbols: Symbols, output: Transport, call: string): string {
    if (output.conversion !== "DelegateRecord") {
        return returned(symbols, output, call);
    }
    const owner = output.type.keyword;
    return `new ${owner} { ${symbols.field(output.type.struct(), 0)} = Imported${output.callback ?? 0}.From(${call}.Item1) }`;
}

// Import directly into the protected destination. A failing leaf must
// leave every earlier imported owner visible to the outer finally.
function importField(symbols: Symbols, row: Adapter, field: Transport, from: string, to: string): string {
    const product = field.product;
    if (product === null) {
        return `${to} = ${imported(symbols, field, from)};`;
    }
    let lines: string[] = [];
    for (let i: uint32 = 0; i < row.products[product].len(); i += 1) {
        const next = `${to}.${symbols.field(field.type.struct(), i)}`;
        lines.push(importField(symbols, row, row.products[product][i], `${from}.Item${i + 1}`, next));
    }
    return lines.join("\n        ");
}

// Bounded jobs enter ordinary dispatch. Copy the read binding only for the
// dynamic call. Transfer an owned binding at start, after the provider has
// reserved a place for the join. Until then the adapter still owns it.
function capability(
    symbols: Symbols,
    input: Transport,
    i: uint32,
    needed: boolean,
    inputs: mut<string[]>,
    before: mut<string[]>,
): boolean {
    const form = input.conversion;
    const callback = input.callback;
    if (callback === null) {
        return false;
    }
    if (form === "Fresh") {
        const token = "global::Tsonic.Runtime.Foreign.Create(token)";
        const call = functionCall(symbols, callback, `read${i}`, [token], needed ? "executor" : "");
        before.push(`var read${i} = a${i};`);
        before.push(`global::System.Action<${input.native}>? body${i} = token => ${call};`);
        inputs.push(`new global::Tsonic.Native.ScopeBody<${input.native}>(ref body${i})`);
        return true;
    }
    if (form !== "Receiver") {
        return false;
    }
    const unit = "global::Tsonic.Runtime.Unit";
    const worker = `global::Tsonic.Runtime.Dedicated<${unit}, global::Tsonic.Runtime.PlainItems<${unit}>>`;
    before.push(`global::System.Func<global::System.Action>? start${i} = () => {`);
    before.push(`    var job = ${input.type.taken(`a${i}`)};`);
    before.push(`    return ${worker}.StartScoped(() => {`);
    before.push(`        if (launch is null) ${functionCall(symbols, callback, "job", [], "")};`);
    before.push(`        else launch(${input.type.taken("job")});`);
    before.push("        return default;");
    before.push(`    }, () => ${input.type.ended("job")});`);
    before.push("};");
    inputs.push(`new global::Tsonic.Native.BoundedJob(ref start${i})`);
    return true;
}

function prepare(symbols: Symbols, row: Adapter, inputs: mut<string[]>, before: mut<string[]>): void {
    let any = false;
    for (const input of row.inputs) {
        if (transfer(input) || input.byReference) {
            any = true;
        }
    }
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        const callback = input.callback;
        const needed = callback !== null && symbols.executor.callback(callback);
        const caller = needed ? "executor, " : "";
        if (capability(symbols, input, i, needed, inputs, before)) {
            continue;
        }
        if (input.conversion === "Fields") {
            inputs.push(i === 0 && row.access === "instance" ? `fields${i}` : `ref fields${i}`);
            continue;
        }
        if (callback !== null && !input.entry.isEmpty()) {
            const owned = input.retained || symbols.callables.once.contains(callback);
            const prefix = input.retained ? "" : "using ";
            const binding = owned ? input.type.taken(`a${i}`) : `a${i}`;
            before.push(`${prefix}var cb${i} = new Entry${callback}(${binding}, ${owned});`);
            inputs.push(`new global::System.Action<${input.entry}>(cb${i}.Invoke)`);
            continue;
        }
        if (callback !== null && input.fresh) {
            before.push(`var cb${i} = new Job${callback}(${input.type.taken(`a${i}`)});`);
            inputs.push(`new ${input.native}(cb${i}.Invoke)`);
            continue;
        }
        if (callback !== null && input.conversion === "Delegates") {
            before.push(`var calls${i} = new ${input.native}[Capacity.Length(a${i}.Count())];`);
            before.push(
                `for (uint j = 0; j < calls${i}.Length; ++j) calls${i}[j] = new Callback${callback}(${caller}${input.scalar.taken(`a${i}.Element(j)`)}, true).Invoke;`,
            );
            inputs.push(`calls${i}`);
            continue;
        }
        if (callback !== null && input.conversion === "DelegateRecord") {
            before.push(
                `using var cb${i} = new Callback${callback}(${caller}${input.scalar.taken(`a${i}.${symbols.field(input.type.struct(), 0)}`)}, true);`,
            );
            inputs.push(`new global::System.ValueTuple<${input.native}>(new ${input.native}(cb${i}.Invoke))`);
            continue;
        }
        if (callback !== null) {
            // The call of a function that runs once ends it. So the delegate takes it and ends it if no call came.
            const own = input.retained || symbols.callables.once.contains(callback);
            const binding = own ? input.type.taken(`a${i}`) : `a${i}`;
            const prefix = input.retained ? "" : "using ";
            before.push(`${prefix}var cb${i} = new Callback${callback}(${caller}${binding}, ${own});`);
            inputs.push(`new ${input.native}(cb${i}.Invoke)`);
            continue;
        }
        if (input.scalar.foreignValue && input.mode !== "") {
            const place = `a${i}.${input.mode === "ref " ? "Value" : "Read"}`;
            inputs.push(i === 0 && row.access.startsWith("instance") ? place : input.mode + place);
            continue;
        }
        const expression = argument(symbols, row, input, `a${i}`);
        if (
            !any ||
            input.conversion === "ref " ||
            (i === 0 && row.access.startsWith("instance") && input.mode === "ref ")
        ) {
            inputs.push(expression);
        } else {
            if (input.byReference && expression === `a${i}`) {
                inputs.push(`in a${i}`);
            } else {
                before.push(`var v${i} = ${expression};`);
                inputs.push(input.byReference ? `in v${i}` : `v${i}`);
            }
        }
    }
    if (!any) {
        return;
    }
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        if (!transfer(input)) {
            continue;
        }
        if (input.armIndex === 0) {
            before.push(`a${i}.Detach();`);
        } else {
            const part = input.type.optional ? `a${i}.Value` : presentPart(symbols, input, `a${i}`);
            before.push(`if (!(${absentTest(input.type, `a${i}`)})) ${part}.Detach();`);
        }
    }
}

function instance(row: Adapter, inputs: string[]): string {
    const name = row.name;
    const first = inputs[0];
    if (row.access === "instance:read" || row.access === "instance:field") {
        return `${first}.${name}`;
    }
    if (row.access === "instance:write") {
        return `${first}.${name} = ${inputs[1]}`;
    }
    if (row.access === "instance:index:get" || row.access === "instance:array:get") {
        return `${first}[${inputs.slice(1).join(", ")}]`;
    }
    if (row.access === "instance:index:set" || row.access === "instance:array:set") {
        const last = inputs.len() - 1;
        return `${first}[${inputs.slice(1, last).join(", ")}] = ${inputs[last]}`;
    }
    if (row.access === "instance:array:length") {
        return `${first}.Length`;
    }
    if (row.access === "instance:array:toList") {
        return first;
    }
    let args: string[] = [];
    for (let i: uint32 = 1; i < inputs.len(); i += 1) {
        args.push(inputs[i]);
    }
    return `${inputs[0]}.${name}(${args.join(", ")})`;
}

function outType(value: Transport): string {
    const name = value.scalar.keyword;
    const spelled = name === "object" ? value.spelling : name;
    return value.armIndex === 0 ? spelled : spelled + "?";
}

function collect(symbols: Symbols, row: Adapter, call: string, before: mut<string[]>): string {
    const last = row.outputs[row.outputs.len() - 1];
    before.push((last.returned ? "var returned = " : "") + call + ";");
    if (last.member === null) {
        return imported(symbols, last.transport, "out0");
    }
    const product = row.result.type;
    before.push(`var record = new ${product.keyword}();`);
    if (product.storage()) {
        before.push("try {");
    }
    for (let i: uint32 = 0; i < row.outputs.len(); i += 1) {
        const slot = row.outputs[i];
        const member = slot.member;
        if (member === null) {
            throw new Error("Missing output record field");
        }
        const named = row.result.conversion === "ConstructFields";
        const field = named ? row.result.spelling.split(",")[i] : "";
        if (named && field.isEmpty()) {
            continue;
        }
        const source = named
            ? "returned.@" + field
            : !slot.returned
              ? `out${i}`
              : slot.position === 0
                ? "returned"
                : `returned.Item${slot.position}`;
        before.push(
            importField(symbols, row, slot.transport, source, `record.${symbols.field(product.struct(), member)}`),
        );
    }
    if (!product.storage()) {
        return "record";
    }
    before.push(`return ${product.taken("record")};`);
    before.push(`} finally { ${product.ended("record")}; }`);
    return "";
}

function callResult(symbols: Symbols, row: Adapter, call: string): string {
    const output = row.result;
    const part = output.taskPart;
    if (part === null) {
        return imported(symbols, output, call);
    }
    let value = new Transport(output.scalar, part, output.armIndex, "");
    value.conversion = output.conversion;
    value.extent = output.extent;
    const convert = output.scalar.keyword === "void" ? "" : "static x => " + imported(symbols, value, "x") + ", ";
    return `${symbols.spelling(output.type.keyword)}.Import(${call}, ${convert}${row.executionMayFail})`;
}

export function adapter(symbols: Symbols, lines: mut<string[]>, row: Adapter): void {
    if (row.access === "raw") {
        return printRawCall(lines, row);
    }
    if (row.access === "foreign") {
        return printForeign(lines, row);
    }
    if (row.access === "runtime") {
        printRuntime(symbols, lines, row);
        return;
    }
    let signature: string[] = [];
    let inputs: string[] = [];
    if (!row.executor.isEmpty()) {
        signature.push(row.executor + " executor");
    }
    let cleanup: string[] = [];
    let before: string[] = [];
    if (!row.impossible) {
        prepare(symbols, row, inputs, before);
    }
    if (!row.impossible) {
        additional(symbols, row, inputs);
        if (row.nativeCaller) {
            inputs.push("executor");
        }
    }
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        const type = typeName(input.type);
        signature.push(`${input.mode}${type} a${i}`);
        if (input.conversion === "Receiver") {
            signature.push(`global::System.Action<${type}>? launch = null`);
        }
        if ((input.type.storage() || input.conversion === "Receiver") && input.mode === "") {
            cleanup.push(`${input.type.ended(`a${i}`)};`);
        }
    }
    const result = typeName(row.result.type);
    const call = row.impossible
        ? ""
        : row.access.startsWith("instance")
          ? instance(row, inputs)
          : row.access === "enum"
            ? `((${row.name})${inputs[0]})`
            : row.access === "method"
              ? `${row.name}(${inputs.join(", ")})`
              : row.access === "write"
                ? `${row.name} = ${inputs[0]}`
                : row.name;
    const expression = row.impossible
        ? "throw new global::System.Diagnostics.UnreachableException()"
        : row.outputs.len() === 0
          ? callResult(symbols, row, call)
          : collect(symbols, row, call, before);
    const prefix = row.result.type.refReturn.isEmpty() ? "return " : "return ref ";
    const statement = row.impossible || result === "void" ? expression : prefix + expression;
    const action = statement + ";";
    const parameters = row.parameters.len() === 0 ? "" : `<${row.parameters.join(", ")}>`;
    lines.push(`    internal static ${result} N${row.id}${parameters}(${signature.join(", ")})`);
    lines.push("    {");
    writebacks(symbols, lines, row, cleanup);
    if (cleanup.len() !== 0 || row.fails) {
        lines.push("        try {");
        for (const action of before) {
            lines.push("            " + action);
        }
        if (!expression.isEmpty()) {
            lines.push(`            ${action}`);
        }
        lines.push("        }");
        if (row.fails) {
            lines.push(
                "        catch (global::System.Exception e) when (global::Tsonic.Runtime.Fault.Capture(e, out var savedFault))",
            );
            lines.push("        { throw savedFault; }");
        }
        if (cleanup.len() !== 0) {
            lines.push("        finally {");
            for (let i = cleanup.len(); i !== 0; i -= 1) {
                lines.push("            " + cleanup[i - 1]);
            }
            lines.push("        }");
        }
    } else {
        for (const action of before) {
            lines.push(`        ${action}`);
        }
        if (!expression.isEmpty()) {
            lines.push(`        ${action}`);
        }
    }
    lines.push("    }");
}

function writebacks(symbols: Symbols, lines: mut<string[]>, row: Adapter, cleanup: mut<string[]>): void {
    for (let i: uint32 = 0; i < row.inputs.len(); i += 1) {
        const input = row.inputs[i];
        if (input.conversion !== "Fields") {
            continue;
        }
        lines.push(`        ${input.native} fields${i} = default;`);
        const names = input.spelling.split(",");
        for (let f: uint32 = 0; f < names.len(); f += 1) {
            if (names[f].isEmpty()) {
                continue;
            }
            lines.push(`        fields${i}.@${names[f]} = a${i}.${symbols.field(input.type.struct(), f)};`);
            if (input.mode === "ref ") {
                cleanup.push(`a${i}.${symbols.field(input.type.struct(), f)} = fields${i}.@${names[f]};`);
            }
        }
    }
}

function additional(symbols: Symbols, row: Adapter, inputs: mut<string[]>): void {
    if (!row.packType.isEmpty()) {
        const first = inputs.len() - row.packCount;
        const values = inputs.slice(first, inputs.len()).join(", ");
        while (inputs.len() > first) {
            inputs.pop();
        }
        inputs.push(`new ${row.packType}[] { ${values} }`);
    }
    for (let i: uint32 = 0; i < row.outputs.len(); i += 1) {
        const slot = row.outputs[i];
        if (!slot.returned) {
            inputs.insert(slot.position, `out ${outType(slot.transport)} out${i}`);
        }
    }
    for (const number of row.values) {
        inputs.push(`${number}U`);
    }
    if (!row.elementPolicy.isEmpty()) {
        inputs.push(`${symbols.support("StoredItems")}<${row.elementPolicy}>.Copy`);
        inputs.push(`new ${symbols.support("StoredItems")}<${row.elementPolicy}>().Release`);
    }
}

// The native null becomes the absent value.
function presentFrom(symbols: Symbols, type: Type): string {
    return (type.optional ? symbols.support("Maybe") : symbols.spelling(type.keyword)) + ".From";
}
