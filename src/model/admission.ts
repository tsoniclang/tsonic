import { budgetBytes, budgetModules, budgetWork, chargeDecode, chargeInventory, type Budget } from "./charges.js";
import { chooseLeft, chooseRight, type Choice } from "../platform/choice.js";
import { Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { type ByteWidth, narrowWidth } from "../platform/input.js";
import { Charge, Counter, type Dimension, dimensionName, LimitIssue } from "./limits.js";
import type { ModuleKey, ProjectLimits } from "./project.js";

export type DescriptorField = "key" | "logicalPath" | "diagnosticPath" | "utf8";
type RowField = "row" | DescriptorField;
type EnvelopeField = "prelude" | "project" | "root" | "inputs" | "limits" | "evaluation";
type InvalidField = "external" | "mappings" | EnvelopeField | Dimension | RowField;
export type InputCode = "IN01" | "IN02" | "IN03" | "IN04" | "IN05" | "IN06" | "IN07" | "IN08" | "IN09";

export class InputIssue {
    readonly #code: InputCode;
    readonly #field: InvalidField;
    readonly #key: ModuleKey | null;
    readonly #path: string | null;

    private constructor(code: InputCode, field: InvalidField, key: ModuleKey | null, path: string | null) {
        this.#code = code;
        this.#field = field;
        this.#key = key;
        this.#path = path;
    }

    static envelope(field: EnvelopeField): InputIssue {
        return new InputIssue("IN01", field, null, null);
    }

    static limit(field: Budget): InputIssue {
        return new InputIssue("IN02", dimensionName(field), null, null);
    }

    static row(field: RowField): InputIssue {
        return new InputIssue("IN03", field, null, null);
    }

    static duplicate(key: ModuleKey): InputIssue {
        return new InputIssue("IN04", "key", key, null);
    }

    static encoding(key: ModuleKey, path: string): InputIssue {
        return new InputIssue("IN05", "utf8", key, path);
    }

    static missing(key: ModuleKey): InputIssue {
        return new InputIssue("IN06", "root", key, null);
    }

    static mapping(key: ModuleKey | null): InputIssue {
        return new InputIssue("IN08", "mappings", key, null);
    }

    static external(key: ModuleKey): InputIssue {
        return new InputIssue("IN09", "external", key, null);
    }

    static repeatedRoot(key: ModuleKey): InputIssue {
        return new InputIssue("IN07", "root", key, null);
    }

    code(): InputCode { return this.#code; }
    field(): InvalidField { return this.#field; }
    key(): ModuleKey | null { return this.#key; }
    diagnosticPath(): string | null { return this.#path; }
}

export class Problems {
    private work: Counter | null;
    private bytes: Counter | null;
    private failure: Choice<InputIssue, LimitIssue> | null;

    constructor() {
        this.work = null;
        this.bytes = null;
        this.failure = null;
    }

    stopped(): boolean { return this.failure !== null; }

    invalid(this: mut<Problems>, issue: owned<InputIssue>): null {
        if (!this.stopped()) this.failure = chooseLeft<InputIssue, LimitIssue>(issue);
        return null;
    }

    admitModules(this: mut<Problems>, limits: ProjectLimits, count: uint32): boolean {
        if (this.stopped()) return false;
        if (this.bytes !== null) throw new Error("Inventory already admitted");
        let modules = new Counter(budgetModules, limits.modules());
        if (!modules.admit(count, Charge.at(null, null, chargeInventory, null, 0))) {
            this.failure = chooseRight<InputIssue, LimitIssue>(modules.issue());
            return false;
        }
        this.work = new Counter(budgetWork, limits.work());
        this.bytes = new Counter(budgetBytes, limits.bytes());
        return true;
    }

    admitRows(this: mut<Problems>, count: uint32): boolean {
        if (this.stopped()) return false;
        if (this.work === null) throw new Error("No inventory");
        if (this.work.admit(count, Charge.at(null, null, chargeInventory, null, 0))) return true;
        const work = this.work;
        this.work = null;
        this.failure = chooseRight<InputIssue, LimitIssue>(work.issue());
        return false;
    }

    takeWork(this: mut<Problems>): Counter {
        if (this.stopped() || this.work === null) throw new Error("No admitted work");
        const work = this.work;
        this.work = null;
        return work;
    }

    remainingBytes(): uint32 {
        if (this.bytes === null) throw new Error("No inventory");
        return this.bytes.remaining();
    }

    private byteRefusal(this: mut<Problems>): void {
        if (this.bytes === null) throw new Error("No inventory");
        const bytes = this.bytes;
        this.bytes = null;
        this.failure = chooseRight<InputIssue, LimitIssue>(bytes.issue());
    }

    admitBytes(this: mut<Problems>, key: ModuleKey, count: ByteWidth): uint32 | null {
        if (this.stopped()) return null;
        if (this.bytes === null) throw new Error("No inventory");
        const site = Charge.at(key, null, chargeDecode, null, 0);
        const size = narrowWidth(count);
        if (size === null) {
            this.failure = chooseRight<InputIssue, LimitIssue>(new LimitIssue(true, budgetBytes, this.bytes.used(), count,
                this.bytes.used() + this.bytes.remaining(), site));
            return null;
        }
        if (this.bytes.admit(size, site)) return size;
        this.byteRefusal();
        return null;
    }

    capacity(this: mut<Problems>, key: ModuleKey, count: uint32): null {
        if (!this.stopped()) {
            if (this.bytes === null) throw new Error("No inventory");
            this.bytes.capacity(count, Charge.at(key, null, chargeDecode, null, 0));
            this.byteRefusal();
        }
        return null;
    }

    issue(this: owned<Problems>): Choice<InputIssue, LimitIssue> {
        if (this.failure === null) throw new Error("No project refusal");
        return this.failure;
    }
}
