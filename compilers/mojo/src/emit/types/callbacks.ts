// Typed entries for functions supplied by a native caller (LLD 04 §6).
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { releaseName } from "../../layout/view.js";
import { runtimeFailure, runtimeKnown, runtimeTakeobject } from "../../runtime/catalog.js";
import { temporary } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { copyNever, type Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Evaluate, type Statement, Variable } from "../../tree/statement.js";
import { conventionPlace, conventionRead, MethodType, Outcome, Parameter, SignatureInput } from "../../tree/type.js";
import { applied } from "../adapters/apply.js";
import { type ExpressionId, invoke, load, member, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { closedInput, pointerTo, objectPointer } from "./typing.js";

// Local alternatives are numbered from zero by the selected rows. The last UInt32 is never a row.
export const nativeCode: uint32 = 0xffff_ffff;

// A read loan keeps a pointer to the executor of the caller, an owned function a counted handle of its own.
export function holdsExecutor(link: Link, type: TypeId, owned: boolean): boolean {
    return link.layout.valueLooped(type) || (owned && link.layout.releaseLooped(type));
}

// The call supplies the origins of its read arguments. A ref place still crosses as a pointer.
export function nativeRecord(link: mut<Link>, type: TypeId, methods: IdList<Method>): void {
    const pointer = objectPointer(link);
    const receiver = new SignatureInput(conventionRead, pointer);
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField("context", pointer)));
    for (let i: uint32 = 0; i < methods.count(); i += 1) {
        const row = link.tree.methods.at(methods.at(i));
        const name = row.name;
        const inputs = row.routine.parameters;
        const throws = link.layout.releasing.throws(type);
        // The end of a native object raises `Failure`. Only the end of the whole value names the error type of its caller.
        const error = throws ? link.runtimeType(runtimeFailure) : null;
        const outcome = row.variables === null ? row.routine.outcome : new Outcome(null, error);
        let parameters = new IdList<Parameter>();
        for (let j: uint32 = 0; j < inputs.count; j += 1) {
            const id = link.tree.parameters.item(inputs, j);
            const input = link.tree.parameters.at(id);
            const place = input.convention.same(conventionPlace);
            const binding = input.binding;
            const convention = place ? conventionRead : input.convention;
            let form = input.type;
            if (place) {
                const target = closedInput(link, input.type);
                form = pointerTo(link, target, false);
            }
            parameters.append(link.tree.parameters.add(new Parameter(convention, binding, form)));
        }
        const argumentsOfEntry = link.tree.parameters.run(parameters);
        const signature = new MethodType(receiver, argumentsOfEntry, outcome, true);
        const form = link.plain(signature);
        fields.append(link.tree.fields.add(new StructField(name, form)));
    }
    const name = link.nativeRecord(type);
    const form = new StructForm(false, null, copyNever, null, null);
    const all = link.tree.fields.run(fields);
    const empty = link.tree.methods.run(new IdList<Method>());
    link.item(new StructItem(name, form, all, empty, null));
}

// A consuming method or end takes the record before the call. A borrowed call leaves it in place.
export function nativeReceiver(
    link: mut<Link>,
    type: TypeId,
    object: ExpressionId,
    consume: boolean,
    body: mut<IdList<Statement>>,
): ExpressionId {
    const name = link.nativeRecord(type);
    const form = link.plain(name);
    if (!consume) {
        const pointer = applied(link, runtimeKnown, form, object);
        return load(link.tree, pointer, false);
    }
    const record = link.tree.bindings.add(temporary("callback", 1));
    const taken = applied(link, runtimeTakeobject, form, object);
    body.append(link.tree.addStatement(new Variable(record, form, taken)));
    return reference(link.tree, record);
}

export function nativeEnd(
    link: mut<Link>,
    type: TypeId,
    object: ExpressionId,
    loop: ExpressionId | null,
    body: mut<IdList<Statement>>,
): void {
    const record = nativeReceiver(link, type, object, true, body);
    let inputs = new IdList<Expression>();
    inputs.append(member(link.tree, record, "context"));
    if (loop !== null) {
        inputs.append(loop);
    }
    const end = member(link.tree, record, releaseName);
    const call = invoke(link.tree, end, inputs);
    body.append(link.tree.addStatement(new Evaluate(call, true)));
}
