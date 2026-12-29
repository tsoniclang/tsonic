import type { Shapes } from "../../layout/size.js";
import type { Program } from "@program/rows/program";
import type { Signature } from "@program/targets/control/bodies";
import { kindList, kindNever } from "@types/domains/domains";
import { distinct } from "../../tree/item.js";
import { className } from "../../layout/platform.js";
import { internal } from "../../selection/diagnostic.js";
import { appendRow, rowAt, rowCount, createList } from "@platform/list";
import type { Refusal } from "@program/rows/program";
import type { Binding, SelectedBody } from "@program/targets/control/bodies";
import { BindingRef } from "@core/bodies/structure";
import type { List } from "@platform/list";
import type { Layout } from "../../layout/layout.js";
import { Type } from "../../tree/type.js";
import type { PassingMode } from "@types/rows/type-rows";
import { type Routine, Variable } from "../../tree/routine.js";

export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    return body.binding(id);
}

export function listHome(layout: Layout, binding: Binding, type: Type): Type {
    const needs = binding.storage.list;
    const shapes: borrow<Shapes> = layout.shapes;
    if (needs === null || binding.storage.requiresBacking || !type.block ||
        !shapes.program.types.kind(binding.type).same(kindList)) {
        return type;
    }
    const element = shapes.program.types.argument(binding.type, 0);
    if (type.ownsElements() || shapes.selected.facts.hasDuty(element) ||
        shapes.table.platformEnd.at(element.position) !== 0) {
        return type;
    }
    const grows = needs.lengthChange || needs.capacity || needs.removal;
    if (grows && (needs.readProjection || needs.changeProjection)) {
        return type;
    }
    const item = type.viewItem;
    const read = needs.readInput && binding.mode.read();
    const name = grows ? `global::System.Collections.Generic.List<${item}>` : `${item}[]`;
    let result = new Type(read ? `Slice<${item}>` : name);
    result.listForm = read ? "slice" : grows ? "list" : "array";
    result.viewItem = item;
    result.view = read;
    result.block = !read;
    result.include(type);
    return result;
}

export class Homes {
    variables: uint32[];
    releases: List<BindingRef>;

    issue: Refusal | null;

    constructor(body: SelectedBody, layout: mut<Layout>, routine: mut<Routine>) {
        this.variables = [];
        this.releases = createList<BindingRef>();
        this.issue = null;
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const id = new BindingRef(body.owner, i);
            const row = body.binding(id);
            const program: borrow<Program> = layout.shapes.program;
            const type = program.types.kind(row.type).same(kindNever) ? new Type("byte") : layout.select(program, row.type);
            if (type === null) {
                this.issue = internal("binding representation", row.site);
                return;
            }
            const actual = listHome(layout, row, type);
            let local = parameter(actual, row.mode, row.scope.position, actual.scalar && !row.storage.addressRequired);
            local.captured = row.storage.captured;
            const name = row.name;
            if (name !== null && !name.isEmpty()) {
                local.name = distinct(className(name), routine.taken);
            }
            this.variables.push(routine.variables.len());
            layout.requests.runtime.type(local.type);
            routine.variables.push(local);
            if (row.mode.owned() && actual.storage() && !actual.plainCollection()) {
                appendRow(this.releases, id);
            }
        }
        for (let i: uint32 = 0; i < routine.variables.len(); i += 1) {
            if (routine.variables[i].name.isEmpty()) {
                const name = distinct(`v${i}`, routine.taken);
                routine.variables[i].name = name;
            }
        }
        const signature: borrow<Signature> = body.signature;
        const receiver = signature.receiver;
        if (receiver !== null) {
            routine.receiver = this.local(receiver);
            routine.explicitReceiver = true;
        }
        for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
            routine.inputs.push(this.local(rowAt(signature.parameters, i)));
        }
        for (let i: uint32 = 0; i < rowCount(signature.captures); i += 1) {
            routine.captures.push(this.local(rowAt(signature.captures, i)));
        }
    }

    local(id: BindingRef): uint32 {
        return this.variables[id.position];
    }
}

export function retained(homes: Homes): borrow<List<BindingRef>, homes> {
    return homes.releases;
}

export function parameter(type: Type, access: PassingMode, scope: uint32, bits: boolean): Variable {
    if (type.union && access.read()) {
        return new Variable(new Type("global::Tsonic.Runtime.UnionLoan"), "", scope);
    }
    let slot = type;
    slot.writableView = type.view && access.mutable();
    slot.borrowed = access.read() && type.keyword === "global::Tsonic.Runtime.Binding";
    const value = type.view || slot.borrowed || (access.read() && bits);
    return new Variable(slot, value ? "" : mode(access, slot.interior), scope);
}


export function mode(content: PassingMode, interior: boolean): string {
    if (content.owned()) {
        return "";
    }
    return content.mutable() || interior ? "ref " : "in ";
}

export function reserveMember(layout: mut<Layout>, row: mut<Routine>): void {
    row.executor = layout.shapes.selected.facts.needsExecutor(row.method) ? layout.executor : "";
    const receiver = row.receiver;
    if (receiver === null) {
        return;
    }
    const type = row.variables[receiver].type;
    const key = memberKey(row, receiver);
    row.explicitReceiver = layout.detached.contains(row.method) || type.scalar || type.view ||
        type.block || type.indirect || type.union || !layout.members.insert(key);
}

// CLR signatures do not include the return type, readonly receiver or
// erased type arguments. A ref and an in input also occupy the same slot.
function memberKey(row: Routine, receiver: uint32): string {
    let inputs: string[] = [];
    if (!row.executor.isEmpty()) {
        inputs.push(row.executor);
    }
    for (const slot of row.inputs) {
        if (slot === receiver) {
            continue;
        }
        const variable = row.variables[slot];
        const name = variable.type.keyword;
        inputs.push(variable.mode.isEmpty() ? name : `&${name}`);
    }
    const member = row.constructs ? ".ctor" : row.authored;
    return `${row.variables[receiver].type.keyword}.${member}(${inputs.join(",")})`;
}
