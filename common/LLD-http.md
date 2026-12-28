# HTTP, fetch and WebSocket

## 1. One HTTP/1 client

Use the network layer of LLD-network. A client has two independent
directions. Write the request using `outgoing` and `Payload` in
`common/src/network/write.ts`. A node request is a writable stream.
Fetch and the WebSocket opening request provide a sequence or no body.
Neither sender waits for the full response to start writing. A receiver
may see a final response before upload completes.

`common/src/network/client.ts` owns the one response loop. Take a
connection, the request method and an optional observer. Use one
response decoder with the common field limit. Drain complete heads
before reading another block. On a read notify the node idle clock.
Before a final head, end of input is a socket hang up for node and a
premature end of the HTTP message for fetch. Forward informational
heads in order to the node request while it lives. Fetch and the opening
handshake discard those heads. Use the decoder's classification after
each head. A protocol switch is final. Hand the final head and the
same decoder to the caller once. All bytes already read beyond the
head stay in that decoder, including the first upgraded frame.

The node observer holds the request weakly. Never keep the request
alive across an await through its reader. Keep the node lease, timeout,
reply subscribers and duplex handoff on that side. End the exchange
once on read failure. A detached reader cannot publish a reply.

The fetch adapter owns the upload task until body completion, upgrade
or cancellation. Check the upload error at final head delivery and
again on read failure. The first upload failure before the final head
wins. A later upload failure retires the connection. Reuse requires a
completed upload, persistent framing, a complete response and no extra
bytes. Never return an upgraded socket. On failure abort the connection.

For server replies read epoch milliseconds from `common:date/zone`
and format the Date field with `common:date.httpDate`. Do not add an
HTTP clock or a second calendar conversion.

Joint cases include a split head, several heads in one block, 100 and
103 followed by a final response and body, 101 plus frame bytes, CONNECT,
HEAD, early EOF, a rejected upload before and after the final head,
listener removal during a notification, timeout, abort and socket reuse.
