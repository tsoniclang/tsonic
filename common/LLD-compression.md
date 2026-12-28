# Compression

## Options and checksums

Translate Node options to one common record. Keep the distinction between an absent dictionary and an empty dictionary. Validate strategy and mode spellings before conversion. Accept levels -1 through 9 for DEFLATE, 0 through 11 for Brotli quality and -131072 through 22 for Zstandard. Use a 16384 byte chunk by default, minimum 64. The whole result must fit uint32 and the supplied nonnegative maximum. Report ERR_BUFFER_TOO_LARGE before appending the offending block. Do not apply the whole buffer cap to an unbounded stream.

For DEFLATE accept window sizes 8 through 15, with 9 as the minimum for gzip output and 8 promoted to 9 for raw output. Zero requests detection only when decoding a wrapper. Check memory 1 through 9, strategy 0 through 4 and both flush codes 0 through 5. Defaults are level -1, memory 8, strategy 0, flush 0 and finish flush 4. Brotli defaults to quality 11, generic mode and window 22. Support windows 10 through 24. Use Zstandard level 3 by default.

Use reflected CRC32 with polynomial 0xedb88320. Complement the supplied unsigned seed before updating and the result afterwards. Empty updates preserve the seed. Use the same operation for the gzip checksum and node:zlib.crc32. Cases cover 123456789 and every split of this vector.

## Delivery and ownership

Use the cursor in common:streams/input. Begin one input, advance by the number actually consumed, release after drain and allow an empty final input. Never save a slice. Each pull yields at most one bounded output. Reject progress reports beyond either bound, an unexplained stall, truncated input at finish and a second submission before drain. Keep the first error. Do not turn failure into end. Never hold a lock over await.

Feed both synchronous and task buffer operations through the same collector. Send owned bytes with the task. A Node transform moves its state into a worker for one pull and takes back that state with its output. Wait for room before pulling again. Web transforms and response decoding use the same incremental cursor. Only the paired web callbacks share their mutable state. Web decoders reject a trailing member. Response gzip and Node gunzip accept successive members. Response deflate accepts raw input when the first byte excludes the wrapper. Node unzip selects the wrapper from the first bytes. Test empty input, a truncated trailer, same data in one or many calls, header and checksum boundaries, a full output chunk with pending input, failure on a later call and cancellation during a pull.

## DEFLATE reader

