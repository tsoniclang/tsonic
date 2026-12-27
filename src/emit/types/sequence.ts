import type { FrameName } from "../../selection/frames.js";
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { kindMatch } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeAddress, runtimeEndsequence, runtimeEndsequencelooped, runtimeFailure, runtimeHeadat, runtimeMatches, runtimeNextitem,
    runtimeNextitemlooped, runtimeUnreached } from "../../runtime/catalog.js";
import { receiver } from "../../tree/expression.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { copyNever, Method, StructField, StructItem } from "../../tree/item.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Evaluate, If, Return, type Statement } from "../../tree/statement.js";
import { type Parameter, conventionEnd, Outcome, type Type } from "../../tree/type.js";
import { applied, applied2, runtimeCall } from "../adapters/apply.js";
import { structForm } from "../releases/ending.js";
import { binary, type ExpressionId, integer, invoke0, member, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { frameTypeAt, loopParameter, typeOf1 } from "./typing.js";

const addressName = "at";

function address(link: mut<Link>): ExpressionId {
    const self = link.tree.expressions.add(receiver);
    return member(link.tree, self, addressName);
}

// A function with a branch for each generator: def next(deinit self, mut loop: Loop) raises Failure -> Optional[Address]
function branching(link: mut<Link>, type: TypeId, name: string, result: Id<Type> | null): Method {
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const rows = link.names.frames.of(type);
    let statements = new IdList<Statement>();
    // Every sequence of matches can be the one of `findAll`, whose frame has the number 0.
    const matching = link.program.types.kind(link.program.types.argument(type, 0)).same(kindMatch);
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
        const index = rowAt(rows, position);
        const row: FrameName = link.names.frames.row(index);
        const form = frameTypeAt(link, index);
        const at = address(link);
        let call = at;
        if (link.layout.looped(row.body)) call = applied2(link, result === null ? runtimeEndsequencelooped : runtimeNextitemlooped, form, at, loop);
        else call = applied(link, result === null ? runtimeEndsequence : runtimeNextitem, form, at);
        let inside = new IdList<Statement>();
        const last = position + 1 === rowCount(rows) && !matching;
        inside.append(link.tree.addStatement(result === null ? new Evaluate(call, true) : new Return(call)));
        if (last) {
            statements.append(inside.at(0));
            continue;
        }
        if (result === null) inside.append(link.tree.addStatement(new Return(null)));
        const from = address(link);
        const head = runtimeCall(link, runtimeHeadat, from);
        const number = member(link.tree, head, "number");
        const wanted = integer(link.tree, index + 1);
        const test = binary(link.tree, operatorEqual, number, wanted);
        const taken = link.tree.block(inside);
        statements.append(link.tree.addStatement(new If(test, taken, null)));
    }
    if (matching) {
        const form = link.runtimeType(runtimeMatches);
        const at = address(link);
        const call = applied(link, result === null ? runtimeEndsequence : runtimeNextitem, form, at);
        statements.append(link.tree.addStatement(result === null ? new Evaluate(call, true) : new Return(call)));
    } else if (rowCount(rows) === 0) {
        // No generator of the program gives this type.
        const unreached = link.runtime(runtimeUnreached);
        const callee = reference(link.tree, unreached);
        const call = invoke0(link.tree, callee);
        statements.append(link.tree.addStatement(new Evaluate(call, true)));
    }
    const error = link.runtimeType(runtimeFailure);
    const parameters = link.tree.parameters.run(inputs);
    const direct = result !== null && rowCount(rows) === 1 && !matching;
    return new Method(name, conventionEnd, null, new Routine(parameters, new Outcome(result, error), link.tree.block(statements), direct, null));
}

// The struct of `Sequence<T>`: the address of a frame.
export function writeSequence(link: mut<Link>, type: TypeId): void {
    const binding = link.struct(type);
    const at = link.runtimeType(runtimeAddress);
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField(addressName, at)));
    let methods = new IdList<Method>();
    const again = typeOf1(link, intrinsicOptional, at);
    const next = branching(link, type, "next", again);
    methods.append(link.tree.methods.add(next));
    const release = branching(link, type, "release", null);
    methods.append(link.tree.methods.add(release));
    const form = structForm(link, type, copyNever);
    const all = link.tree.fields.run(fields);
    const functions = link.tree.methods.run(methods);
    link.item(new StructItem(binding, form, all, functions, null));
}
