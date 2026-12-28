import { ListAction } from "@core/operations/machine";
import { Indexed, listAction, sliceAction } from "./indexed.js";
import { unitCall } from "./machine.js";
import { MachineUnit } from "../tree/expression.js";
import { retainedPlace } from "./loan.js";
import { type Symbols, typeName } from "./types.js";
import type { Type } from "../tree/type.js";
import { View, Environment, CreateHandle, AtomicAccess, type Member, MemberCall, PatternLiteral, TextLiteral, TextCall, OptionalElement, CollectionCall, ArmTest, Widening, Aggregate, Allocate, NumericCall, Cast, DefaultValue, Binary, type Expression, Invoke, Literal, Negated, type Operand, Reference } from "../tree/expression.js";
import { numberText } from "./numbers.js";

export function operand(symbols: Symbols, value: Operand): string {
    if (is<PatternLiteral>(value)) return `Data.P${value.id}`;
    if (is<TextLiteral>(value)) return `Data.S${value.id}`;
    if (is<Aggregate>(value)) {
        const extent = value.extent;
        if (extent !== null) {
            const init = value.fill ? `Filled(${extent}U, ${operand(symbols, value.items[0])})` : `Create(${extent}U)`;
            let parts: string[] = [`${value.type.keyword}.${init}`];
            const start: uint32 = value.fill ? 1 : 0;
            for (let i: uint32 = 0; i < value.indices.count; i += 1) {
                parts.add(`.Initial(${value.indices[i]}U, ${operand(symbols, value.items[i + start])})`);
            }
            return parts.join("");
        }
        const armIndex = value.armIndex;
        if (armIndex !== null) return tagged(value.type, armIndex, operand(symbols, value.items[0]));
        let items: string[] = [];
        for (let i: uint32 = 0; i < value.items.count; i += 1) {
            const field = value.indices.count === 0 ? i : value.indices[i];
            items.add(`${symbols.field(value.type.keyword, field)} = ${operand(symbols, value.items[i])}`);
        }
        return `new ${value.type.keyword} { ${items.join(", ")} }`;
    }
    if (!is<Reference>(value)) return numberText(value, symbols);
    if (value.lend) return `${symbols.support("UnionLoan")}.From(${retainedPlace(symbols, value)})`;
    if (value.arm !== null && !value.scalarArm) return `${symbols.support("UnionLoan")}.Of(${value.arm}U, ${retainedPlace(symbols, value)})`;
    const base = value.constant ? symbols.constants.get(value.slot) ?? `M0.C${value.slot}.Storage` : symbols.slots[value.slot];
    if (!value.constant && symbols.nullable.has(value.slot) && value.fields.count !== 0)
        return base + ".GetValueOrDefault()";
    return projection(symbols, base, value);
}

export function projection(symbols: Symbols, base: string, value: Reference): string {
    const native = !value.constant && symbols.lists.has(value.slot);
    let name = base;
    let selection = "";
    let stackField = false;
    for (const member of value.fields) {
        const previous = stackField;
        stackField = false;
        if (previous && member.name === "Value") continue;
        if (member.name === "emptyArm" || member.name === "absence") {
            name = symbols.support("UnionLoan") + ".Absent";
            continue;
        }
        if (member.name === "selected") {
            name = selection;
            selection = "";
            continue;
        }
        const object = member.position;
        if (member.name === "object" && object !== null) {
            name += `.Data<${symbols.product(object)}>()`;
            continue;
        }
        const type = member.armType;
        if (member.name === "payload" && type !== null) {
            name += type.scalar ? `.Read<${typeName(type)}>()` : `.As<${typeName(type)}>()`;
            continue;
        }
        const index = member.index;
        const armIndex = member.position;
        if (member.name === "common" && armIndex !== null && index !== null) {
            const arm = type === null ? `${name}.Data.a${armIndex}` : `${name}.As<${typeName(type)}>()`;
            const objectId = member.payload;
            const payload = objectId === null ? arm : `${arm}.Data<${symbols.product(objectId)}>()`;
            const field = `${payload}.${symbols.member(member.product, index)}`;
            selection = selection === "" ? field : `(${name}.Tag == ${armIndex}U ? ref ${field} : ref ${selection})`;
            continue;
        }
        if (index !== null) {
            name += indexAccess(symbols, member, index, native && name === base);
            continue;
        }
        if (member.name === "f" && member.position !== null) {
            const product = member.product;
            stackField = product !== null && symbols.stackProducts.has(product);
            name += "." + symbols.member(member.product, member.position);
            continue;
        }
        name += "." + member.name;
        const position = member.position;
        if (position !== null) name += `${position}`;
    }
    const arm = value.arm;
    if (arm !== null && value.scalarArm) return `${symbols.support("UnionLoan")}.Scalar(${arm}U, ${name})`;
    const materialize = value.materialize;
    if (materialize !== null) return `${symbols.product(materialize)}.Read(${name})`;
    if (native && value.fields.count === 0) return name;
    if (value.retain) return name + ".Copy()";
    return value.take ? name + ".Take()" : name;
}

