import { DirectField, SignedSize, UnsignedSize } from "../tree/choices.js";
import { rolePointer, roleSimdPacked } from "@source/facts";
import { domainInt64, domainUInt64 } from "@names/declarations/standard";
import { concat } from "../platform/format.js";
import { optionalPayload } from "@program/types/type-contents";
import type { Entry } from "@program/rows/boundary";
import { TextIndex } from "@base/text/text-index";
import { findUnits } from "@platform/strings";
import { type FieldName, pointerClass } from "../layout/class.js";
import type { InterfaceLayout, ClassLayout } from "@core/storage/layout";
import { validPath, type Links, type Providers } from "./links.js";
import { siteOf, Refusal } from "@program/targets/refusal";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { DeliveryKey } from "@core/storage/key";
import { is, type borrow, type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import { tagged } from "../layout/union.js";
import {
    kindInterface,
    kindCallable,
    kindTask,
    kindSequence,
    kindAsyncSequence,
    kindArray,
    kindList,
    kindSlice,
} from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";

// Only Rust public surface types need a separate ordering at the start of the list.
export class OutputStructs {
    types: IdList<TypeRow>;
    deliveries: IdList<DeliveryKey>;
    private known: Uint32Vector;
    private native: List<string>;

    exposed: uint32;
    sequences: IdList<TypeRow>;

    constructor(program: Program, selection: Selection) {
        this.exposed = 0;
        this.sequences = new IdList<TypeRow>();
        this.native = createList<string>();
        this.deliveries = new IdList<DeliveryKey>();
        this.types = new IdList<TypeRow>();
        this.known = zeros(program.types.count());
        if (program.main === null) {
            this.seed(program, selection.facts.entries);
            this.expand(program);
        }
        this.exposed = this.types.count();
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const row = rowAt(selection.facts.demand, i);
            const id = row.subject;
            if (is<Id<DeliveryKey>>(id) && row.reason === "Delivery") {
                this.deliveries.append(id);
            } else if (is<Id<TypeRow>>(id) && row.reason === "Type") {
                this.include(program, id);
            }
        }
    }

    private seed(this: mut<OutputStructs>, program: Program, entries: List<Entry>): void {
        for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
            const signature = program.instance(rowAt(entries, i).instance).signature;
            this.add(program, signature.result);
            for (let j: uint32 = 0; j < signature.inputs.count; j += 1) {
                this.add(program, program.input(program.at(signature.inputs, j)).type);
            }
        }
    }

    resolve(
        this: mut<OutputStructs>,
        program: Program,
        classes: Links,
        fields: List<FieldName>,
        selection: Selection,
        providers: Providers,
    ): Refusal | null {
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            const layout: borrow<ClassLayout | null> = program.classLayout(this.types.at(i));
            const id = layout === null ? null : layout.form.external;
            if (layout === null || id === null) {
                appendRow(this.native, "");
                continue;
            }
            const role = layout.form.runtime;
            const link = classes.find(id);
            if (role !== null) {
                if (link !== null) {
                    return providers.classProblem(
                        program,
                        selection,
                        this.types.at(i),
                        "Runtime type already has a provider",
                    );
                }
                if (rolePointer.same(role)) {
                    appendRow(this.native, "core::ptr::NonNull");
                } else if (roleSimdPacked.same(role)) {
                    appendRow(this.native, "tsonic_runtime::slice::Packed");
                } else {
                    return providers.classProblem(
                        program,
                        selection,
                        this.types.at(i),
                        concat("Unavailable Rust runtime type ", role.key),
                    );
                }
                continue;
            }
            if (link === null) {
                return providers.classProblem(
                    program,
                    selection,
                    this.types.at(i),
                    "Expected exactly one native type path for this class",
                );
            }
            if (!validPath(link.path)) {
                return new Refusal(
                    "RUST_LINK",
                    "Invalid native type path for this class",
                    siteOf(program, layout.origin),
                );
            }
            if (!members(program, layout, id, fields)) {
                return providers.classProblem(
                    program,
                    selection,
                    this.types.at(i),
                    "Invalid native field name or repeated mapping",
                );
            }
            appendRow(this.native, link.path);
        }
        return null;
    }

    path(i: uint32): borrow<string, this> {
        return rowAt(this.native, i);
    }

    private expand(this: mut<OutputStructs>, program: Program): void {
        for (let i: uint32 = 0; i < this.types.count(); i += 1) {
            const type = this.types.at(i);
            if (program.types.kind(type).same(kindInterface)) {
                this.requirements(program, type);
                continue;
            }
            if (program.types.kind(type).same(kindCallable)) {
                this.add(program, program.types.resultType(type));
                for (let j: uint32 = 0; j < program.types.parameterCount(type); j += 1) {
                    this.add(program, program.types.parameterType(type, j));
                }
                continue;
            }
            if (tagged(program, type)) {
                for (let m: uint32 = 0; m < program.types.memberCount(type); m += 1) {
                    this.add(program, program.types.member(type, m));
                }
                continue;
            }
            const layout: borrow<ClassLayout | null> = program.classLayout(type);
            if (layout !== null && layout.form.external !== null) {
                for (let j: uint32 = 0; j < program.types.argumentCount(type); j += 1) {
                    this.add(program, program.types.argument(type, j));
                }
                continue;
            }
            if (layout !== null) {
                continue;
            }
            const fields = program.fieldsOf(type);
            if (fields === null) {
                continue;
            }
            for (let j: uint32 = 0; j < fields.count; j += 1) {
                this.add(program, program.field(program.at(fields, j)).type);
            }
        }
    }

    private requirements(this: mut<OutputStructs>, program: Program, type: TypeId): void {
        const layout: borrow<InterfaceLayout | null> = program.interfaceLayout(type);
        if (layout === null) {
            return;
        }
        for (let i: uint32 = 0; i < layout.requirements.count; i += 1) {
            const signature = program.requirement(program.requirementAt(type, i)).signature;
            this.add(program, signature.result);
            for (let j: uint32 = 1; j < signature.inputs.count; j += 1) {
                this.add(program, program.input(program.at(signature.inputs, j)).type);
            }
        }
    }

    private add(this: mut<OutputStructs>, program: Program, type: TypeId): void {
        let id = type;
        for (;;) {
            const arm = optionalPayload(program, id);
            if (arm !== null) {
                id = arm;
            } else if (program.types.kind(id).same(kindSequence) || program.types.kind(id).same(kindAsyncSequence)) {
                if (this.known.at(id.position) === 0) {
                    this.known.replace(id.position, 1);
                    this.sequences.append(id);
                }
                id = program.types.argument(id, 0);
            } else if (program.types.kind(id).same(kindTask)) {
                id = program.types.argument(id, 0);
            } else if (
                program.types.kind(id).same(kindList) ||
                program.types.kind(id).same(kindArray) ||
                program.types.kind(id).same(kindSlice)
            ) {
                id = program.types.argument(id, 0);
            } else {
                break;
            }
        }
        this.include(program, id);
    }

    private include(this: mut<OutputStructs>, program: Program, id: TypeId): void {
        // A union and the same union with null have one enum.
        const named = program.types.withoutAbsence(id).position;
        if (this.known.at(named) !== 0) {
            return;
        }
        this.known.replace(named, 1);
        if (
            program.types.kind(id).same(kindInterface) ||
            program.types.kind(id).same(kindCallable) ||
            tagged(program, id) ||
            program.fieldsOf(id) !== null ||
            program.classLayout(id) !== null
        ) {
            this.types.append(id);
        }
    }
}

