import { host } from "./inventory.ts";
import type { Rules } from "./rules.ts";

// The structure of the frontend. The order of the folders is the one in the high-level design. The levels are those of
// the design of the signatures: files at the same level do not import one another.
export const frontend: Rules = {
    folders: [
        "platform", "base", "source", "diagnostics", "syntax", "names", "types", "signatures", "flow",
        "typing", "core", "lowering", "verify", "instances", "evaluate", "program", "project", "public",
    ],
    // The declarations of the platform come from the reviewed bootstrap package.
    outside: (_source, target) => host.includes(target),
    levels: [
        ["publication"], ["kinds"], ["named-types", "requests"], ["ranges"], ["annotations"], ["contracts"], ["applications"],
        ["completed"],
    ].map(names => names.map(name => "signatures/" + name + ".ts")),
    choices: new Map([
        ["Terminal", "syntax/terminals.ts"],
        ["NumericOperator", "syntax/operators.ts"],
        ["StandardModule", "names/standard.ts"],
        ["NumericDomain", "names/standard.ts"],
        ["Library", "names/standard.ts"],
        ["ThreadCapability", "names/standard.ts"],
        ["TransferCapability", "names/standard.ts"],
        ["Qualifier", "names/core.ts"],
        ["Decoration", "names/core.ts"],
        ["Operation", "names/core.ts"],
        ["Builtin", "types/domains.ts"],
        ["ConversionRule", "types/domains.ts"],
        ["ArithmeticPolicy", "types/operators.ts"],
        ["Fault", "types/operators.ts"],
        ["AnnotationRole", "signatures/requests.ts"],
        ["OriginExtent", "types/origins.ts"],
        ["ResultMode", "types/origins.ts"],
        ["BuiltIn", "core/call.ts"],
        ["PlainSubject", "types/operators.ts"],
        ["Relation", "types/operators.ts"],
        ["EdgeWay", "core/edge.ts"],
        ["Resource", "evaluate/account.ts"],
        ["LoopPart", "core/walk.ts"],
        ["LoopNext", "core/walk.ts"],
        ["OriginRole", "core/origin.ts"],
        ["SlotUse", "core/slot.ts"],
        ["GuardPart", "verify/frames.ts"],
        ["BodyForm", "core/function.ts"],
        ["StepForm", "flow/regions.ts"],
        ["Route", "flow/routes.ts"],
        ["Influence", "typing/dependencies.ts"],
        ["Stage", "typing/dependencies.ts"],
        ["ResourceOperation", "typing/expressions.ts"],
    ]),
};