export function invocation(symbols: Symbols, value: Invoke, entry: string): string {
    let args: string[] = [];
    const callee: borrow<Operand | null> = value.callee;
    if (callee !== null) args.add(operand(symbols, callee));
    const direct = value.direct && !value.native && value.slot === null;
    const member = direct && symbols.members.has(value.method);
    const ctor = direct ? symbols.constructors.get(value.method) : null;
    for (let i: uint32 = member ? 1 : 0; i < value.arguments.count; i += 1) {
        const arg: borrow<Operand> = value.arguments[i];
        if (value.modes[i] === "arraySlice" && is<Reference>(arg)) {
            const array = symbols.slots[arg.slot];
            args.add(`new(${array}, (uint)${array}.Length)`);
        } else if (value.modes[i] === "readList") args.add(operand(symbols, arg) + ".Part()");
        else if (value.modes[i] !== "loan") args.add(value.modes[i] + operand(symbols, arg));
        else args.add(is<Reference>(arg) ? retainedPlace(symbols, arg) : `${symbols.support("Loan")}.Snapshot(${operand(symbols, arg)})`);
    }
    const slot = value.slot;
    const name = member ? `${operand(symbols, value.arguments[0])}.${symbols.method(value.method)}` :
        ctor !== null ? "new " + ctor : slot !== null ? `I${value.method}_${slot}` : value.native ? `N${value.method}` :
        !value.direct ? `D${value.method}` : entry === "Ready" && !symbols.immediate.has(value.method) ? `Ready${value.method}` : `M0.${symbols.method(value.method)}`;
    const call = `${name}(${args.join(", ")})`;
    return value.address && entry !== "loan" ? call + ".Value" : call;
}

function encode(domain: string, value: string): string {
    if (domain.startsWith("RawAddress<")) return `(${value}).Address`;
    if (domain === "bool") return `(${value} ? 1 : 0)`;
    if (domain === "uint") return `unchecked((int)(${value}))`;
    if (domain === "ulong") return `unchecked((long)(${value}))`;
    return value;
}

function decode(domain: string, word: string): string {
    if (domain.startsWith("RawAddress<")) return `new ${domain}(${word})`;
    if (domain === "bool") return `(${word} != 0)`;
    if (domain === "int" || domain === "long") return word;
    return `unchecked((${domain})(${word}))`;
}

