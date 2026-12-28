# Network, net, dgram and dns

Use the [minimum platform contract](LLD.md#minimum-platform-contract).
Begin at a public export. Keep system operations out of parsing, policy and
value construction. A call into the platform needs a current consumer, an
exact contract and a reason for crossing. A historical declaration supplies
none of these. Use one shared implementation for node: and js:.

## 1. Shared network values and framing

* HTTP incoming heads and outbound fields, fetch headers and WebSocket
  upgrades use common:network/headers. Keep token validation, trailer
  restrictions, case folding, whitespace, status and request lines, and
  length and transfer semantics together. Reject invalid input before
  publication. Headers own exact name and value strings.
* Feed raw bytes into common:network/framing. Its Decoder owns incomplete
  input, field counts and limits. Carry the state between chunks. Do not
  consume beyond a complete message. Keep the ASCII run in the decoder
  module. Reuse common UTF-8 and one hexadecimal digit and escape module
  from text, network, URI and URL. Do not use a platform parser.
* net.isIP, address classification, block lists, local binding, destination
  lookup and datagram delivery share common:network/ip. Use strict dotted
  decimal IPv4, eight IPv6 groups with one optional compression and a
  dotted tail only at the end. Keep explicit zone validation. Use the
  first longest run when printing IPv6. Canonical numeric text has no zone.
* Store one immutable Address with family, canonical text or exact Unix path,
  port and scope index. Preserve an abstract socket's initial zero. Reject
  invalid path and zone forms before touching a socket. Use a system scope
  lookup only for a validated nonnumeric zone. Resolve literals without a
  host query when the family matches. Preserve system order on host lookup.
  Keep service lookup distinct from numeric printing. No consumer needs
  host calls to access address fields.
* All pure modules import only other common source. There is no second
  parser in a platform package. Move the consumers to the canonical module
  directly. Shared state, waits and handle operations require the checked
  runtime or an explicit typed service at the boundary.

## 2. net

Public address and block-list methods use the common numeric functions.
Keep public argument validation, error strings and the exported shape in
node-native. Bind one chosen local address before each attempt. Race each
attempt only against its own timeout. Cancel and release losing sockets,
retain the winning connection once and retire each server wait on close.
Default family and timeout are per-program values. A family mismatch or
failure before connect must not publish a socket. Shared connection logic
owns partial writes, EOF, shutdown and cancellation, using the common
handle for raw reads, writes, close and readiness. Preserve the difference
between a successful empty read at EOF and a blocked read.

## 3. dgram

Keep bind, peer, queue, listener order and cancellation in ets. Validate the
requested family, multicast arguments and limits before raw socket actions.
A datagram is one owned byte vector paired with one immutable address. An
empty datagram is data. Never split a packet or retry part of one. Transfer
received bytes once to the public buffer. A close retires pending delivery
and suppresses new callbacks. Preserve distinct broadcast and multicast
options and guard against unrelated peer traffic after a disconnect.

## 4. dns

Use the OS for the system host and service lookups required by lookup and
lookupService. Apply ordering, hint validation and projection in ets. The
explicit resolver owns its configured servers, local address, deadlines,
attempts and cancellation. Use the common datagram and stream services.
Match responses by sender, transaction and question. Require bounded name
expansion, checked record lengths and exact typed field consumption. Retry
truncated datagram replies by stream. Never publish partial answers or
silently discard a terminal error. Keep the wire codec, records and state
independent of platform handles. A system server list needs a host source.
No external resolver state or per-field foreign calls.

## 5. Open work and verification

The shared executor, time service, raw handles and authenticated lifetime
are supplied through the common contracts as they become available. Keep
any unbound call open. For each complete group compile the reached modules
together. Later exercise fragmented framing, strict literals, named scopes,
address order, timeout and close races, partial writes, zero-length packets,
malformed and truncated DNS records and the release of losing operations.
