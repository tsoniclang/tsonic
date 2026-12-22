// Cases for which 0.2.0 gives another outcome on purpose: the name and the reason.
const breaks = "0.2.0 joins the value of a return with the next line. The language refuses it since the change after 0.2.0.";
const escapes = "0.2.0 accepts an unknown escape in a text. The language refuses it since the change after 0.2.0.";

const brace = "0.2.0 reports FIELD01 and FINISH02 for the whole block. The place is the closing brace (high-level design, section 11).";
const types = "0.2.0 also reports ownership in a function with a type error (high-level design, section 11).";
const header = "0.2.0 also reports the hole at the break. The owner ends once, after the loop (high-level design, section 11).";
const second = "0.2.0 reports the first conflict of a call only. The index is not known, so the second loan is in conflict too (high-level design, section 11).";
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
    ["ownership/field-loops:outer-for-initializer-field-owners-5", header],
    ["arrays/build:choice-indexing-protects-possible-bases-4", second],
]);
