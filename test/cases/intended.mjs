// Cases for which 0.2.0 gives another outcome on purpose: the name and the reason.
const breaks = "0.2.0 joins the value of a return with the next line. The language refuses it since the change after 0.2.0.";
const escapes = "0.2.0 accepts an unknown escape in a text. The language refuses it since the change after 0.2.0.";

const numbered = (name, count, reason) => Array.from({ length: count }, (_, i) => [name + "-" + (i + 1), reason]);

export const intended = new Map([
    ...numbered("functions/return-expressions:split-return-rejected-at-expression", 19, breaks),
    ...numbered("syntax/source-surfaces:unknown-escapes-have-exact-source", 3, escapes),
]);
