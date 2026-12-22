// Cases for which 0.2.0 gives another outcome on purpose: the name and the reason.
const breaks = "0.2.0 joins the value of a return with the next line. The language refuses it since the change after 0.2.0.";
const escapes = "0.2.0 accepts an unknown escape in a text. The language refuses it since the change after 0.2.0.";

const brace = "0.2.0 reports FIELD01 and FINISH02 for the whole block. The place is the closing brace (high-level design, section 11).";
const refused = "A refused readonly store leaves a field uninitialized on some paths. FIELD01 points at the closing brace, as in section 11 of the high-level design.";
const types = "0.2.0 also reports ownership in a function with a type error (high-level design, section 11).";
const depth = "0.2.0 has no ceiling for written nesting. The ceiling is 128 (high-level design, section 11).";
const header = "0.2.0 also reports the hole at the break. The owner ends once, after the loop (high-level design, section 11).";
const second = "0.2.0 reports only the conflict on x. The choice is made at run time, so both bases need protection. The unknown index on y can overlap y[0] (high-level design, section 11).";
const hooks = "0.2.0 does not see that a hook at the end of a scope or an expression reads a loan (high-level design, section 11).";
const backing = "0.2.0 relates the borrow on one arm. The related place is the declaration of the storage (high-level design, section 11).";
const edges = "0.2.0 reports one owner for an edge of failure. Each owner is reported (high-level design, section 11).";
const destination = "0.2.0 does not report the access that conflicts with the held destination (high-level design, section 11).";
const exact = "0.2.0 takes each arithmetic operation as one that can fail (high-level design, section 11).";
const kept = "0.2.0 forgets what a finalizer changed (high-level design, section 11).";
const dead = "0.2.0 checks paths in code that no path reaches (high-level design, section 11).";
const arms = "0.2.0 loses the value of a releasable arm that is moved out of a union (high-level design, section 11).";
const lent = "0.2.0 accepts a closure that is lent for change but has no output for it (JS_OPERATION).";
const fields = "classes/fields:constructor-completion-read-authority-visibility-";
const branches = "functions/branches:constructor-field-order-read-permission-";
const terminal = "ownership/terminal-ownership:";

const numbered = (name, count, reason) => Array.from({ length: count }, (_, i) => [name + "-" + (i + 1), reason]);

export const intended = new Map([
    ...numbered("functions/return-expressions:split-return-rejected-at-expression", 19, breaks),
    ...numbered("syntax/source-surfaces:unknown-escapes-have-exact-source", 3, escapes),
    ...[fields + "2", fields + "4", branches + "4", branches + "7", "functions/loops:zero-iterations-continue-step-constructor-10",
        terminal + "mandatory-owner-cannot-be-abandoned", terminal + "terminal-receiver-must-discharge-nested-1"].map(name => [name, brace]),
    ...[fields + "5", fields + "7", fields + "12", "generics/capabilities:opt-authorizes-real-value-copy-2",
        "generics/capabilities:opt-authorizes-real-value-copy-3"].map(name => [name, types]),
    ...["classes/fields:schema-recursion-distinct-from-deep-12", "functions/branches:deep-chain-selections-uses-source",
        "functions/calls:nested-calls-use-explicit-stacks-1", "functions/return-expressions:bounded-descent-source-order-union-1",
        "generics/aliases:deeply-nested-applications-use-explicit", "generics/aliases:deep-shared-template-graphs-rebuild",
        "generics/annotation-types:right-nested-signatures-resolve-on", "generics/type-constructors:deep-constructor-application-shares-each",
        "modules/block-scopes:one-terminal-shared-by-deep", "modules/block-scopes:nested-scopes-see-contiguous-suffix",
        "modules/locals:deep-block-checking-uses-bounded-1", "numbers/arithmetic:all-count-work-cuts-stop-2",
        "syntax/groups:large-type-nesting-does-not", "limits/budgets:parentheses-of-a-type-129", "limits/budgets:blocks-129",
        "limits/budgets:parentheses-of-a-value-129"].map(name => [name, depth]),
    ["failure/constructors:readonly-field-stored-once-on-3", types],
    ...[branches + "6", "functions/loops:zero-iterations-continue-step-constructor-11",
        "failure/constructors:readonly-field-stored-once-on-6"].map(name => [name, refused]),
    ...["failure/cleanup:hook-handles-every-error-body-4", "failure/paths:handler-counts-for-end-function-4"].map(name => [name, exact]),
    ...["failure/facts:finalizer-changes-holds-afterwards-5", "failure/facts:finalizer-changes-holds-afterwards-7"].map(name => [name, kept]),
    ...["failure/facts:code-no-path-reaches-says-1", "failure/constructors:readonly-field-stored-once-on-7"].map(name => [name, dead]),
    ["failure/paths:nothing-follows-operand-never-returns-9", "0.2.0 also reports the missing result behind an operand that never returns (high-level design, section 11)."],
    ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map(number => ["unions/moved-arms:moved-arm-keeps-its-value-" + number, arms]),
    ["closures/captures:closure-sees-variable-not-copy-3", lent],
    ["ownership/field-loops:outer-for-initializer-field-owners-5", header],
    ["arrays/build:choice-indexing-protects-possible-bases-4", second],
    ...["hook-reads-an-owner-that-ends-first", "replaced-loan-ends-first", "later-operand-meets-the-loan-of-a-temporary"]
        .map(name => ["ownership/scope-ends:" + name, hooks]),
    ["ownership/scope-ends:either-arm-of-a-choice-escapes", backing],
    ...["two-owners-on-one-edge", "a-hole-and-an-owner-on-one-edge"].map(name => ["ownership/scope-ends:" + name, edges]),
    ["ownership/scope-ends:value-moves-the-owner-of-the-destination", destination],
]);
