// Function addresses for native callbacks. Only newloop asks for them, outside a cycle of registrations (LLD 04 §6).
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { concat } from "../../platform/format.js";
import { runtimeCallbacks, runtimeValueas } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { copyNever, FunctionItem, type Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Return, type Statement, Variable } from "../../tree/statement.js";
import { type Parameter, MethodType, Outcome, SignatureInput } from "../../tree/type.js";
import { applied, applied2 } from "../adapters/apply.js";
import { type ExpressionId, integer, invoke, load, member, reference, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { valueType } from "./typing.js";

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
        if (this.fields.count() === 0) return;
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
export function callbackAction(link: mut<Link>, loop: ExpressionId, field: StructField, body: mut<IdList<Statement>>): ExpressionId {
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
