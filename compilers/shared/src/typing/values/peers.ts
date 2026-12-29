import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { chargeExpression } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { domainFloat64, domainInt32, type NumericDomain } from "../../names/declarations/standard.js";
import { Error, is, type mut } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { Binary, Unary } from "../../syntax/nodes/expression.js";
import { floatLiteral, integerLiteral, Literal, stepLiteral } from "../../syntax/tokens/leaves.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { unaryGroupedExpression } from "../../syntax/tokens/operation-roles.js";
import { comparison, opPower, shift } from "../../syntax/tokens/operators.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { binaryOperator, unaryOperator } from "./operators.js";

// A literal-only tree has a preferred default, but an established peer can supply its domain.
// Query each node once, including the negative answers on a long chain of additions.
export class Peers {
    private index: PairIndex;
    private defaults: List<NumericDomain | null>;

    constructor() {
        this.index = new PairIndex();
        this.defaults = createList<NumericDomain | null>();
    }

    at(node: NodeId): NumericDomain | null {
        const position = this.index.lookup(node.position, 0);
        if (position === null) {
            throw new Error("Unexamined numeric operand");
        }
        return rowAt(this.defaults, position);
    }

    private record(this: mut<Peers>, node: NodeId, domain: NumericDomain | null): void {
        this.index.insert(node.position, 0, rowCount(this.defaults));
        appendRow(this.defaults, domain);
    }

    private combine(node: NodeId, data: Binary): NumericDomain | null {
        const left = this.at(data.left.of(node));
        const right = this.at(data.right.of(node));
        if (left === null || right === null) {
            return null;
        }
        const operator = binaryOperator(data.operator);
        if (operator === null || comparison(operator)) {
            return null;
        }
        if (shift(operator) || operator.same(opPower)) {
            return left;
        }
        return left.same(domainFloat64) ? left : right;
    }

    inspect(this: mut<Peers>, syntax: Syntax, root: NodeId, reports: mut<Reports>): NumericDomain | null {
        if (this.index.lookup(root.position, 0) !== null) {
            return this.at(root);
        }
        let work = new IdList<Node>();
        work.append(root);
        while (work.count() !== 0) {
            const node = work.at(work.count() - 1);
            const data = syntax.production(node);
            let domain: NumericDomain | null = null;
            if (!reports.admitWork(chargeExpression, 1, syntax.span(node))) {
                return null;
            }
            if (is<Literal>(data)) {
                if (data.same(integerLiteral) || data.same(stepLiteral)) {
                    domain = domainInt32;
                }
                if (data.same(floatLiteral)) {
                    domain = domainFloat64;
                }
            } else if (
                is<Unary>(data) &&
                (data.operator.same(unaryGroupedExpression) || unaryOperator(data.operator) !== null)
            ) {
                const input = data.operand.of(node);
                if (this.index.lookup(input.position, 0) === null) {
                    work.append(input);
                    continue;
                }
                domain = this.at(input);
            } else if (is<Binary>(data)) {
                const left = data.left.of(node);
                const right = data.right.of(node);
                if (this.index.lookup(left.position, 0) === null) {
                    work.append(left);
                    continue;
                }
                if (this.index.lookup(right.position, 0) === null) {
                    work.append(right);
                    continue;
                }
                domain = this.combine(node, data);
            }
            this.record(node, domain);
            work.pop();
        }
        return this.at(root);
    }
}
