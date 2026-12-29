# Work

Nothing of the design is left to build in this repository. What can change it later is here.

## Risks

- **A later version of Unicode in Node** gives `upper` and `lower` more letters than the language has. `test/runtime/text/letters.test.mjs` fails then ([part 2](design/lld/02-values.md#7-text-and-positions)).
- **The order in which TypeScript takes signatures** is repeated in `libraries/signatures.mjs`. A new version of TypeScript can change it. The version is fixed in `package.json`.
