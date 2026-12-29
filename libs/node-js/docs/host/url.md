## node:url

Use the [URL adapter signatures](../scope/host.md#nodeurl). Import `URL`, `URLSearchParams` and `URLSearchParamsEntry` from `js:url`.

A file URL converts to an absolute file path. Check the scheme, host and encoded path separators before decoding. A path converts to a URL using the working directory for relative input. For example, `fileURLToPath(new URL("file:///tmp/a%20b"))` gives `"/tmp/a b"` on Linux.

`urlToHttpOptions` extracts protocol, host without IPv6 brackets, port, path with query and decoded credentials. Fragments stay outside the request. The address value has no dependency on the HTTP service.

`domainToASCII` and `domainToUnicode` convert host names. The legacy `parse`, `resolve` and `format` operations keep the separate legacy fields, including null for absent parts. With query parsing enabled, copy the ordered name and value pairs into detached parameters. Repeated keys retain their value order. The JavaScript adapter copies host fields into typed records.

Exercise invalid inputs, relative resolution, query duplicates, Unicode hosts, file conversion and the HTTP fields. Test live views against the same address type as the conversion methods.

### Files of url

- `contract/cases/url/boundaries.out`, `contract/cases/url/boundaries.ts`
- `contract/cases/url/file.out`, `contract/cases/url/file.ts`
- `contract/cases/url/legacy.out`, `contract/cases/url/legacy.ts`
- `contract/cases/url/params.out`, `contract/cases/url/params.ts`
- `contract/cases/url/parts.out`, `contract/cases/url/parts.ts`
- `contract/cases/url/platform.out`, `contract/cases/url/platform.ts`
- `contract/cases/url/whatwg.out`, `contract/cases/url/whatwg.ts`
- `src/url/host.js`, `src/url/host.d.ts`, `src/url.ts`
- `src/url/params.ts`
- `src/url/parts.ts`