Implement [DEFLATE](https://www.rfc-editor.org/rfc/rfc1951.html), [zlib](https://www.rfc-editor.org/rfc/rfc1950.html) and [gzip](https://www.rfc-editor.org/rfc/rfc1952.html) once in common. No platform requests. The bit reservoir pulls only the bytes needed to complete a field. Preserve the reservoir and the current canonical code across inputs. Decode prefix codes most significant bit first inside the little-endian bit stream. Reject oversubscribed alphabets, incomplete code-length alphabets, missing end symbols, repeat overruns, forbidden symbols and distances beyond initialized history. Permit the single one-bit code and absent distance alphabet for literal-only data. One sequence of code lengths covers both alphabets. Stored blocks check the complement before producing a byte.

Use a window of at most 32768 bytes. Copy an overlapping match one byte at a time through that window. Resume inside a match or stored block if the output fills. Carry history between blocks, reset at member boundaries and compute checksums on the output only. Raw streams may start with a dictionary. A zlib stream can use a preset dictionary only after its Adler identifier matches. Check the wrapper method, window, header check and final Adler. For gzip, consume optional extra, name, comment and header check without saving the fields. Check CRC32 and uncompressed length modulo 2^32 before accepting the member. Node permits the gzip padding convention. Strict web readers require one complete stream and no other input. Do not consume a byte of the next member as padding.

Use split fixed, dynamic and stored vectors, malformed trees and distances, damaged checksums, dictionary mismatch, concatenated gzip over a chunk boundary, a one-byte feed, and a match longer than the output buffer. Standards supply number tables and format rules. Use no third-party codec code.

## Web and response cursor

Export Compression implements Copyable from common:compression. Construct with format, decompress and members. Format is the closed union of Gzip, Deflate, Raw, Brotli and Zstd. Each is a distinct empty class. Convert the public format spelling at the provider boundary. The web providers select their public subset. A copied cursor shares the one state. put takes owned bytes and a final flag. Call next until null before another put. Return one nonempty piece of at most 16384 bytes. Never hold the state lock while waiting for room in a consumer.

## DEFLATE writer

Use stored blocks of at most 65535 bytes for level zero. Otherwise use canonical fixed codes, selecting length and distance pairs with a bounded sliding history. Track the previous position of a three-byte key. Check candidate bytes against the actual window, including self-overlap. Support a preset history and signal its complete Adler identifier for zlib. Use the requested window and memory level. Shorter search at low levels, literal-only and run-length strategies, filtered short matches and fixed blocks all remain inside the same format. Compressed output may differ from zlib. Keep deterministic bytes across native targets.

Emit bits in field order, reversing prefix codes only. A writer owns its sub-byte reservoir and the bounded pending bytes of one symbol or header. Never surrender an input before its symbols and boundary finish. A nonfinal block ends with its end marker. Partial flush follows with an empty fixed block. Sync and full flush use an aligned empty stored block and full flush forgets history. Finish aligns the last block and appends the selected trailer, big-endian Adler for zlib or little-endian CRC and size for gzip. Raw streams have no framing. Do not emit a second trailer after finish.

Check known raw, zlib and gzip vectors independently of the writer. Include both compressible runs and mixed bytes across the window, every mode, many small inputs, zero bytes, one large stored block boundary and output caps one byte below and exactly at size.

## Brotli reader and dictionary

Use [RFC 7932](https://www.rfc-editor.org/rfc/rfc7932.html). Store its fixed numeric data only. Include the dictionary, word transforms and literal context tables with provenance and the IETF notice. Check the specified byte count and CRC in the common cases. Do not copy a decoder implementation. Keep the dictionary separately from the sliding history. For a dictionary match validate the base length, word index and transform. Apply omission, affixes and the format's byte transformations, independently of language text casing.

Track the advertised window minus 16, the last two bytes and four most recent eligible distances across meta-blocks. Handle stored and metadata blocks separately. A bit reader retains only uncommitted bytes and the current input. A prefix code, block switch, map run or command either finishes or resumes from its saved bit position with more input. Mutate the corresponding state only after the necessary fields are available. Validate simple and complex codes, code-length repeats, block maps, inverse move-to-front and all declared limits. Consume literal, command and distance block counts separately. Insert literals before decoding the distance. Omit a distance after an insertion that reaches the meta-block end. Preserve an overlapping copy and any remaining transformed word across output chunk boundaries. Reject incomplete final input, nonzero fill and invalid history. Use the same cursor for Node and response decoding.

## Zstandard reader

Implement [RFC 8878](https://www.rfc-editor.org/rfc/rfc8878.html) in
common/src/compression/zstd. Use the same Input, Delivery, Codec and
failure path as DEFLATE. Route zstdDecompress here. The current public
ZstdOptions exposes no dictionary. Refuse a nonzero dictionary ID or
an external dictionary until a supplier for that ID exists.

In reader.ts stage one complete field or encoded block at a time.
Consume skippable payloads directly, including across calls. Check magic,
reserved bits, window, optional content size, dictionary ID, block kind
and encoded and regenerated limits. Reset entropy tables, repeat offsets,
history and checksum at each frame. Accept concatenated and skippable
frames. Require a complete final boundary. Preserve a pending decoded
block and delivery offset when the caller asks for a small piece. No
re-reading committed input on a split. Keep at most one encoded and one
regenerated block of 128 KiB each plus literal scratch, tables, history
and the current input and delivery piece. Grow history with observed
bytes only. Keep the most recent addressable window for offset codes
through 31. Count content separately in uint64.

In bits.ts read forward probability fields and backward entropy streams
with explicit limits and the terminal marker. In fse.ts decode normalized
counts including zero runs and the low-probability tail. Spread states
by the specified odd step, compute each next-state interval and check
the total. Reuse the same representation for the predefined distributions
in §3.1.1.3.2.2, a single symbol, an explicit table and repeat mode.
Repeat requires a prior table in this frame.

In huffman.ts read direct weights or two alternating FSE states. Infer
the last weight, verify the complete code, then decode one stream or
four independently bounded streams. A treeless block requires a saved
tree. Check every jump and the final bit count. In block.ts decode the
literal, offset and match states and run the length and offset extra
bits in the specified order. Update the repeated distances including
zero-literal cases. Validate all ranges before copying. Copy overlapping
matches one byte at a time through history. Check the final output size
and the low 32 bits of [XXH64 with seed zero](https://github.com/Cyan4973/xxHash/blob/dev/doc/xxhash_spec.md)
when the frame requests a checksum. No checksum for skipped frames.

Check independent Node frames, raw, repeated and entropy-coded blocks,
reused trees and tables, multiple frames, a zero-length last block,
skippable data, byte splits, checksum mismatch, reserved modes, missing
history, invalid tables, truncated final fields and output limits.

### Literal-only block ownership

For a compressed block with zero sequences, validate the final byte
and feed the literal bytes to history. Replace the owned literal field
with an empty vector when returning it. The remaining record must be
complete at cleanup. Check this route with the same reader build.

## Zstandard writer

Route zstdCompress to zstd/writer.ts with the existing level, chunk and
maximum-output checks. Use the same frame and length definitions as the
reader. Start a known-size single segment for one final input, otherwise
write a 128 KiB window descriptor. Stage at most one block plus its
encoded output. Carry a partial block across nonfinal inputs. Finalize
an empty frame or exact boundary with a legal last block. Deliver encoded
bytes by offset without consuming the next input prematurely.

Use a bounded hash chain over the current block in compression/matches.ts.
Its only results are start, length and backward distance. Retain the same
match interface for Brotli. Bound search by the requested level. Negative
levels skip more candidates. Emit a run for a repeated block. Otherwise
compare the compressed payload size including literal and sequence headers
with the plain payload and use the smaller. Literals may be raw or a
single repeated byte. Use explicit offsets plus three and the predefined
FSE tables of the reader. Invert a decoding interval to choose the state
and its low bits for each symbol. Encode sequences in reverse order with
the RFC terminal bit. Never grow a match past the block.

Check with Node's independent decoder and the common reader, including
empty, incompressible, repeated, non-ASCII, multiple-block and streamed
inputs, extreme levels, exact boundaries and tiny delivery chunks.
The stream need not match another encoder byte for byte.

### Brotli reader state

Route brotliDecompress through the shared Codec. Keep the bit cursor in
brotli/bits.ts. A read that runs out of input preserves only the bytes
of the incomplete field and its original bit offset. Commit one header,
prefix description, context-map run, switch, symbol or length pair at a
time. Check fill before advancing to the next byte. Keep body delivery,
copy progress and the static dictionary independent of the cursor.

Use the common canonical Codes tables in brotli/prefix.ts. Apply the
Brotli code-length order and repeat rules before construction. Single
symbols consume no data bits. Read and commit the three independent
block categories, mode list, two context maps and their trees in wire
order. A category changes only on a complete switch. A context-map
run cannot cross its declared size. Invert move-to-front once.

In brotli/reader.ts finish declared insertions before reading a distance.
A command that fills the meta-block never reads a distance. For ordinary
copies, update eligible recent offsets once. For a dictionary reference,
apply the tables in data.ts and transforms.ts and save the transformed
bytes until drained. Use the context tables in contexts.ts and the last
two delivered bytes for every literal. Check all declared lengths,
reserved bits, block counts, window limits and the final stream boundary.
Do not retain the caller's bytes.

Compare with Node for stored, simple and complex codes, dictionary text,
different modes, one-byte input, bounded output and a copy spanning
calls. Reject incomplete final streams, bad fill, invalid prefixes,
out-of-range context runs and missing dictionary transforms.

#### Literal context indices

Widen each previous byte once to uint32 before computing the context.
Each lookup addresses one of 256 entries. Use zero for missing history.
The stored history still consists of bytes.

## Brotli writer

Route brotliCompress through Codec and the existing compression Writer.
Reject an external dictionary like the reader. Emit the configured window
once. Collect at most min(65536, 2^windowBits − 16) bytes. Search this
block with findMatches. Quality sets the depth. Text searches more
candidates and font mode samples every position even at low quality.
Use one category and one tree per alphabet. Signal the literal mode for
generic bytes, text or fonts. No external calls or platform tables.

In brotli/encode.ts convert each Match into an insertion and a copy.
Use the same length and command ranges as the reader. Use explicit
distances with no direct or postfix bits. End an unmatched suffix with a
literal-only command whose copy is never read. In brotli/alphabet.ts
count occurrences. Assign complete balanced canonical widths and give
the shorter codes to more frequent symbols. An unused alphabet describes
one zero symbol. Send up to four symbols in simple form. Otherwise
encode the width sequence through its own small canonical alphabet.
Share the reader's code-length order and Writer's reversed code operation.

In brotli/writer.ts drain complete bytes before starting a block.
Seed a candidate Writer with only the old partial byte. Compare its
bit count including the header with the aligned stored form. Keep the
smaller one. Discard the other before accepting another block. A flush
forces the pending block and byte alignment via empty metadata. Finish
once with a last empty block and zero fill. Preserve pending output across
bounded pulls. Use no static word search or cross-block matches. Those
affect ratio only. Compare Node and common decoding for all qualities,
modes, windows, stored data, repeated bytes, short writes, flushes, empty
input and block boundaries. Bytes can differ from Node.