function members(program: Program, layout: ClassLayout, id: string, fields: List<FieldName>): boolean {
    let names = new TextIndex(layout.fields.count);
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const source = program.field(program.at(layout.fields, i)).name;
        let name = source;
        let mapped = false;
        for (let j: uint32 = 0; j < rowCount(fields); j += 1) {
            const field = rowAt(fields, j);
            if (field.owner !== id || field.source !== source) {
                continue;
            }
            if (mapped) {
                return false;
            }
            const type = program.field(program.at(layout.fields, i)).type;
            const storage = field.storage;
            if (storage === null) {
                return false;
            }
            if (is<UnsignedSize | SignedSize>(storage)) {
                const domain = program.types.kind(type).domain();
                if (domain === null || !domain.same(is<UnsignedSize>(storage) ? domainUInt64 : domainInt64)) {
                    return false;
                }
            } else if (!is<DirectField>(storage)) {
                const payload = optionalPayload(program, type);
                if (payload === null || !pointerClass(program, payload)) {
                    return false;
                }
            }
            name = field.native;
            mapped = true;
        }
        const index = names.intern(name);
        if (index === null || index !== i) {
            return false;
        }
        if (
            !validPath(name) ||
            findUnits(name, ":", 0) !== null ||
            name === "_" ||
            name === "self" ||
            name === "Self" ||
            name === "crate" ||
            name === "super"
        ) {
            return false;
        }
    }
    return true;
}
