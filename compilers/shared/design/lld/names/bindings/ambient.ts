/** [lld]
 * Owns: the ambient modules of each package, and what one can offer for a name
 * Excludes: looking into a module
 */

import { design } from "../../design.js";
import type { DeclarationId } from "../declarations/declaration.js";
import type { Id } from "../../base/identity/id.js";
import { Finding } from "../../diagnostics/finding.js";
import { type owned, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { TargetSet } from "../../source/catalog.js";
import type { ModuleKey } from "../../source/project.js";
import type { Span } from "../../source/span.js";
import type { SyntaxFile } from "../../syntax/events/file.js";
import { Targets } from "../declarations/symbol.js";

export class SlashSetting implements ImplicitlyCopyable {
    readonly specifier: string;
    readonly exported: string;
    readonly moduleSpan: Span;
    readonly nameSpan: Span;

    constructor(specifier: owned<string>, exported: owned<string>, moduleSpan: Span, nameSpan: Span) {
        design();
    }
}

export class SlashModule implements ImplicitlyCopyable {
    readonly setting: SlashSetting;
    readonly module: Id<SyntaxFile>;

    constructor(setting: SlashSetting, module: Id<SyntaxFile>) {
        design();
    }
}

export class SlashBinding implements ImplicitlyCopyable {
    readonly owner: string;
    readonly declaration: DeclarationId;
    readonly moduleSpan: Span;
    readonly nameSpan: Span;

    constructor(setting: SlashSetting, declaration: DeclarationId) {
        design();
    }
}

export class AmbientModule implements ImplicitlyCopyable {
    readonly owner: string;
    readonly specifier: string;
    readonly place: Span;
    readonly module: Id<SyntaxFile>;

    constructor(owner: owned<string>, specifier: owned<string>, place: Span, module: Id<SyntaxFile>) {
        design();
    }
}

export class Ambients {
    constructor() {
        design();
    }

    add(this: mut<Ambients>, row: AmbientModule, offered: TargetSet): void {
        design();
    }
    miss(this: mut<Ambients>, owner: string): void {
        design();
    }
    addFile(this: mut<Ambients>, required: TargetSet): void {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): borrow<AmbientModule, this> {
        design();
    }

    among(position: uint32, file: uint32, key: ModuleKey): AmbientModule | null {
        design();
    }

    lacks(owner: string): boolean {
        design();
    }

    restriction(position: uint32, file: uint32): AmbientRestriction | null {
        design();
    }

    copied(): Ambients {
        design();
    }
}

export class AmbientConflict implements ImplicitlyCopyable {
    readonly second: AmbientModule;
    constructor(second: AmbientModule) {
        design();
    }
}

export class AmbientOmission implements ImplicitlyCopyable {
    readonly reason: string;
    constructor(reason: owned<string>) {
        design();
    }
}

export class AmbientRestriction implements ImplicitlyCopyable {
    readonly module: AmbientModule;
    readonly targets: string;
    constructor(module: AmbientModule, targets: owned<string>) {
        design();
    }
}

export class AmbientFailure implements ImplicitlyCopyable {}

export type AmbientProblem = AmbientConflict | AmbientOmission | AmbientRestriction | AmbientFailure;
export type AmbientMatch = Targets | AmbientProblem;

export function ambientFinding(match: AmbientMatch, span: Span, name: string): Finding | null {
    design();
}
