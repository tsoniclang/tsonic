# Targets

The meaning of a program does not depend on the platform. The compiler checks the whole program first and then hands it to a target, which writes the output. A target cannot change a rule of the language.

| Target | State | Output |
| --- | --- | --- |
| JavaScript | works | ES modules for Node |
| .NET | coming later | |
| Mojo | coming later | |

## JavaScript

- Whole numbers up to 32 bits are JavaScript numbers. The generated code keeps them in range.
- `int64` and `uint64` are `BigInt`. They are exact and slower than the smaller types. Use them where the range is needed.
- `float32` is rounded after each operation, as on other platforms.
- A `FixedArray` of numbers is a typed array.
- Memory of objects is freed by JavaScript. [Cleanup](cleanup.md) still runs at the exact place that the language says.
- Borrows, origins and moves do not exist in the output.

## What a target may refuse

A target has limits of its own, and reports them with a code that starts with `JS_`. For example, a `Mutex` needs output made with `--worker`. Such an error is about the target. The program is still correct Tsonic.

| Code | Look at |
| --- | --- |
| `JS_ROOT`, `JS_NAME` | The names given with `--export` |
| `JS_PROVIDER` | The [native file](external.md) of an external function: it is missing, or it does not export the function |
| `JS_LOCATION` | A place that JavaScript cannot refer to |
| `JS_OPERATION` | An operation or type that this output does not support |
| `JS_LIMIT` | Nesting that is too deep |
