import { IdList } from "@base/identity/list";
import type { DeliveryId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import type { mut, uint32 } from "@platform/core";
import type { Layout } from "../../layout/layout.js";
import { memberName, releaseName, stepName, valueName } from "../../layout/model/view.js";
import { Binding } from "../../tree/binding.js";
import { Assign, FieldValue } from "../../tree/expression.js";
import { keywordThis } from "../../tree/literal.js";
import { FunctionItem, StartItem } from "../../tree/module.js";
import { plainRoutine, Routine } from "../../tree/routine.js";
import { Evaluate, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Closed } from "../frame/closed.js";
import { type ExpressionId, member, object, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { releaser } from "../releases/release.js";
import { returns, stepOf } from "../releases/unwind.js";
import { viewName } from "../values/view.js";

// The functions of the class, and its release.
function table(link: mut<Link>, program: Program, layout: Layout, id: DeliveryId): ExpressionId {
    const row = program.delivery(id);
    let fields = new IdList<FieldValue>();
    for (let position: uint32 = 0; position < row.functions.count; position += 1) {
        const binding = link.instance(program, program.at(row.functions, position));
        const callee = reference(link.tree, binding);
        fields.append(link.tree.fields.add(new FieldValue(memberName(position), callee)));
    }
    const types = new Closed(program, layout, null);
    // A class that no value of the interface comes back to has its release as the step. It ignores the list.
    const release =
        (returns(types, row.seen, row.concrete) ||
            (layout.releasing.group(row.seen) !== null && layout.selection.needsExecutorRelease(row.concrete))) &&
        layout.releasing.has(row.concrete)
            ? stepOf(link, row.concrete)
            : releaser(link, program, layout, row.concrete);
    fields.append(
        link.tree.fields.add(
            new FieldValue(layout.releasing.group(row.seen) === null ? releaseName : stepName, release),
        ),
    );
    return object(link.tree, fields);
}

// An input of a constructor, and the statement that stores it in the field of this name.
function stored(tree: mut<Tree>, name: string, inputs: mut<IdList<Binding>>, statements: mut<IdList<Statement>>): void {
    const input = tree.bindings.add(new Binding(name));
    inputs.append(input);
    const made: ExpressionId = tree.expressions.add(keywordThis);
    const target = member(tree, made, name);
    const value = reference(tree, input);
    const assign: ExpressionId = tree.expressions.add(new Assign(target, value));
    statements.append(tree.addStatement(new Evaluate(assign)));
}

// Writes the constructor of the interface values of a class. The table is its prototype.
export function writeView(link: mut<Link>, program: Program, layout: Layout, id: DeliveryId): void {
    const binding = link.view(id, viewName(program, id));
    let inputs = new IdList<Binding>();
    let statements = new IdList<Statement>();
    stored(link.tree, valueName, inputs, statements);
    const parameters = link.tree.bindings.run(inputs);
    const body = link.tree.block(statements);
    link.item(new FunctionItem(binding, plainRoutine, new Routine(parameters, body)));
    const callee = reference(link.tree, binding);
    const prototype = member(link.tree, callee, "prototype");
    const functions = table(link, program, layout, id);
    const assign: ExpressionId = link.tree.expressions.add(new Assign(prototype, functions));
    link.item(new StartItem(assign));
}
