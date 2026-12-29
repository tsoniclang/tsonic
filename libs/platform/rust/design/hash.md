# Rust platform LLD for platform:hash

## 1. Keep a word

In src/hash.ts export keep(value: uint32): uint32. Pass the word
by value to the ordinary std::hint::black_box import and return
its result. The word is unchanged. The hint by itself supplies no
timing guarantee. Use the standard generic call path without a
native file or runtime role.

Check the installed import with zero and the maximum uint32. Confirm
the generated Rust calls the standard function.
