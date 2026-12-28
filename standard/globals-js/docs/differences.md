# Differences of the targets

Portable programs should rely on the common types and operations. The
following results depend on the target. The language specification
still defines operators, conversions and the text of numbers in templates.
The last digits of math functions can vary by target.
The libraries share rounding rules. For example, `Math.round(2.5)` gives 3
and `Math.round(-2.5)` gives −2 on both targets. A direct call to Mojo’s
`round(2.5)` gives 2.

| Operation | Mojo on Linux x64 or macOS arm64 | JavaScript |
| --- | --- | --- |
| A compressed Fetch body cut short | Reading an incomplete gzip, deflate or Brotli body fails. | Node 26.13.1 returns the bytes decoded so far. |
| HTTP/1.0 transfer coding | The parser rejects a Transfer-Encoding field under RFC 9112 section 6.1. | Node 26.13.1 accepts a chunked HTTP/1.0 response. |
| TLS trust | OpenSSL uses the system trust locations, including SSL_CERT_FILE and SSL_CERT_DIR. An explicit ca replaces those locations. | Node uses its configured trust roots. An explicit ca replaces them. |
| Numeric operations | Native arithmetic and math. For example, `min(1, NaN)` gives 1. | ECMAScript math. The same call gives NaN. |
| `Math.pow(-1, Infinity)` | Native power gives 1. | ECMAScript power gives NaN. |
| Reading a number | `atol` and `atof` read a complete value or fail. `parseInt("12px")` gives null. | Numeric prefixes are accepted. The same call gives 12. |
| Time values | A Date uses whole days of signed 64-bit milliseconds with a day reserved at each end for offsets. | The host Date range is 100,000,000 days before and after the epoch. |
| Text | `encodeInto` counts consumed UTF-8 bytes. Search parameters sort by UTF-8 with equal keys stable. | Consumed text and key order use UTF-16 units. |
| Text decoding | UTF-8, UTF-16LE, UTF-16BE and windows-1252, including their Encoding Standard labels. Other labels produce a range error naming the supported encodings. | The host can also provide other encodings. |
| Delay | The entire unsigned millisecond range, including zero, is passed to the loop. | Node applies its minimum and overflow rules. |
| Lifetime | After `main`, the loop waits for background tasks. A timer alone does not keep it open. | Active referenced timers can keep Node running. Callbacks still registered at process exit have no guaranteed release. |
| Intl durations and numbers | Duration fields use the full signed 64-bit range. ICU formats a NaN with its native sign. | The host restricts duration fields and their combined range. NaN has no sign. |
| Locale | ICU supplies the data and default rounding. An explicit rounding mode requests that mode. | The host supplies the data and default rounding. |
