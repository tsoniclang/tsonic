## node:url

Use the [URL adapter signatures](../scope/host.md#nodeurl). Import `URL`, `URLSearchParams` and `URLSearchParamsEntry` from `js:url`.

A file URL converts to an absolute file path. Check the scheme, host and encoded path separators before decoding. A path converts to a URL using the working directory for relative input. For example, `fileURLToPath(new URL("file:///tmp/a%20b"))` gives `"/tmp/a b"` on Linux.

`urlToHttpOptions` extracts protocol, host without IPv6 brackets, port, path with query and decoded credentials. Fragments stay outside the request. The address value has no dependency on the HTTP service.

`domainToASCII` and `domainToUnicode` convert host names. The legacy `parse`, `resolve` and `format` operations keep the separate legacy fields, including null for absent parts. With query parsing enabled, copy the ordered name and value pairs into detached parameters. Repeated keys retain their value order. The JavaScript adapter copies host fields into typed records.

Exercise invalid inputs, relative resolution, query duplicates, Unicode hosts, file conversion and the HTTP fields. Test live views against the same address type as the conversion methods.

### Files of url

- `../test/cases/url/boundaries.out`, `../test/cases/url/boundaries.ts`
- `../test/cases/url/file.out`, `../test/cases/url/file.ts`
- `../test/cases/url/legacy.out`, `../test/cases/url/legacy.ts`
- `../test/cases/url/params.out`, `../test/cases/url/params.ts`
- `../test/cases/url/parts.out`, `../test/cases/url/parts.ts`
- `../test/cases/url/platform.out`, `../test/cases/url/platform.ts`
- `../test/cases/url/whatwg.out`, `../test/cases/url/whatwg.ts`
- `src/url/host.js`, `src/url/host.d.ts`, `src/url.ts`
- `src/url/params.ts`
- `src/url/parts.ts`