function atomic(symbols: Symbols, access: AtomicAccess): string {
    const api = "global::System.Threading.Interlocked";
    const cell = operand(symbols, access.receiver) + ".Item1";
    const word = cell + ".Value";
    const domain = access.type.atomic;
    const expected: borrow<Operand | null> = access.expected;
    const desired: borrow<Operand | null> = access.desired;
    if (desired === null) {
        const load = access.type.cross ? `${api}.CompareExchange(ref ${word}, 0, 0)` : word;
        return decode(domain, load);
    }
    const value = encode(domain, operand(symbols, desired));
    if (access.action === "FetchAdd") return decode(domain, `global::Tsonic.Generated.M0.FetchAdd_${domain}(ref ${word}, ${value})`);
    if (access.action === "Exchange") return decode(domain, `${api}.Exchange(ref ${word}, ${value})`);
    if (expected === null) return access.type.cross ? `${api}.Exchange(ref ${word}, ${value})` : `${word} = ${value}`;
    const comparand = encode(domain, operand(symbols, expected));
    return decode(domain, `${api}.CompareExchange(ref ${word}, comparand: ${comparand}, value: ${value})`);
}

export function expression(symbols: Symbols, value: Expression, site: string): string {
    if (is<MachineUnit>(value)) return unitCall(value.target, operand(symbols, value.value), site);
    if (is<AtomicAccess>(value)) return atomic(symbols, value);
    if (is<View>(value)) {
        const source = symbols.slots[value.source];
        if (value.type.view) return `${symbols.support("Binding")}.Range(${value.armIndex}U, ${source})`;
        if (!value.own) return `${symbols.support("Binding")}.Borrow(${value.armIndex}U, loan${value.source})`;
        const argument = value.type.storage() ? source + ".Take()" : source;
        return binding(symbols, value.local, value.armIndex, `${symbols.spelling(typeName(value.type))}, S${value.concrete}`, argument);
    }
    if (is<Environment>(value)) return environment(symbols, value);
    if (is<CreateHandle>(value)) {
        const input = operand(symbols, value.value);
        if (!value.type.atomic.isEmpty) return `new ${value.type.keyword}(new(${encode(value.type.atomic, input)}))`;
        if (value.type.handle === "Shared" && !value.type.retained) return `new ${value.type.keyword}(${input})`;
        return `${value.type.keyword}.Create(${input}, ${value.type.cross ? "true" : "false"})`;
    }
    if (is<PatternLiteral>(value) || is<TextLiteral>(value)) return operand(symbols, value);
    if (is<TextCall>(value) || is<MemberCall>(value)) return runtimeExpression(symbols, value, site);
    if (is<OptionalElement>(value)) {
        const source = symbols.slots[value.source];
        const index = value.index;
        if ((symbols.lists.get(value.source) ?? "") === "list" && index === null) {
            const item = `${symbols.support("ListOps")}.Pop(${source})`;
            const arm = value.tags.count === 0 ? tagged(value.type, value.armIndex, item) : convert(item, value.type, value.tags, false, symbols.patternLocal);
            return `(${source}.Count > 0 ? ${arm} : default(${value.type.keyword}))`;
        }
        const at = index === null ? `${source}.Count() - 1U` : `${index}U`;
        const name = index === null ? "RemoveKnown" : "TakeAt";
        const item = `${source}.${name}(${at})`;
        const present = value.tags.count === 0 ? tagged(value.type, value.armIndex, item) : convert(item, value.type, value.tags, false, symbols.patternLocal);
        return `(${source}.Count() > ${index ?? 0}U ? ${present} : default(${value.type.keyword}))`;
    }
    if (is<CollectionCall>(value)) return collection(symbols, value, site);
    if (is<ArmTest>(value)) {
        if (value.tags.count === 0) return "false";
        if (is<Reference>(value.source) && !value.source.constant && symbols.nullable.has(value.source.slot)) {
            const name = symbols.slots[value.source.slot];
            return value.tags[0] === 0 ? `!${name}.HasValue` : `${name}.HasValue`;
        }
        let tests: string[] = [];
        for (const armIndex of value.tags) tests.add(`${armIndex}U`);
        return `(${operand(symbols, value.source)}.Tag is ${tests.join(" or ")})`;
    }
    if (is<Widening>(value)) return widening(symbols, value);
    if (is<Aggregate>(value)) return operand(symbols, value);
    if (is<Allocate>(value)) {
        const name = value.type.keyword;
        return `${symbols.support("Owner")}.Create<${name}>()`;
    }
    if (is<NumericCall>(value)) return numericCall(symbols, value, site);
    if (is<Cast>(value)) return castExpression(symbols, value);
    if (is<DefaultValue>(value)) return "default";
    if (is<Reference>(value)) return operand(symbols, value);
    if (is<Literal>(value)) return numberText(value, symbols);
    if (is<Negated>(value)) return "!" + operand(symbols, value.value);
    if (is<Binary>(value)) return binaryExpression(symbols, value, site);
    if (is<Invoke>(value)) return invocation(symbols, value, "F");
    throw new Error("Invalid C# expression");
}

