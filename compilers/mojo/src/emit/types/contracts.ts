import { TextIndex } from "@base/text/text-index";
import { IdList } from "@base/identity/list";
import type { InstanceId, RequirementKey } from "@core/storage/key";
import { Error, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Layout } from "../../layout/layout.js";
import type { Contracts } from "../../layout/contracts.js";
import { Host } from "@program/targets/control/bodies";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeFailure } from "../../runtime/catalog.js";
import { Block } from "../../tree/block.js";
import { Method, StructField, TraitItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import type { Run } from "../../tree/run.js";
import { conventionChange, conventionRead, Parameter, Outcome, type Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";
import { declaredInput, declaredType, resultType, valueType } from "./typing.js";

export function conformances(link: mut<Link>, type: TypeId): Run<Type> | null {
    let traits = new IdList<Type>();
    for (let i: uint32 = 0; i < rowCount(link.names.traitNames); i += 1) {
        if (link.names.families.contracts.implementsTrait(type, i)) {
            const word: string = rowAt(link.names.traitNames, i);
            const binding = link.common(word);
            traits.append(link.plain(binding));
        }
    }
    return traits.count() === 0 ? null : link.tree.types.run(traits);
}

export function associations(link: mut<Link>, contracts: Contracts, type: TypeId): Run<StructField> | null {
    let entries = new IdList<StructField>();
    let names = new TextIndex(0xffff_fff0);
    for (let i: uint32 = 0; i < rowCount(contracts.traits); i += 1) {
        if (!contracts.implementsTrait(type, i)) {
            continue;
        }
        const trait = rowAt(contracts.traits, i);
        for (let j: uint32 = 0; j < rowCount(trait.associated); j += 1) {
            const part = rowAt(trait.associated, j);
            const name = link.names.spelling.type(part.name);
            if (names.lookup(name) !== null) {
                continue;
            }
            names.intern(name);
            const actual = contracts.resolved(type, part.name);
            const native = valueType(link, actual);
            entries.append(link.tree.fields.add(new StructField(name, native)));
        }
    }
    return entries.count() === 0 ? null : link.tree.fields.run(entries);
}

function operation(link: mut<Link>, layout: Layout, key: RequirementKey, id: InstanceId): Method {
    const name = link.names.methods.name(id);
    const body = layout.selected.body(id.position, new Host());
    const receiver = body.signature.receiver;
    if (name === null || receiver === null) {
        throw new Error("Missing native method for a selected trait");
    }
    const convention = body.binding(receiver).mode.mutable() ? conventionChange : conventionRead;
    let inputs = new IdList<Parameter>();
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const input = body.binding(rowAt(body.signature.parameters, i));
        const source = link.program.types.parameterType(key.signature, i);
        const form = declaredInput(link, source, input.type, input.mode);
        const binding = link.localName(input.name);
        inputs.append(link.tree.parameters.add(new Parameter(form.convention, binding, form.type)));
    }
    const parameters = link.tree.parameters.run(inputs);
    const original = link.program.types.resultType(key.signature);
    const output = link.program.types.at(original).open
        ? declaredType(link, original, body.signature.result.type)
        : resultType(link, body.signature.result.type, true, false);
    const error = link.names.families.groups.requirementFails(key) ? link.runtimeType(runtimeFailure) : null;
    const header = new Routine(parameters, new Outcome(output, error), new Block(0, 0), false, null);
    return new Method(name, convention, null, header);
}

export function writeContracts(link: mut<Link>, layout: Layout, contracts: Contracts): void {
    for (let i: uint32 = 0; i < rowCount(link.names.traitNames); i += 1) {
        const word: string = rowAt(link.names.traitNames, i);
        const binding = link.common(word);
        const row = rowAt(contracts.traits, i);
        let associated = new IdList<StructField>();
        for (let j: uint32 = 0; j < rowCount(row.associated); j += 1) {
            const part = rowAt(row.associated, j);
            const name = link.names.spelling.type(part.name);
            const bound = link.constraint(part.actual);
            associated.append(link.tree.fields.add(new StructField(name, bound)));
        }
        link.genericContract = i;
        let methods = new IdList<Method>();
        for (let j: uint32 = 0; j < rowCount(row.keys); j += 1) {
            const method = operation(link, layout, rowAt(row.keys, j), row.methods.at(j));
            methods.append(link.tree.methods.add(method));
        }
        const items = link.tree.methods.run(methods);
        link.genericContract = null;
        const fields = link.tree.fields.run(associated);
        link.item(new TraitItem(binding, items, fields));
    }
}
