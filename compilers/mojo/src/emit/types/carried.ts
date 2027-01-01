import { routineSubject } from "@program/targets/parameters/subject";
import { variableLoan } from "./parameters.js";
import { Id } from "@base/identity/id";
import type { BindingRef } from "@core/bodies/structure";
import { InstanceKey } from "@core/storage/key";
import { type borrow, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import {
    type Binding as SelectedBinding,
    ConstructorBody,
    Host,
    type SelectedBody,
    type Signature,
} from "@program/targets/control/bodies";
import { kindString } from "@types/domains/domains";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import { loanForm, loanUnion } from "../../layout/loan.js";
import { SignatureInput, type Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";
import {
    changesLoans,
    declaredContent,
    declaredInput,
    interfaceLoan,
    loanRecord,
    openChange,
    readsLoans,
    spanArm,
} from "./typing.js";

// The inputs of a routine: the loans and the origins that they bring along.

// Whether an input of the constructor gives the object its origins, so that a call infers them.
export function infersOrigins(link: Link, id: Id<InstanceKey>): boolean {
    const signature: borrow<Signature> = link.layout.selected.body(id.position, new Host()).signature;
    const origins = link.program.types.binding(signature.result.origins);
    for (let index: uint32 = 0; index < origins.count(); index += 1) {
        const row = origins.at(index);
        if (row.parameter !== null && (row.carried || row.fieldCount() !== 0)) {
            return true;
        }
    }
    return false;
}

// Whether the input is a record or an interface value whose loans go into the object.
export function carriedInput(link: Link, body: SelectedBody, id: BindingRef): boolean {
    if (!is<ConstructorBody>(body.form) || link.inDevice()) {
        return false;
    }
    const input = body.binding(id);
    const view = interfaceLoan(link, input.type, input.mode);
    const signature: borrow<Signature> = body.signature;
    const origins = link.program.types.binding(signature.result.origins);
    for (let index: uint32 = 0; index < origins.count(); index += 1) {
        const row = origins.at(index);
        const position = row.parameter;
        if (position === null || rowAt(signature.parameters, position).position !== id.position) {
            continue;
        }
        if (row.carried || (view && row.fieldCount() !== 0)) {
            return true;
        }
    }
    return false;
}

// The type of a value that goes into the object of a constructor, with the origins of the object.
export function storedContent(link: mut<Link>, source: TypeId | null, type: TypeId, content: PassingMode): Id<Type> {
    const inside = link.inside;
    link.inside = true;
    const result = declaredContent(link, source, type, content);
    link.inside = inside;
    return result;
}

// The form of an input whose loans go into the object of a constructor: source: Reader[Self.origin_r].
// An origin that the object does not have stays open: course: Course[Self.origin_r, _].
export function storedInput(link: mut<Link>, body: SelectedBody, input: SelectedBinding): SignatureInput {
    const inside = link.inside;
    link.inside = true;
    const result = declaredInput(link, input.declared, input.type, input.mode);
    link.inside = inside;
    const built = body.signature.result.type;
    if (changesLoans(link, built)) {
        return result;
    }
    const open = openChange(link, result.type);
    return new SignatureInput(result.convention, open);
}

// Whether the object of a constructor has several loans for change, whose origins are erased.
export function storesErased(link: Link, body: SelectedBody): boolean {
    const id = body.id;
    const built = is<Id<InstanceKey>>(id) ? link.names.constructors.type(id) : null;
    return built !== null && link.layout.erasesChanges(built);
}

// Whether a constructor stores the loan of this input for change. Null without a stored loan.
// The origin of a stored loan is a parameter of the class.
export function storedAccess(link: Link, body: SelectedBody, id: BindingRef): boolean | null {
    if (!is<ConstructorBody>(body.form) || link.inDevice()) {
        return null;
    }
    const input = body.binding(id);
    if (interfaceLoan(link, input.type, input.mode)) {
        return null;
    }
    const signature: borrow<Signature> = body.signature;
    const origins = link.program.types.binding(signature.result.origins);
    for (let index: uint32 = 0; index < origins.count(); index += 1) {
        const row = origins.at(index);
        const position = row.parameter;
        if (
            position !== null &&
            !row.carried &&
            row.fieldCount() !== 0 &&
            rowAt(signature.parameters, position).position === id.position
        ) {
            return row.access.mutable();
        }
    }
    return null;
}

// A result that names the input returns its place, so the input keeps its String.
function returnsInput(link: Link, body: SelectedBody, id: BindingRef): boolean {
    const signature: borrow<Signature> = body.signature;
    const origins = link.program.types.binding(signature.result.origins);
    for (let index: uint32 = 0; index < origins.count(); index += 1) {
        const position = origins.at(index).parameter;
        if (position !== null && rowAt(signature.parameters, position).position === id.position) {
            return true;
        }
    }
    return false;
}

// Whether the input shows a value of a parameter of this function: key: ReadOf[K, o]. An input with a requirement that no loan
// outlives is the object itself: rule: R.
export function parameterInput(link: Link, body: SelectedBody, id: BindingRef): boolean {
    const row = body.binding(id);
    const key = body.id;
    const declared = row.declared;
    if (!row.mode.read() || link.inDevice() || !is<Id<InstanceKey>>(key) || declared === null) {
        return false;
    }
    if (!variableLoan(link, key, declared)) {
        return false;
    }
    const position = routineSubject(link.program, link.layout.selected, key).position(link.program, declared);
    const first = link.names.families.groups.routine(key);
    return position === null || row.storage.escapes || !link.names.families.contracts.bounded(first, position);
}

// The writer of an input and each of its callers ask here for the form of a text.
export function textInput(link: Link, body: SelectedBody, id: BindingRef): boolean {
    const row = body.binding(id);
    if (parameterInput(link, body, id)) {
        return false;
    }
    return (
        (row.mode.read() && spanArm(link, row.type) && storedAccess(link, body, id) !== null) ||
        spanInput(link, body, id)
    );
}

function spanInput(link: Link, body: SelectedBody, id: BindingRef): boolean {
    const row = body.binding(id);
    if (body.canSuspend || link.inDevice() || !row.mode.read() || !link.program.types.kind(row.type).same(kindString)) {
        return false;
    }
    return (
        !returnsInput(link, body, id) &&
        !row.storage.suspended &&
        // A stored text is a span with the origin of its bytes. It needs no address of a String.
        (!row.storage.addressRequired || link.names.families.groups.storedLoan(row.storage)) &&
        !row.storage.captured &&
        !link.names.families.groups.interfaceLoan(row.storage)
    );
}

// Whether the type of a constructor input names the origin for change of its object: facts: Facts[_, Self.origin_m].
export function namesChange(link: Link, body: SelectedBody, id: BindingRef): boolean {
    const row = body.binding(id);
    const built = body.signature.result.type;
    if (!is<ConstructorBody>(body.form) || !changesLoans(link, row.type) || !changesLoans(link, built)) {
        return false;
    }
    const access = storedAccess(link, body, id);
    return carriedInput(link, body, id) || (access !== null && !access);
}

// Whether the constructor keeps the view of a union with the origins of its object.
export function storedView(link: Link, body: SelectedBody, id: BindingRef): boolean {
    const row = body.binding(id);
    return (
        row.mode.read() &&
        loanForm(link.program, row.type, false).same(loanUnion) &&
        storedAccess(link, body, id) !== null &&
        (!changesLoans(link, row.type) || changesLoans(link, body.signature.result.type))
    );
}

// Whether the constructor takes the origin for reading of its object from this record, which it stores for change.
// An input that gives a loan for reading names it otherwise: on: Decisions[Self.origin_r, _].
export function leadsReads(link: Link, body: SelectedBody, id: BindingRef): boolean {
    const signature: borrow<Signature> = body.signature;
    let found: uint32 | null = null;
    for (let i: uint32 = 0; i < rowCount(signature.parameters); i += 1) {
        const parameter = rowAt(signature.parameters, i);
        const access = storedAccess(link, body, parameter);
        const row = body.binding(parameter);
        if (access === null) {
            if (carriedInput(link, body, parameter) && readsLoans(link, row.type)) {
                return false;
            }
            continue;
        }
        if (!access) {
            return false;
        }
        if (found === null && loanRecord(link, row.type) && readsLoans(link, row.type)) {
            found = parameter.position;
        }
    }
    return found !== null && found === id.position;
}
