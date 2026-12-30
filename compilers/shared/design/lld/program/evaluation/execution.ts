/** [lld]
 * Report CONST03 on a module result with interior storage. Point to
 * its initializer and suggest a process slot for shared mutable state.
 * Responsibility: One suspended machine with its frames, its account and the reads it waits for
 * Return a typed answer for each successful request. Read the checked result constant as exact text
 * or scalar, validate its declared domain, and intern through Types.constant. Keep the ordinary
 * evaluator for conversion, range, cycle and reached fault behavior.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ComputedText } from "../../evaluate/operations/computed.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Bodies } from "../search/bodies.js";
import { Demand } from "../applications/demand.js";
import { PrivateGroup } from "./private.js";
import { type Evaluations } from "./outcomes.js";
import { ProgramRows } from "../rows/program.js";
import { Answers } from "../projection/answers.js";

export class Execution {
    missing: DeclarationId | null;
    sites: List<Span>;

    constructor(
        bindings: Bindings,
        requests: PrivateGroup,
        bodies: mut<Bodies>,
        calls: mut<Demand>,
        rows: owned<ProgramRows>,
    ) {
        design();
    }

    refused(headers: Headers, position: uint32): boolean {
        design();
    }

    texts(
        this: mut<Execution>,
        headers: mut<Headers>,
        evaluations: mut<Evaluations>,
        count: uint32,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    takeTexts(this: owned<Execution>): List<ComputedText | null> {
        design();
    }

    ask(
        this: mut<Execution>,
        headers: mut<Headers>,
        evaluations: mut<Evaluations>,
        position: uint32,
        reports: mut<Reports>,
    ): TypeId | null {
        design();
    }

    forms(headers: Headers, reports: mut<Reports>): boolean {
        design();
    }

    evaluate(
        this: mut<Execution>,
        headers: mut<Headers>,
        evaluations: mut<Evaluations>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }

    answers(headers: Headers): Answers {
        design();
    }

    publish(this: mut<Execution>, headers: Headers, rows: mut<ProgramRows>): void {
        design();
    }
}
