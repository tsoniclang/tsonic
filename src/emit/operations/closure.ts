import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { OperationId, OperationRow } from "@core/operations/operation";
import { Environments } from "../../layout/environment.js";
import { Binding } from "../../tree/binding.js";
import { Construction, type Statement } from "../../tree/statement.js";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import { ClosureBuild } from "@core/operations/build";
import type { Program } from "@program/rows/program";
import { is, move, type borrow, type mut, type uint32 } from "@platform/core";
import { arrowPath, closureName } from "../../selection/names.js";
import { environmentName, walks } from "../../layout/environment.js";
import { placeText } from "../frame/link.js";
import { TaskStart, Captured, Initializer, FunctionValue, ObjectValue } from "../../tree/expression.js";
import { Assign } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";

export class Closures {
    private readonly local: Uint32Vector;
    private readonly frame: borrow<Frame, frame>;

    constructor(tree: mut<Tree>, frame: Frame, code: Verified, statements: mut<IdList<Statement>>) {
        this.frame = frame;
        const environments = new Environments(code);
        let local = zeros(code.body.rows.operations.count());
        for (let i: uint32 = 0; i < local.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            if (!environments.inside(id)) continue;
            const row = code.body.rows.operations.at(id).operation;
            if (!is<ClosureBuild>(row)) continue;
            const name = tree.bindings.add(new Binding("capture", false, null));
            statements.append(tree.addStatement(new Construction(name, environmentName(row.body), false)));
            local.replace(i, name.position + 1);
        }
        this.local = move(local);
    }

    make(tree: mut<Tree>, program: Program, code: Verified, operation: OperationId): Assign | null {
        const frame = this.frame;
        const row = code.body.rows.operations.at(operation).operation;
        if (!is<ClosureBuild>(row)) return null;
        const body = program.rows.closures.at(row.body);
        if (row.captures.count !== body.code.body.captures.count) return null;
        const id = code.body.rows.slots.at(row.result).type;
        let effect: TaskStart | boolean = body.code.facts.fails;
        if (body.form.waits && !body.form.yields) {
            const output = program.types.argument(body.signature.result, 0);
            effect = new TaskStart(placeText(program, body.origin), frame.layout.taskRelease(output));
        }
        const value = new FunctionValue(arrowPath(id), closureName(row.body), body.signature.inputs.count, effect);
        if (row.captures.count === 0) return new Assign(frame.name(row.result), tree.expressions.add(value));
        let fields = new IdList<Initializer>();
        for (let i: uint32 = 0; i < row.captures.count; i += 1) {
            const field = code.body.rows.captures.at(code.body.rows.pool.at(row.captures, i));
            const input = taken(tree, frame, program, field.value);
            if (input === null) return null;
            fields.append(tree.initializers.add(new Initializer(i, input)));
        }
        const name = environmentName(row.body);
        const run = tree.initializers.run(fields);
        const object = tree.expressions.add(new ObjectValue(name, run, false));
        const number = this.local.at(operation.position);
        const local = number === 0 ? null : new Id<Binding>(number - 1);
        return new Assign(frame.name(row.result), tree.expressions.add(new Captured(value, name, object, local, walks(program, frame.layout.releasing, row.body))));
    }
}
