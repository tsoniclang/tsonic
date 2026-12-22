# Calling the frontend

This example checks a program of two files and prints what the frontend found out about it.

| File | Contents |
| --- | --- |
| [tick.ts](tick.ts) | A class and two functions |
| [main.ts](main.ts) | A program that uses them |
| [inspect.ts](inspect.ts) | A reader, written in Tsonic, that describes the checked program |
| [inspect.mjs](inspect.mjs) | The program for Node that links the reader with the compiler and runs it |
| [call.mjs](call.mjs) | Calls the JavaScript made from `tick.ts` |
| [syntax.ts](syntax.ts), [syntax.mjs](syntax.mjs) | String escapes and a return value on several lines |

## Read a checked program

```sh
node scripts/build.mjs
node docs/examples/inspect.mjs
```

The first line of the result is `Entry main returns Void`. After it come the functions of the program, how each scope ends, and the arguments that a call can change:

```text
main -> tick pixel MutArgument Whole
tick -> advance pixel.red MutArgument Whole
```

The second line says that `tick` lends the field `pixel.red` to `advance`, which can replace it. [Frontend API](../guide/frontend.md) lists everything that can be read.

## Call the output

With `tsonic-javascript` built beside this repository:

```sh
node ../tsonic-javascript/dist/driver.js --out .temp/pixel-lib --library docs/examples/tick.ts --export tick
node docs/examples/call.mjs .temp/pixel-lib
```

`call.mjs` finds the function in `manifest.json`. [Calling Tsonic from JavaScript](../handbook/embedding.md) describes this file.
