# Calling the frontend

This example checks a program of two files and prints what the frontend found out about it.

| File | Contents |
| --- | --- |
| [tick.ts](tick.ts) | A class and two functions |
| [main.ts](main.ts) | A program that uses them |
| [inspect.ts](inspect.ts) | A reader, written in Tsonic, that finds the loans for change in the checked program |
| [inspect.mjs](inspect.mjs) | The program for Node that compiles the reader together with the frontend and runs it |
| [syntax.ts](syntax.ts), [syntax.mjs](syntax.mjs) | String escapes and a return value on several lines |

## Read a checked program

From the root of the repository, build the shared compiler and run the program.

```sh
npm --prefix compilers/shared run build
node docs/examples/inspect.mjs
```

```text
Functions: main, constructor, tick, advance
main lends pixel to tick
tick lends pixel.red to advance
```

The last line says that `tick` lends the field `pixel.red` to `advance`, which can change it. [Frontend API](../guide/frontend.md) describes the functions used here.

[Calling Tsonic from JavaScript](../handbook/javascript/embedding.md) shows how a program for Node uses compiled functions.
