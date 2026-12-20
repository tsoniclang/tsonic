# Tsonic

Tsonic is a strict language with TypeScript syntax. Its frontend will produce
checked source for independent targets. JavaScript is the first target and
lives in its own repository.

This package contains the portable foundations, **not a working checker**.
It has no runtime dependencies or public entry point. TypeScript builds the
compiler sources and checks the test clients; it does not check user programs.

## Build and test

Use Node.js 22.18 or newer. No sibling checkout is required.

```sh
npm ci --ignore-scripts
npm test
```

The test command builds the implementation, checks clients against its emitted
declarations, then runs the unit and architecture tests.

## Layout

- `src/model/` owns portable data and algorithms, including source positions.
- `src/platform/` provides the seed's typed text, number and storage operations.
  It makes no language decisions.
- `test/` mirrors the source owners. `test/architecture/` checks dependency and
  package boundaries.
- [Language and architecture](spec/current/README.md) defines the intended
  compiler. The [plan](spec/current/PLAN.md) and [verification contract](spec/current/TESTING.md)
  distinguish upcoming work from demonstrated behavior.

Add a module when it owns a real decision and can be tested on its own.
Do not create future phase directories or publish placeholder interfaces.

See the [engineering policy](docs/architecture/workspace-agent-policy.md)
and [license](spec/LICENSE.md).
