# C# output baseline

The [shared output policy](../../../shared/design/hld/output.md) defines
the rules. [Output](01-output.md#6-names) records accepted departures.

The complete generated compiler at 42e4207e01 had 894 project files.
These are syntactic counts before declaration grouping and name selection.
They do not establish whether each use is required.

| Rule | Observed form | Count |
| --- | --- | ---: |
| 19 | Partial struct openings | 14,170 |
| 21 | Explicit loan receiver parameters | 380 |
| 23 | Numbered constant references | 7,784 |
| 58 | Line directives | 0 |
| 79 | Warning pragmas | 897 |
