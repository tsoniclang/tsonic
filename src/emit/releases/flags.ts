import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ActionId, FlagId } from "@core/bodies/release";
import type { StartId } from "@core/bodies/ways";
import type { Verified } from "@core/bodies/verified";
import type { ScopeId } from "@core/storage/marks";
import { type borrow, move, type mut, type uint32 } from "@platform/core";
import type { Projection } from "@program/targets/control/releases";
import { Binding } from "../../tree/binding.js";
import { type Expression, Variable } from "../../tree/expression.js";
import { Literal } from "../../tree/literal.js";
import { Assign, Branch, Declare, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Parameter, Type } from "../../tree/type.js";

export class Flags {
    private readonly names: IdList<Binding>;
    private readonly code: borrow<Verified, code>;

    constructor(code: Verified, tree: mut<Tree>) {
        this.code = code;
        let names = new IdList<Binding>();
        for (let i: uint32 = 0; i < code.flagCount(); i += 1) {
            names.append(tree.bindings.add(new Binding(0, "live", false, null)));
        }
        this.names = move(names);
    }

    declare(tree: mut<Tree>, plan: Projection, scope: ScopeId, out: mut<IdList<Statement>>): void {
        const flags = plan.flags(scope);
        for (let i: uint32 = 0; i < flags.count(); i += 1) {
            const id = flags.at(i);
            const name = this.names.at(id.position);
            const type = new Type("bool", null, null, null);
            out.append(tree.addStatement(new Declare(new Parameter(name, type))));
            out.append(this.set(tree, id, this.code.flag(id).start));
        }
    }

    value(tree: mut<Tree>, flag: FlagId): Id<Expression> {
        return tree.expressions.add(new Variable(this.names.at(flag.position)));
    }

    private set(tree: mut<Tree>, flag: FlagId, value: boolean): Id<Statement> {
        const literal = tree.expressions.add(new Literal(new Type("bool", null, null, null), 0, value ? 1 : 0));
        return tree.addStatement(new Assign(this.names.at(flag.position), literal));
    }

    on(tree: mut<Tree>, plan: Projection, point: StartId | ActionId, out: mut<IdList<Statement>>): void {
        const changes = plan.changes(point);
        for (let i: uint32 = 0; i < changes.count(); i += 1) {
            const edge = this.code.change(changes.at(i));
            const action = this.set(tree, edge.flag, edge.value);
            const unless = edge.unless;
            if (unless === null) out.append(action);
            else {
                let updates = new IdList<Statement>();
                updates.append(action);
                const empty = tree.block(new IdList<Statement>());
                const no = tree.block(updates);
                const test = this.value(tree, unless);
                out.append(tree.addStatement(new Branch(test, empty, no)));
            }
        }
    }
}
