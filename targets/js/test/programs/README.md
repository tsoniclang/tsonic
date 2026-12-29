# JavaScript whole programs

Run the built command on all projects, or on a group and a single project.

```sh
node test/programs/run.mjs compare dist/start.mjs
node test/programs/run.mjs compare dist/start.mjs suspension examples/mix
```

The command prints each difference and exits with status 1 if any outcome differs.
The last line gives the temporary directory containing each project and its output.
The ordinary test run includes every project.

## Add a project

Choose a question specific to JavaScript. Use a shared program for a portable rule.
In `corpus/<group>/<name>.json`, write the rule, build arguments, files including
`tsonic.json`, client runs and expected result. Work out that result from the
design and trace the program by hand. See [Whole programs](../../docs/design/lld/08-tests.md#8-whole-programs).

Use `./out/@entry` in a client to import the first export’s module.
Expected module names start at `module0.mjs` in order of first use.
The comparison keeps the relationship between each module and its declaration file.
