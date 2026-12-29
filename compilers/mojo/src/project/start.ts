import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type mut } from "@platform/core";
import { printModule } from "../printer/module.js";
import { runtimeReport } from "../runtime/catalog.js";
import { Binding } from "../tree/binding.js";
import { type Expression, Invoke, Reference } from "../tree/expression.js";
import { FunctionItem, Import } from "../tree/item.js";
import { Routine } from "../tree/routine.js";
import { Evaluate, Handler, Protect, type Statement } from "../tree/statement.js";
import { Tree } from "../tree/tree.js";
import { type Parameter, Outcome } from "../tree/type.js";
import { MojoFile } from "./files.js";

function call(tree: mut<Tree>, module: string, symbol: string, name: string, input: Id<Binding> | null): Id<Statement> {
    const binding = tree.bindings.add(new Binding(name));
    tree.items.add(new Import(module, symbol, binding));
    const target = tree.expressions.add(new Reference(binding));
    let inputs = new IdList<Expression>();
    if (input !== null) {
        inputs.append(tree.expressions.add(new Reference(input)));
    }
    const run = tree.expressions.run(inputs);
    const value = tree.expressions.add(new Invoke(target, run, false));
    return tree.addStatement(new Evaluate(value, true));
}

// The selected entry already owns launch, drainage and shutdown.
export function startModule(module: string, symbol: string, fails: boolean): MojoFile {
    let tree = new Tree();
    const start = call(tree, module, symbol, "program", null);
    let body = new IdList<Statement>();
    body.append(start);
    if (fails) {
        const error = tree.bindings.add(new Binding("failure"));
        let caught = new IdList<Statement>();
        const report = call(tree, runtimeReport.module, runtimeReport.name, "report", error);
        caught.append(report);
        const block = tree.block(body);
        const handler = new Handler(error, tree.block(caught));
        body.clear();
        body.append(tree.addStatement(new Protect(block, handler, null)));
    }
    const main = tree.bindings.add(new Binding("main"));
    const parameters = tree.parameters.run(new IdList<Parameter>());
    const block = tree.block(body);
    tree.items.add(new FunctionItem(main, new Routine(parameters, new Outcome(null, null), block, false, null)));
    return new MojoFile("start.mojo", printModule(tree));
}
