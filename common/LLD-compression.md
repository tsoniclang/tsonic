# Compression

## Options and checksums

Translate Node options to one common record. Keep the distinction between an absent dictionary and an empty dictionary. Validate strategy and mode spellings before conversion. Accept levels -1 through 9 for DEFLATE, 0 through 11 for Brotli quality and -131072 through 22 for Zstandard. Use a 16384 byte chunk by default, minimum 64. The whole result must fit uint32 and the supplied nonnegative maximum. Report ERR_BUFFER_TOO_LARGE before appending the offending block. Do not apply the whole buffer cap to an unbounded stream.

For DEFLATE accept window sizes 8 through 15, with 9 as the minimum for gzip output and 8 promoted to 9 for raw output. Zero requests detection only when decoding a wrapper. Check memory 1 through 9, strategy 0 through 4 and both flush codes 0 through 5. Defaults are level -1, memory 8, strategy 0, flush 0 and finish flush 4. Brotli defaults to quality 11, generic mode and window 22. Support windows 10 through 24. Use Zstandard level 3 by default.

Use reflected CRC32 with polynomial 0xedb88320. Complement the supplied unsigned seed before updating and the result afterwards. Empty updates preserve the seed. Use the same operation for the gzip checksum and node:zlib.crc32. Cases cover 123456789 and every split of this vector.

## Delivery and ownership

Use the cursor in common:streams/input. Begin one input, advance by the number actually consumed, release after drain and allow an empty final input. Never save a slice. Each pull yields at most one bounded output. Reject progress reports beyond either bound, an unexplained stall, truncated input at finish and a second submission before drain. Keep the first error. Do not turn failure into end. Never hold a lock over await.

Feed both synchronous and task buffer operations through the same collector. Send owned bytes with the task. A Node transform moves its state into a worker for one pull and takes back that state with its output. Wait for room before pulling again. Web transforms and response decoding use the same incremental cursor. Only the paired web callbacks share their mutable state. Web decoders reject a trailing member. Response gzip and Node gunzip accept successive members. Response deflate accepts raw input when the first byte excludes the wrapper. Node unzip selects the wrapper from the first bytes. Test empty input, a truncated trailer, same data in one or many calls, header and checksum boundaries, a full output chunk with pending input, failure on a later call and cancellation during a pull.