function numericCall(symbols: Symbols, call: NumericCall, site: string): string {
    const name = call.method.name;
    const args = operand(symbols, call.left) + ", " + operand(symbols, call.right);
    const mode = call.method.exact ? "true" : "false";
    if (name === "Pow") {
        if (call.type.small()) {
            const wide = `(double)(${operand(symbols, call.left)}), (double)(${operand(symbols, call.right)})`;
            return rounded(symbols, call.type, `global::System.Math.Pow(${wide})`);
        }
        const math = call.type.keyword === "float" ? "MathF" : "Math";
        return `global::System.${math}.Pow(${args})`;
    }
    if (name === "Divide" || name === "Remainder") {
        const remainder = name === "Remainder" ? "true" : "false";
        return `${symbols.support("Number")}.Divide(${args}, ${mode}, ${remainder}, ${site})`;
    }
    return `${symbols.support("Number")}.${name}(${args}, ${mode}, ${site})`;
}

function rounded(symbols: Symbols, type: Type, input: string): string {
    const name = type.keyword === "global::Tsonic.Runtime.BFloat" ? "ToBFloat" : "ToHalf";
    return `${symbols.support("SmallFloat")}.${name}(${input})`;
}

function tagged(type: Type, armIndex: uint32, value: string): string {
    if (armIndex === 0) return `default(${type.keyword})`;
    return `new ${type.keyword} { Tag = ${armIndex}U, Data = new ${type.keyword}.Payload { a${armIndex} = ${value} } }`;
}

function widening(symbols: Symbols, row: Widening): string {
    return convert(operand(symbols, row.source), row.destination, row.tags, false, symbols.patternLocal);
}

function convert(source: string, type: Type | null, tags: uint32[], nullable: boolean, local: string): string {
    let arms: string[] = [];
    if (nullable && type !== null) arms.add(`null => default(${type.keyword})`);
    for (const armIndex of tags) {
        const item = armIndex === 0 ? "(byte)0" : `${local}.Data.a${armIndex}`;
        const value = type === null ? item : tagged(type, armIndex, item);
        arms.add(`{ Tag: ${armIndex}U } ${local} => ${value}`);
    }
    arms.add("_ => throw new global::System.Diagnostics.UnreachableException()");
    return `(${source} switch { ${arms.join(", ")} })`;
}

function integerText(symbols: Symbols, call: TextCall, at: uint32): string {
    let before: string[] = [];
    let after: string[] = [];
    for (let i: uint32 = 0; i < call.arguments.count; i += 1) {
        if (i < at) before.add(operand(symbols, call.arguments[i]));
        if (i > at) after.add(operand(symbols, call.arguments[i]));
    }
    return `${symbols.support("Text")}.Integer([${before.join(", ")}], ${operand(symbols, call.arguments[at])}, [${after.join(", ")}])`;
}

