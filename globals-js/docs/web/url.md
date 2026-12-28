## js:url

See [public declarations](../scope.md#urlts).

`new URL("../a", "https://example.org/shop/")` resolves against its base. With an omitted or null base the input must be absolute. Invalid construction and invalid href assignments throw ERR_INVALID_URL. Use `URL.canParse` for a boolean or `URL.parse` for a nullable address. Read the serialization with `href()`.

Copies refer to the same address. A parameter view returned by `searchParams()` stays live across later changes to the query and href. For example, `url.searchParams().append("q", "a b")` adds `q=a+b`. Parameter edits update the query. On the native provider lock the shared record and the parameter list in that order. Assignments refresh the shared list. A separate parameter list constructed from entries copies the ordered pairs.

`get` returns the first value or null. `getAll` keeps duplicates. `has` and `delete` accept either a name or a name and value. `set` replaces the first match and removes later matches. Sorting is stable. Entries, keys and values give snapshots. `forEach` visits one snapshot in order without holding a lock during the callback.

Check the absolute and relative forms, component setters, parse failure, duplicate keys, both filter forms, a retained view, detached entries, sorting and serialization. The runner also generates the platform cases.

### Files of url

- `contract/cases/url/components.out`, `contract/cases/url/components.ts`
- `contract/cases/url/live.out`, `contract/cases/url/live.ts`
- `src/url/host.js`, `src/url/host.d.ts`, `src/url.ts`
- `src/url/handles.ts`
