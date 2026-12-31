import { PairIndex } from "../../base/identity/pair-index.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { createNames, internName, type Names } from "../../platform/names.js";
import { NumericOperation, NumericConversion } from "../domains/operators.js";
import { ScalarForm, SelectedCall, type CalculationOp } from "../rows/type-rows.js";

export class TypeKeys {
    private texts: Names;
    private prefixes: PairIndex;

    constructor() {
        this.texts = createNames();
        this.prefixes = new PairIndex();
    }

    // Zero starts a sequence. Its first word distinguishes the operation forms.
    word(this: mut<TypeKeys>, prior: uint32, item: uint32): uint32 {
        const next = this.prefixes.count() + 1;
        return this.prefixes.insert(prior, item, next) ?? next;
    }

    textKey(this: mut<TypeKeys>, text: string): uint32 {
        const key = internName(this.texts, text);
        if (key === null) {
            throw new Error("Exhausted text identities");
        }
        return key;
    }

    operationKey(this: mut<TypeKeys>, op: CalculationOp): uint32 {
        if (is<SelectedCall>(op)) {
            const start = this.word(0, 0);
            const target = this.word(start, op.target.position);
            const receiver = this.word(target, op.self === null ? 0 : op.self.position + 1);
            const application = this.word(receiver, op.actuals.domain);
            const path: uint32 = op.selection === null ? 0 : this.textKey(op.selection) + 1;
            return this.word(application, path);
        }
        if (is<NumericOperation>(op)) {
            const start = this.word(0, 1);
            const name = this.textKey(op.operator.label);
            const operation = this.word(start, name);
            const domain = this.word(operation, op.domain.position);
            const policy = this.textKey(op.policy.label);
            return this.word(domain, policy);
        }
        if (is<NumericConversion>(op)) {
            const start = this.word(0, 2);
            const from = this.word(start, op.from.position);
            const to = this.word(from, op.to.position);
            const policy = this.textKey(op.policy.label);
            return this.word(to, policy);
        }
        if (is<ScalarForm>(op)) {
            const start = this.word(0, 4);
            const label = this.textKey(op.label);
            return this.word(start, label);
        }
        const start = this.word(0, 3);
        return this.word(start, op.position);
    }
}
