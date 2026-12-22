import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { RowField, EnvelopeField, InvalidField, InputCode } from "../platform/vocabulary.js";
export type { DescriptorField, InputCode } from "../platform/vocabulary.js";
import { budgetBytes, budgetModules, budgetWork, chargeDecode, chargeInventory, type Budget } from "./charges.js";
import { chooseLeft, chooseRight, type Choice } from "../platform/choice.js";
import { move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { type ByteWidth, narrowWidth } from "../platform/input.js";
import { Charge, Counter, dimensionName, LimitIssue } from "./limits.js";
import type { ModuleKey, ProjectLimits } from "./project.js";

class InputIssueFields {
    readonly code: InputCode;
    readonly field: InvalidField;
    readonly key: ModuleKey | null;
    readonly path: string | null;

    constructor(code: InputCode, field: InvalidField, key: ModuleKey | null, path: string | null) {
        this.code = code;
        this.field = field;
        this.key = key;
        this.path = path;
    }
}

export class InputIssue {
    private readonly slot: PrivateRecord<InputIssueFields>;

    private constructor(code: InputCode, field: InvalidField, key: ModuleKey | null, path: string | null) {
        this.slot = storeRecord("InputIssue", new InputIssueFields(code, field, key, path));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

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

    code(): InputCode { return readRecord(this, this.slot, "InputIssue").code; }
    field(): InvalidField { return readRecord(this, this.slot, "InputIssue").field; }
    key(): ModuleKey | null { return readRecord(this, this.slot, "InputIssue").key; }
    diagnosticPath(): string | null { return readRecord(this, this.slot, "InputIssue").path; }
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
        if (!this.stopped()) this.failure = chooseLeft<InputIssue, LimitIssue>(move(issue));
        return null;
    }

    admitModules(this: mut<Problems>, limits: ProjectLimits, count: uint32): boolean {
        if (this.stopped()) return false;
        if (this.bytes !== null) throw new Error("Inventory already admitted");
        let modules = new Counter(budgetModules, limits.modules());
        if (!modules.admit(count, Charge.at(null, null, chargeInventory, null, 0))) {
            this.failure = chooseRight<InputIssue, LimitIssue>(move(modules).issue());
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
                this.bytes.used() + this.bytes.remaining(), move(site)));
            return null;
        }
        if (this.bytes.admit(size, move(site))) return size;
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