function runtimeExpression(symbols: Symbols, call: TextCall | MemberCall, site: string): string {
    if (is<TextCall>(call) && call.integerAt !== null) return integerText(symbols, call, call.integerAt);
    let parts: string[] = [];
    for (let i: uint32 = 0; i < call.arguments.count; i += 1) {
        const text = operand(symbols, call.arguments[i]);
        if (is<TextCall>(call) && call.method === "Concat") {
            parts.add(call.brain[i] ? `${symbols.support("Text")}.Part.Brain((${text}).Bits)` : `${symbols.support("Text")}.Part.Of(${text})`);
        } else if (i === 0 && is<TextCall>(call) && call.byRef) parts.add("ref " + text);
        else parts.add(text);
    }
    if (is<TextCall>(call) && call.callback !== null) parts.add(`D${call.callback}`);
    if (!site.isEmpty) parts.add(site);
    const inputs = parts.join(", ");
    const name = is<MemberCall>(call) ? operand(symbols, call.receiver) : symbols.spelling(call.owner);
    if (is<TextCall>(call) && call.method === "Concat" && parts.count === 1) return `${symbols.support("Text")}.Single(${inputs})`;
    const value = call.method === "Concat" ? `${symbols.support("Text")}.Concat([${inputs}])` : `${name}.${call.method}(${inputs})`;
    const optional = call.optional;
    if (optional !== null && optional.keyword === "byte") return value + ".GetValueOrDefault()";
    if (optional !== null && is<MemberCall>(call) && call.tags.count !== 0) return convert(value, optional, call.tags, true, symbols.patternLocal);
    return optional === null ? value : `${optional.keyword}.From(${value})`;
}

function castExpression(symbols: Symbols, value: Cast): string {
    const name = value.type.keyword;
    const inner = operand(symbols, value.value);
    const via = value.via;
    const source = via === "" ? inner : `(${via})(${inner})`;
    if (value.type.small()) {
        const argument = via === "" ? `${value.symbol}(double)(${inner})` : source;
        return rounded(symbols, value.type, argument);
    }
    if (via === "global::System.Int128" || via === "global::System.UInt128") {
        const method = name === "float" ? "ToSingle" : "ToDouble";
        return `${symbols.support("SmallFloat")}.${method}(${source})`;
    }
    let input = value.exact ? symbols.support("Number") + ".Read(" + source + ")" : source;
    if (value.symbol === "-" && name === "ulong") input = "0UL - " + input;
    else if (value.symbol === "-" && name === "global::System.UInt128") input = "(global::System.UInt128)0 - " + input;
    else input = value.symbol + input;
    const mode = value.exact ? "checked" : "unchecked";
    return `${mode}((${name})(${input}))`;
}

function binaryExpression(symbols: Symbols, value: Binary, site: string): string {
    const first = operand(symbols, value.left);
    const a: borrow<Operand> = value.left;
    const b: borrow<Operand> = value.right;
    if (value.floating && (value.operator === "==" || value.operator === "!=") &&
        is<Reference>(a) && is<Reference>(b) && a.slot === b.slot && a.constant === b.constant &&
        a.fields.count === 0 && b.fields.count === 0 && !a.take && !b.take && a.arm === null && b.arm === null) {
        const negate = value.operator === "==" ? "!" : "";
        return `${negate}double.IsNaN((double)(${first}))`;
    }
    if (value.text || value.position) {
        let other = operand(symbols, value.right);
        if (value.position) other += ", " + site;
        if (value.operator === "==") return `${symbols.support("Text")}.Equal(${first}, ${other})`;
        if (value.operator === "!=") return `!${symbols.support("Text")}.Equal(${first}, ${other})`;
        return `(${symbols.support("Text")}.Compare(${first}, ${other}) ${value.operator} 0)`;
    }
    if (value.operator === "same" || value.operator === "different") {
        const prefix = value.operator === "same" ? "" : "!";
        return `${prefix}${first}.Same(${operand(symbols, value.right)})`;
    }
    const left = value.exact ? symbols.support("Number") + ".Read(" + first + ")" : first;
    const inner = `(${left} ${value.operator} ${operand(symbols, value.right)})`;
    const cast = value.cast;
    if (cast !== null && cast.small()) {
        return rounded(symbols, cast, `(double)(${first}) ${value.operator} (double)(${operand(symbols, value.right)})`);
    }
    const mode = value.exact ? "checked" : "unchecked";
    return cast === null ? inner : `${mode}((${cast.keyword})${inner})`;
}

