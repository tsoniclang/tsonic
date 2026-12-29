import { type ImplicitlyCopyable, type uint32 } from "@platform/core";
import { createList, type List, rowAt, rowCount } from "@platform/list";

// The checked names are the same in the application and the runtime crate.
export class FaultCase implements ImplicitlyCopyable {
    readonly type: string;
    readonly arm: string;
    readonly native: string;
    readonly source: string;

    constructor(type: string, arm: string, native: string, source: string) {
        this.type = type;
        this.arm = arm;
        this.native = native;
        this.source = source;
    }
}

export class Fault {
    readonly report: string;
    readonly detail: string;
    readonly kinds: string;
    readonly codes: string;
    readonly factory: string;
    integer: string;
    text: string;
    cases: List<FaultCase>;

    constructor(report: string, detail: string, kinds: string, codes: string, factory: string) {
        this.report = report;
        this.detail = detail;
        this.kinds = kinds;
        this.codes = codes;
        this.factory = factory;
        this.integer = "";
        this.text = "";
        this.cases = createList<FaultCase>();
    }

    supplies(name: string): boolean {
        if (name === this.report || name === this.detail || name === this.kinds || name === this.codes) {
            return true;
        }
        for (let i: uint32 = 0; i < rowCount(this.cases); i += 1) {
            if (rowAt(this.cases, i).type === name) {
                return true;
            }
        }
        return false;
    }
}
