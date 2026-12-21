# Standard resource contracts

## Source identities

Use one compiler-supplied catalog, not ambient definitions. The exact
specifier `tsonic/resources` selects the Resources module. Imports, aliases,
type-only links and re-exports go through the normal resolver. A declaration
called Shared in an ordinary module grants no authority. These types are
not implicitly in the core prelude. Retain the catalog declaration on
construction, the exact receiver on access and the operation on selection.
Foreign providers do not take part in these decisions.

| Family | Input and result |
| --- | --- |
| Shared<T> | Construction takes an owned T. The read-only value projection borrows T. weak() returns a new Weak<T>. |
| Weak<T> | No direct construction. upgrade() returns Shared<T> or absence. |
| Mutex<T> | Construction takes an owned T. lock() acquires an exclusive permission for the payload. |
| Atomic<T> | Construction takes an integer or Boolean. load() reads T and store(T) returns void. Operations are sequentially consistent. |
| Error | Construct with a string. Throw transfers the owner, catch receives it. The provider preserves fault kind and site. |
| Task<T> | An async result, consumed by await. Void completion is valid. |
| Sequence<T> | A deferred generator result. Yield transfers a T, distinct from terminal completion. |

Intern a closed library application by the declared family plus its
ordered actuals, never by payload alone. Share the substitution, arity,
pattern and inference machinery with the other library applications.
Guard is the inferred type of a successful acquisition only; no user
type or constructor grants this permission. A type argument to Atomic
must be statically in its permitted domain; floating point, pointers
and arbitrary payloads have no inferred atomic protocol.

## Calls, storage and grants

Evaluate a receiver once before arguments. An ordinary member of an
unrelated type follows ordinary selection. Standard methods are selected
on their actual receiver with their declared arity and modes. They are
not detachable raw functions. A handle explicitly copied from Shared
or Weak acquires another handle, not another payload. Never synthesize an
implicit copy, a unique-owner claim or a deep copy of T. Construction
and storage require independently storable, automatically releasable
payloads. These requirements survive generic substitution.

A using statement binds the exact successful result of lock. A plain
local, return, storage, copy or move is not an acquisition site. Track the
held mutex place through lexical exits including error. Statically
reject nested acquisition of the same definitely held mutex. Distinct
dynamic aliases still require provider reentry detection. A failed
acquisition creates no permission or unlock duty. The guard is not
reassignable. Derive its value place from the binding, not from the
mutex expression again. The place is writable only under that grant;
the ordinary Shared payload is never writable through its handle. Preserve
the binding dependency on every projected loan until its last use.
A live guard is a cleanup obligation even after its last explicit read.
No guard, view or borrowed capture can escape in an owner or suspended
frame. See [resource exits](../../RESOURCES.md).

## Publication and checks

Preserve operation identity, stored type, receiver, input modes and
the exact source occurrence establishing a guard. Do not emit provider
state from the frontend. Check aliases versus impostors, known versus
unknown mutex identity, failure before entry versus failure in a critical
section, grant escape through results and cleanup, move versus copy, and
unsupported atomic domains. E04–E07 distinguish source checks from real
concurrent and deferred provider executions.