function environment(symbols: Symbols, value: Environment): string {
    if (value.captures.count === 0) return `new ${symbols.support("Binding")}(${value.method}U)`;
    let fields: string[] = [];
    for (let i: uint32 = 0; i < value.captures.count; i += 1) {
        const capture = value.captures[i];
        const slot = symbols.slots[capture.source];
        const input = capture.loan ? (value.stack ? "ref " + slot : `loan${capture.source}`) : capture.take ? slot + ".Take()" : slot;
        fields.add(`f${i} = ${input}`);
    }
    const data = `new E${value.method} { ${fields.join(", ")} }`;
    if (value.stack) return data;
    const type = `E${value.method}`;
    if (value.releases) return binding(symbols, value.local, value.method, `${type}, ${type}`, data);
    const local = value.local;
    const slot = local === null ? "" : `ref storage${local}, `;
    return `${symbols.support("Binding")}.Capture(${value.method}U, ${slot}${data})`;
}

function binding(symbols: Symbols, local: uint32 | null, target: uint32, types: string, data: string): string {
    if (local === null) return `${symbols.support("Binding")}.Box<${types}>(${target}U, ${data})`;
    return `${symbols.support("Binding")}.Local<${types}>(${target}U, ref storage${local}, ${data})`;
}

function collection(symbols: Symbols, value: CollectionCall, site: string): string {
    const slot = value.slot;
    const receiver = slot === null ? symbols.spelling(value.owner) : symbols.slots[slot];
    let inputs: string[] = [];
    for (const input of value.arguments) inputs.add(operand(symbols, input));
    const form = slot === null ? "" : symbols.lists.get(slot) ?? "";
    const op = value.indexed;
    if (op !== null) {
        let layout = new Indexed();
        layout.clrList = form === "list";
        layout.array = form === "array";
        layout.span = form === "read";
        layout.fixed = !layout.array && !value.view.isEmpty;
        layout.viewItem = value.view;
        let args: string[] = [receiver];
        for (const input of inputs) args.add(input);
        if (is<ListAction>(op)) return listAction(op, layout, args, site);
        return sliceAction(op, layout, args, site);
    }
    if (!site.isEmpty) inputs.add(site);
    if (value.method === "Items") return `[${inputs.join(", ")}]`;
    if (!form.isEmpty && value.method === "Count") return `(uint)${receiver}.${form === "list" ? "Count" : "Length"}`;
    if (form === "list") {
        const ops = symbols.support("ListOps");
        if (value.method === "DiscardLast") return `${ops}.DiscardLast(${receiver})`;
        const name = value.method === "DiscardAt" ? "Remove" : value.method;
        return `${ops}.${name}(${receiver}, ${inputs.join(", ")})`;
    }
    if (form === "array" && (value.method === "Part" || value.method === "Window")) {
        const part = `new Slice<${value.view}>(${receiver}, (uint)${receiver}.Length)`;
        return inputs.count === 0 ? part : `${part}.${value.method}(${inputs.join(", ")})`;
    }
    if (value.method === "Range") inputs[0] = "ref " + inputs[0];
    if (!value.view.isEmpty) return `${receiver}.${value.view}().${value.method}(${inputs.join(", ")})`;
    if (value.method === "Window") return `${receiver}.Part().Window(${inputs.join(", ")})`;
    return `${receiver}.${value.method}(${inputs.join(", ")})`;
}

function indexAccess(symbols: Symbols, member: Member, index: uint32, native: boolean): string {
    if (member.name === "KeyAt" || member.name === "ValueAt") return `.${member.name}(${symbols.slots[index]})`;
    const slot = member.name === "variable";
    if (!native && !member.inline) return slot ? `.Element(${symbols.slots[index]})` : `.Element(${index}U)`;
    const offset = slot ? `(int)${symbols.slots[index]}` : `${index}`;
    return native ? `[${offset}]` : `.Data[${offset}]`;
}
