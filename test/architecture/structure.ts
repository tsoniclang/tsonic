import { host } from "./inventory.ts";
import type { Rules } from "./rules.ts";

// The structure of the frontend. The order of the folders is the one in the high-level design. The levels are those of
// the design of the signatures: files at the same level do not import one another.
export const frontend: Rules = {
    folders: [
        "platform", "base", "patterns", "source", "diagnostics", "syntax", "names", "types", "signatures", "flow",
        "typing", "core", "lowering", "verify", "instances", "evaluate", "program", "project", "public",
    ],
    // The declarations of the platform come from the reviewed bootstrap package.
    outside: (_source, target) => host.includes(target),
    levels: [
        ["signatures/types/publication.ts"], ["signatures/inputs/kinds.ts"],
        ["signatures/types/named-types.ts", "signatures/types/requests.ts"], ["signatures/types/ranges.ts"],
        ["signatures/types/annotations.ts"], ["signatures/contracts/contracts.ts"], ["signatures/contracts/applications.ts"],
        ["signatures/contracts/completed.ts"],
    ],
    positions: new Map([
        ["NumericDomain", "names/declarations/standard.ts"],
        ["Library", "names/declarations/standard.ts"],
        ["Builtin", "types/domains/domains.ts"],
    ]),
    choices: new Map([
        ["Terminal", "syntax/tokens/terminals.ts"],
        ["NumericOperator", "syntax/tokens/operators.ts"],
        ["NumericSpelling", "names/declarations/standard.ts"],
        ["LibraryInfo", "names/declarations/standard.ts"],
        ["ThreadCapability", "names/declarations/standard.ts"],
        ["TransferCapability", "names/declarations/standard.ts"],
        ["Qualifier", "names/declarations/core.ts"],
        ["Decoration", "names/declarations/core.ts"],
        ["Operation", "names/declarations/core.ts"],
        ["ConversionRule", "types/domains/domains.ts"],
        ["ArithmeticPolicy", "types/domains/operators.ts"],
        ["Fault", "types/domains/operators.ts"],
        ["AnnotationRole", "signatures/types/requests.ts"],
        ["OriginExtent", "types/rows/origins.ts"],
        ["ResultMode", "types/rows/origins.ts"],
        ["BuiltIn", "core/operations/call.ts"],
        ["PlainSubject", "types/domains/operators.ts"],
        ["Relation", "types/domains/operators.ts"],
        ["EdgeWay", "core/bodies/edge.ts"],
        ["FrameSignal", "core/bodies/release.ts"],
        ["EndOrder", "core/bodies/release.ts"],
        ["UseAction", "core/bodies/verified.ts"],
        ["Effect", "core/bodies/verified.ts"],
        ["ComparisonPurpose", "verify/places/demands.ts"],
        ["Resource", "evaluate/state/account.ts"],
        ["LoopPart", "core/bodies/walk.ts"],
        ["LoopNext", "core/bodies/walk.ts"],
        ["OriginRole", "core/storage/origin.ts"],
        ["SlotUse", "core/storage/slot.ts"],
        ["GuardPart", "verify/effects/frames.ts"],
        ["BodyForm", "core/bodies/function.ts"],
        ["StepForm", "flow/regions.ts"],
        ["Exit", "flow/routes.ts"],
        ["Influence", "typing/context/dependencies.ts"],
        ["Stage", "typing/context/dependencies.ts"],
        ["BuiltIn", "types/builtins/operations.ts"],
    ]),
};
