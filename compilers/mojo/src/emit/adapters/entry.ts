import { protocolChanges } from "../frame/origins.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId } from "@core/storage/key";
import { Error, move, type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import { runtimeFailure } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { receiver } from "../../tree/expression.js";
import { copyNever, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, Protect, type Statement } from "../../tree/statement.js";
import { conventionEnd, conventionRead, Outcome, Parameter } from "../../tree/type.js";
import { type ExpressionId, invoke1, member, method0, method1, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { fieldEnding, takenField } from "../releases/ending.js";
import { add } from "../releases/stepped.js";
import { changesLoans, readsLoans, valueType } from "../types/typing.js";

// LLD 10. Executor.enter consumes a zero-input job. The native receiver
// lends itself to invoke, including while the job's captures are retired.

function invokeEntry(link: mut<Link>, operation: TypeId, owner: TypeId): Method {
    const name = link.tree.bindings.add(new Binding("executor"));
    const type = valueType(link, owner);
    let parameters = new IdList<Parameter>();
    parameters.append(link.tree.parameters.add(new Parameter(conventionRead, name, type)));
    const executor = reference(link.tree, name);
    const self = link.tree.addExpression(receiver);
    const field = member(link.tree, self, "operation");
    let statements = new IdList<Statement>();
    // The call of a function that is called once ends its captures itself.
    const ends = link.layout.releasing.requiresPlan(operation) && !link.program.callableOnce(operation);
    const action = ends ? takenField(link, operation, field, statements) : field;
    const call = link.layout.valueLooped(operation)
        ? method1(link.tree, action, "call", executor)
        : method0(link.tree, action, "call");
    let calling = new IdList<Statement>();
    add(link, calling, new Evaluate(call, true));
    if (ends) {
        const end = fieldEnding(link, operation, action, executor);
        let cleanup = new IdList<Statement>();
        add(link, cleanup, end);
        const last = link.tree.block(cleanup);
        const called = link.tree.block(calling);
        add(link, statements, new Protect(called, null, last));
    } else {
        statements = move(calling);
    }
    const body = link.tree.block(statements);
    const args = link.tree.parameters.run(parameters);
    const result = new Outcome(null, link.runtimeType(runtimeFailure));
    return new Method("invoke", conventionEnd, null, new Routine(args, result, body, false, null));
}

function entryType(link: mut<Link>, id: ExternalId, operation: TypeId): Id<Binding> {
    const executor = link.layout.selected.facts.driver.executor;
    if (executor === null) {
        throw new Error("A receiver entry needs the selected executor type");
    }
    const source = link.names.functions.type(executor.position).module;
    const trait = link.library(source, "Entry");
    const inside = link.inside;
    link.inside = true;
    const value = valueType(link, operation);
    link.inside = false;
    const mutableLoans = changesLoans(link, operation);
    const form = new StructForm(
        readsLoans(link, operation),
        protocolChanges(link, mutableLoans),
        copyNever,
        null,
        trait,
    );
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField("operation", value)));
    let methods = new IdList<Method>();
    const invoke = invokeEntry(link, operation, executor);
    methods.append(link.tree.methods.add(invoke));
    const name = link.tree.bindings.add(new Binding(concat("Entry_", decimal(id.position))));
    const data = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(name, form, data, functions, null));
    link.inside = inside;
    return name;
}

export function receiverEntry(
    link: mut<Link>,
    id: ExternalId,
    type: TypeId,
    value: ExpressionId,
    input: uint32,
): ExpressionId {
    let position = link.localAdapters.lookup(id.position, input + 1);
    if (position === null) {
        position = entryType(link, id, type).position;
        link.localAdapters.insert(id.position, input + 1, position);
    }
    const constructor = reference(link.tree, new Id<Binding>(position));
    return invoke1(link.tree, constructor, value);
}
