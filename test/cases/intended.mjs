// Cases for which 0.2.0 gives another outcome on purpose: the name and the reason.
const breaks = "0.2.0 joins the value of a return with the next line. The language refuses it since the change after 0.2.0.";
const escapes = "0.2.0 accepts an unknown escape in a text. The language refuses it since the change after 0.2.0.";

const brace = "0.2.0 reports FIELD01 and FINISH02 for the whole block. The place is the closing brace (high-level design, section 11).";
const refused = "A refused readonly store leaves a field uninitialized on some paths. FIELD01 points at the closing brace, as in section 11 of the high-level design.";
const types = "0.2.0 also reports ownership in a function with a type error (high-level design, section 11).";
const header = "0.2.0 also reports the hole at the break. The owner ends once, after the loop (high-level design, section 11).";
const second = "0.2.0 reports the first conflict of a call only. The index is not known, so the second loan is in conflict too (high-level design, section 11).";
const exact = "0.2.0 takes each arithmetic operation as one that can fail (high-level design, section 11).";
const kept = "0.2.0 forgets what a finalizer changed (high-level design, section 11).";
const dead = "0.2.0 checks paths in code that no path reaches (high-level design, section 11).";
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
    ["failure/constructors:readonly-field-stored-once-on-3", types],
    ...[branches + "6", "functions/loops:zero-iterations-continue-step-constructor-11",
        "failure/constructors:readonly-field-stored-once-on-6"].map(name => [name, refused]),
    ...["failure/cleanup:hook-handles-every-error-body-4", "failure/paths:handler-counts-for-end-function-4"].map(name => [name, exact]),
    ...["failure/facts:finalizer-changes-holds-afterwards-5", "failure/facts:finalizer-changes-holds-afterwards-7"].map(name => [name, kept]),
    ...["failure/facts:code-no-path-reaches-says-1", "failure/constructors:readonly-field-stored-once-on-7"].map(name => [name, dead]),
    ["failure/paths:nothing-follows-operand-never-returns-9", "0.2.0 also reports the missing result behind an operand that never returns (high-level design, section 11)."],
    ["ownership/field-loops:outer-for-initializer-field-owners-5", header],
    ["arrays/build:choice-indexing-protects-possible-bases-4", second],
]);
