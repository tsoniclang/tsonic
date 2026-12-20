# P02 | Return statements and expression boundaries

[Language](../../LANGUAGE.md#syntax-boundary) specifies forms and order.
[Values](../../VALUES.md) defines the operations. This contract covers their
boundary with the checked body for return expressions, not every statement.

## Parsing

Reserve a Return node on the keyword. A line terminator before the next
token (including within a comment) prevents an operand. A semicolon belongs
to the statement; when implicit, the span ends at the last operand or at the
keyword. Do not swallow the next statement. A block closes over all its
statements. Its own node is still part of the declaration admission.

Keep pending operators on an explicit stack. Each holds the start and
first completion event of its operand. A left-associative incoming operator
closes any pending operator of equal or higher precedence up to a group or
pending conditional arm. A question starts the consequent, the matching
colon starts the alternative, and consecutive alternatives associate to
the right. A group closes on its actual right parenthesis and preserves
both delimiters. Count one expression node and one active level before
entering an operator or group. A leaf takes one node. A conditional uses
one level across both arms. Denied work cannot scan the next operand.

For `!a === b || c && d ? e : f ? g : h`, the test is the disjunction of
`(!a) === b` and `c && d`. The alternative of the first conditional
is a second conditional. Preserve string token ranges *and* the decoded
text; no consumer parses escapes again.

## Checked source

Check each child under its actual position in source order using an
explicit stack. Select one operation for each occurrence, including
branches not evaluated at runtime. Grouping preserves the position.
Logical and equality operands and conditional tests need readable values.
A return needs an owned result. That requirement propagates through
the chosen arms but not to a conditional test. Resolve names in their
lexical scope before considering the outer absence spelling.

- ParameterRead and ParameterCopy identify the actual formal and type.
  A copy requires implicit copy capability. FunctionValue identifies the
  selected declaration and entry; it does not represent an invocation.
- True, False, Absence and String identify the literal decision. Both
  absence spellings have one value. CheckedNode.stringValue() supplies
  decoded text. Each use retains the source token or expression node.
- Group, Not, AndThen, OrElse, Equal, NotEqual and Conditional retain
  their actual operand order and typed result. AndThen evaluates its
  right operand only on true; OrElse only on false. Conditional evaluates
  only its chosen arm. A consumer never infers these decisions from text.
- Return retains the required result type. A present operand retains
  its own type before union injection. Use exact canonical arm identity
  and sorted inclusion, never structural or textual comparison. Charge
  the compared widths before traversing a nontrivial inclusion and charge
  the width before checking a union's copy capability.
- An exit distinguishes Normal at the block from Return at its specific
  statement. The exit source, containing block, scope and context must
  agree. Check later ordinary statements even after an unconditional
  return; they do not replace that exit.

BIND04 reports an unresolved value at its name. BODY02 relates a wrong
return to the declared result. BODY03 identifies an incompatible operand
or conditional arm. BODY04 relates a prohibited implicit copy to the
borrowed input. BODY05 relates a bare unselected function family to the
declaration. Never assign a guessed operation after failure or publish
a partial body.

Exercise the same cases through installed declarations. Include a
shadowing parameter and module function, a copied and a read occurrence,
invalid unreachable operands, string escapes, distinct contexts, dynamic
short-circuit order, and exact and insufficient work, depth and node
budgets. Runtime order is also an execution requirement on the JS target.
