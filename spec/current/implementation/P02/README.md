# P02 | Source syntax and declaration closure

[Language](../../LANGUAGE.md) owns meaning. [LLD](../../LLD.md) owns the
artifact. This is the implementation order for [P02](../../PLAN.md),
not a second grammar or a report of passing tests. Each change replaces
the corresponding earlier assumption; never keep two scanners or checkers.

1. **Token boundaries.** One cursor, one UTF-16 coordinate system. Preserve
   raw ranges while decoding escapes. Test scalar names through a real
   duplicate, exported entry and public reader. Separately test numeric,
   string and punctuation boundaries. See [Scanning](SCANNING.md).
2. **[Syntax ownership](TREE.md).** Replace the fixed four-node layout with
   bounded preorder rows, ordered direct child ranges and role-specific
   data. Keep code and source names separate. Budget before descending,
   release speculative work on ambiguity and refuse at the actual limit.
   No statement, decorator, annotation or operand may be dropped on the
   way to a successful program.
3. **Grammar.** Declarations, generic and static arguments, types including
   origin maps and function types, members, statements and expressions.
   Cover ambiguity, restricted line breaks, [precedence](EXPRESSIONS.md) and recovery. Keep
   syntactic validity separate from whether a downstream source owner
   has implemented a semantic decision. Unsupported operations never
   acquire a checked use or successful body by default.
4. **[Source closure](MODULES.md).** One immutable inventory, application or library
   roots, explicit package mappings and core contracts. Traverse resolved
   source imports once; admit all headers of each cyclic group before
   resolving aliases. Keep original declaration identity for named and
   forwarded imports. No files or environment reads in resolution.
5. **[Bindings and headers](SIGNATURES.md).** Qualify compiler vocabulary from actual
   declarations. Check visibility, lexical scope, decorator identity,
   type/value namespace, receiver and parameter roles, kind and arity,
   signatures and storage recursion. A header never requests a body.
6. **Acceptance.** Exercise A01–A06 through their actual producers and
   public consumers. Repeat foreign/crossed and reordered reads, fresh
   declaration-client checks and memory/file parity. A semantic dependency
   from a later package remains explicit; no acceptance by mock input.

Run each owner with its closest opposing cases; run the entire installed
consumer against clean receipts at delivery. Keep later operation checking,
specialization, resources and target choices with their plan owners.
