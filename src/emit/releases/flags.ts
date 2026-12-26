import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { EdgeWay } from "@core/bodies/edge";
import type { Flag, FlagId } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import type { mut, uint32 } from "@platform/core";
import { ReleaseFlags } from "@program/targets/flags";
import type { Releases } from "@program/targets/releases";
import { Binding } from "../../tree/binding.js";
import { type Expression, Variable } from "../../tree/expression.js";
import { Literal } from "../../tree/literal.js";
import { Assign, Branch, Declare, type Statement } from "../../tree/statement.js";
import type { Tree } from "../../tree/tree.js";
import { Parameter, Type } from "../../tree/type.js";

export class Flags {
    readonly plan: ReleaseFlags;
    private names: IdList<Binding>;

    constructor(code: Verified, lists: Releases, tree: mut<Tree>) {
        this.plan = new ReleaseFlags(code, lists, null);
        this.names = new IdList<Binding>();
        for (let i: uint32 = 0; i < this.plan.count(); i += 1) {
            this.names.append(tree.bindings.add(new Binding(0, "live", false, null)));
        }
    }

    declare(tree: mut<Tree>, code: Verified, scope: ScopeId, out: mut<IdList<Statement>>): void {
        for (let i = this.plan.begin(scope); i !== 0; i = this.plan.next(i - 1)) {
            const id = new Id<Flag>(i - 1);
            const name = this.names.at(id.position);
            const type = new Type("bool", null, null, null);
            out.append(tree.addStatement(new Declare(new Parameter(name, type))));
            out.append(this.set(tree, id, code.facts.flags.at(id).start));
        }
    }

    value(tree: mut<Tree>, flag: FlagId): Id<Expression> {
        return tree.expressions.add(new Variable(this.names.at(flag.position)));
    }

    set(tree: mut<Tree>, flag: FlagId, value: boolean): Id<Statement> {
        const literal = tree.expressions.add(new Literal(new Type("bool", null, null, null), 0, value ? 1 : 0));
        return tree.addStatement(new Assign(this.names.at(flag.position), literal));
    }

    // Guarded changes see the old value of the guard.
    on(tree: mut<Tree>, id: OperationId, way: EdgeWay, out: mut<IdList<Statement>>): void {
        for (let pass: uint32 = 0; pass < 2; pass += 1) {
            let link = this.plan.changes(id);
            while (link !== 0) {
                const edge = this.plan.edge(link - 1);
                link = edge.next;
                const unless = edge.unless;
                if (!edge.way.same(way) || (unless === null) !== (pass === 1)) continue;
                const action = this.set(tree, edge.flag, edge.value);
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
}
