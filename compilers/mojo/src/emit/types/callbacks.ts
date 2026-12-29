// Thin addresses in both directions at the native boundary (LLD 04 §6).
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { concat } from "../../platform/format.js";
import { releaseName } from "../../layout/view.js";
import { runtimeCallbacks, runtimeKnown, runtimeTakeobject, runtimeValueas } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { copyNever, FunctionItem, type Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, Return, type Statement, Variable } from "../../tree/statement.js";
import { conventionRead, type Parameter, MethodType, Outcome, SignatureInput } from "../../tree/type.js";
import { applied, applied2 } from "../adapters/apply.js";
import { type ExpressionId, integer, invoke, load, member, reference, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { intrinsicNoneType } from "../../tree/intrinsic.js";
import { origin, pointerTo, typeOf1, valueType } from "./typing.js";

// Local alternatives are numbered from zero by the selected rows. The last UInt32 is never a row.
export const nativeCode: uint32 = 0xffff_ffff;

// The public record and its uses take the exact signature of each dispatch method.
export function nativeRecord(link: mut<Link>, type: TypeId, methods: IdList<Method>): void {
    const nothing = link.plain(intrinsicNoneType);
    const pointer = pointerTo(link, nothing, false);
    const receiver = new SignatureInput(conventionRead, pointer);
    let fields = new IdList<StructField>();
    link.inside = true;
    const context = pointerTo(link, nothing, false);
    link.inside = false;
    fields.append(link.tree.fields.add(new StructField("context", context)));
    for (let i: uint32 = 0; i < methods.count(); i += 1) {
        const row = link.tree.methods.at(methods.at(i));
        const name = row.name;
        const signature = new MethodType(receiver, row.routine.parameters, row.routine.outcome, true);
        const form = link.plain(signature);
        fields.append(link.tree.fields.add(new StructField(name, form)));
    }
    const name = link.nativeRecord(type);
    const form = new StructForm(true, false, copyNever, null, null);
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
    const from = origin(link, false);
    const form = typeOf1(link, name, from);
    if (!consume) {
        const pointer = applied(link, runtimeKnown, form, object);
        return load(link.tree, pointer, false);
    }
    const record = link.tree.bindings.add(new Binding(null));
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

const tableName = "CallbackMethods";
export const makeCallbacks = "callbackmethods";

export function callbackSlot(link: mut<Link>): ExpressionId {
    const position = link.layout.bits.behind() + link.names.functions.afterStates();
    return integer(link.tree, position);
}

// A field with the exact type and the unbound method that initializes it.
export class CallbackTable {
    private fields: IdList<StructField>;
    private values: IdList<Expression>;

    constructor() {
        this.fields = new IdList<StructField>();
        this.values = new IdList<Expression>();
    }

    add(this: mut<CallbackTable>, link: mut<Link>, type: TypeId, method: Id<Method>): StructField {
        const form = valueType(link, type);
        const row = link.tree.methods.at(method);
        const receiver = new SignatureInput(row.self, form);
        const signature = link.plain(new MethodType(receiver, row.routine.parameters, row.routine.outcome, true));
        const name = row.name;
        const field = new StructField(concat(name, link.names.structs.at(type).name), signature);
        this.fields.append(link.tree.fields.add(field));
        const owner = typeValue(link.tree, form);
        this.values.append(member(link.tree, owner, name));
        return field;
    }

    write(link: mut<Link>): void {
        if (this.fields.count() === 0) {
            return;
        }
        const table = link.common(tableName);
        const form = new StructForm(false, false, copyNever, null, null);
        const fields = link.tree.fields.run(this.fields);
        const methods = link.tree.methods.run(new IdList<Method>());
        link.item(new StructItem(table, form, fields, methods, null));
        const name = reference(link.tree, table);
        const result = invoke(link.tree, name, this.values);
        let statements = new IdList<Statement>();
        statements.append(link.tree.addStatement(new Return(result)));
        const binding = link.common(makeCallbacks);
        const parameters = link.tree.parameters.run(new IdList<Parameter>());
        const outcome = new Outcome(link.plain(table), null);
        const body = link.tree.block(statements);
        link.item(new FunctionItem(binding, new Routine(parameters, outcome, body, false, null)));
    }
}

// Copy just the typed address before passing the loop for change to the call.
export function callbackAction(
    link: mut<Link>,
    loop: ExpressionId,
    field: StructField,
    body: mut<IdList<Statement>>,
): ExpressionId {
    const table = link.common(tableName);
    const type = link.plain(table);
    const number = callbackSlot(link);
    const pointer = applied2(link, runtimeCallbacks, type, loop, number);
    const value = load(link.tree, pointer, false);
    const method = member(link.tree, value, field.name);
    const action = link.tree.bindings.add(new Binding("action"));
    body.append(link.tree.addStatement(new Variable(action, field.type, method)));
    return reference(link.tree, action);
}

// The wrapper field carries the origin of the struct. The function parameter has the usual wildcard.
export function callbackReceiver(link: mut<Link>, type: TypeId, value: ExpressionId): ExpressionId {
    const form = valueType(link, type);
    return applied(link, runtimeValueas, form, value);
}
