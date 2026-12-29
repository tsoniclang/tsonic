# Fourteen C# readings

These are design examples for the [four shared readings](../../../shared/design/hld/body-readings.md)
and ten additional cases. Each pair is a separate fixture. C# snippets
are members of the selected module. Short names denote imported CLR
types, linked fixture functions, generated type policies, common runtime
members and site constants. Internal methods can use private representations
where the selection allows them. In particular the examples using arrays
assume the supplied storage facts permit them. Authored names retain case.

## Function sizes

Apply the [shared size rule](../../../shared/design/hld/body-examples.md#4-size-tests)
to each source span including its declaration. Both sides use LF, including
the last line. Columns show physical lines, nonblank lines and UTF-8 bytes.
Charge the larger of output lines and bytes divided by 100 rounded up.
Compare that integer against four times the source line count before
rounding the ratio. Local helpers belong to their parent. The arrow in
case 5 also has its own span. The class total in 11 includes fields and
braces in addition to the member rows. Nested rows are separate checks,
never added to the enclosing count a second time.

| Case and span | Source L / N / B | C# L / N / B | Charge | Factor |
| --- | ---: | ---: | ---: | ---: |
| 1 · sum | 7 / 7 / 144 | 10 / 10 / 177 | 10 | 1.43× |
| 2 · run | 3 / 3 / 87 | 11 / 11 / 205 | 11 | 3.67× |
| 3 · processFile | 6 / 6 / 122 | 11 / 11 / 190 | 11 | 1.83× |
| 4 · retire | 42 / 42 / 1439 | 67 / 67 / 2172 | 67 | 1.60× |
| 5 · accumulate | 9 / 9 / 174 | 11 / 11 / 169 | 11 | 1.22× |
| 5 · add | 3 / 3 / 73 | 4 / 4 / 80 | 4 | 1.33× |
| 6 · direction | 7 / 7 / 160 | 9 / 9 / 158 | 9 | 1.29× |
| 7 · remainder | 5 / 5 / 140 | 7 / 7 / 143 | 7 | 1.40× |
| 8 · extend | 3 / 3 / 81 | 4 / 4 / 82 | 4 | 1.33× |
| 9 · sumReadings | 8 / 8 / 221 | 16 / 15 / 406 | 16 | 2.00× |
| 10 · positives | 5 / 5 / 121 | 8 / 8 / 133 | 8 | 1.60× |
| 11 · pending | 7 / 7 / 147 | 11 / 11 / 156 | 11 | 1.57× |
| 11 · File | 11 / 11 / 215 | 15 / 15 / 221 | 15 | 1.36× |
| 11 · File constructor | 3 / 3 / 54 | 4 / 4 / 55 | 4 | 1.33× |
| 11 · close | 5 / 5 / 132 | 7 / 7 / 132 | 7 | 1.40× |
| 11 · visit | 4 / 4 / 85 | 6 / 6 / 113 | 6 | 1.50× |
| 12 · change | 5 / 5 / 110 | 12 / 12 / 224 | 12 | 2.40× |
| 13 · choose | 10 / 10 / 181 | 16 / 16 / 199 | 16 | 1.60× |
| 14 · f | 5 / 5 / 117 | 12 / 11 / 296 | 12 | 2.40× |

These counts describe the text below. The release gate measures actual
rendered files, including all helpers attributable to a selected copy,
and accounts separately for shared headers and runtime support. There
are no generated file measurements in this design.

## 1. Sum the positive elements

The delivery is stable and x needs no address. The caller lends contiguous storage. The signed addition wraps. There is no index and no cleanup.

```ts
export function sum(xs: int32[]): int32 {
    let total = 0;
    for (const x of xs) {
        if (x > 0) total += x;
    }
    return total;
}
```

```csharp
static int sum(ReadOnlySpan<int> xs)
{
    int total = 0;
    foreach (int x in xs)
    {
        if (x > 0)
            total = unchecked(total + x);
    }
    return total;
}
```

## 2. Hand off two arguments

The call to load precedes the protected region. Only a failure of parse releases first. A failing end supersedes that error. After handoff a failure of save passes through.

```ts
export function run(a: int32, b: int32): int32 {
    return save(load(a), parse(b));
}
```

```csharp
static int run(int a, int b)
{
    var first = load(a);
    Parsed second;
    try { second = parse(b); }
    catch (Fault) {
        End(ref first);
        throw;
    }
    return save(first, second);
}
```

## 3. One file and three calls

All three failures and fallthrough share the end of file. A using declaration would make the local readonly and prevent write from taking ref. The two read helpers use readonly members or static in calls. The mutable write and close reach the original struct.

```ts
function processFile(path: string): void {
    let file = open(path);
    read(file);
    check(file);
    write(file);
}
```

```csharp
static void processFile(string path)
{
    var file = open(path);
    try
    {
        read(in file);
        check(in file);
        write(ref file);
    }
    finally { file.close(); }
}
```

## 4. Retire the broker

Use the broker source at `libs/common/src/executor/broker.ts` lines 292–333. The guard has no duty if acquisition fails. Both exchanges install their results even when ending the old collection fails. A failed map construction leaves the old notifications installed. Unlock before ending notifications, then pending, even when the earlier end fails. Evaluate the checked receiver before constructing each argument. Only the selected callbacks take exec. The generated End overloads consume their argument, At checks the supplied site and Fresh records the error origin. A bare rethrow preserves the original fault. No emitted use needs a catch variable.

```ts
function retire(broker: Broker, error: owned<Error | null>, ending: boolean): void {
    let pending: Ticket[] = [];
    let notifications = new Map<uint64, Resume>();
    let keepPair = false;
    {
        let guard = broker.book.lock();
        keepPair = guard.value.armed && error !== null;
        if (ending) {
            guard.value.ended = true;
        }
        guard.value.armed = keepPair;
        pending = replace(guard.value.tickets, []);
        notifications = replace(guard.value.notifications, new Map<uint64, Resume>());
        guard.value.budget = 0;
    }
    if (ending && (broker.posts.retire(true) ?? false)) {
        ring(broker.driver);
    }
    try {
        broker.retire(keepPair);
    } catch (secondary) {
        // Shutdown alone has no earlier registration or driver failure.
        if (error === null) {
            throw move(secondary);
        }
    } finally {
        const message = error === null ? "Executor ended" : error.message;
        for (const entry of notifications) {
            entry.value(new Error(message));
        }
        if (pending.len() > 0) {
            if (error === null) {
                pending[0].resume(new Error(message));
            } else {
                pending[0].resume(move(error));
            }
            for (let i: uint32 = 1; i < pending.len(); i += 1) {
                pending[i].resume(new Error(message));
            }
        }
    }
}
```

```csharp
static void retire(Broker broker, Fault? error, bool ending, Executor exec)
{
    var pending = Tickets.Empty();
    try
    {
        var notifications = new Map<ulong, Resume>();
        try
        {
            bool keepPair;
            var guard = broker.book.@lock();
            try
            {
                ref var book = ref guard.value;
                keepPair = book.armed && error is not null;
                if (ending)
                    book.ended = true;
                book.armed = keepPair;
                var batch = Replace(ref book.tickets, Tickets.Empty());
                try { End(pending); }
                finally { pending = batch; }
                var callbacks = Replace(ref book.notifications, new Map<ulong, Resume>());
                try { End(notifications); }
                finally { notifications = callbacks; }
                book.budget = 0;
            }
            finally
            {
                End(guard);
            }
            if (ending && (broker.posts.retire(true) ?? false))
                ring(broker.driver);
            try
            {
                broker.retire(keepPair);
            }
            catch (Fault)
            {
                if (error is null)
                    throw;
            }
            finally
            {
                var message = error is null ? "Executor ended" : error.Message;
                var cursor = notifications.iterate();
                while (cursor.next() is { } entry)
                    entry.value(Fresh(message, s320), exec);
                if (pending.Length > 0)
                {
                    if (error is null)
                        At(pending, 0, s324).resume(Fresh(message, e324), exec);
                    else
                        At(pending, 0, s326).resume(Take(ref error), exec);
                    for (uint i = 1; i < pending.Length; i = unchecked(i + 1))
                        At(pending, i, s329).resume(Fresh(message, e329), exec);
                }
            }
        }
        finally
        {
            End(notifications);
        }
    }
    finally
    {
        End(pending);
    }
}
```

## 5. Closure changing a variable

The nonescaping local function accesses the same total on both calls. No separate delegate or boxed environment is needed. The closure is also charged to accumulate.

```ts
export function accumulate(): int32 {
    let total = 0;
    let add = (amount: int32): void => {
        total += amount;
    };
    add(7);
    add(8);
    return total;
}
```

```csharp
static int accumulate()
{
    int total = 0;
    void add(int amount)
    {
        total = unchecked(total + amount);
    }
    add(7);
    add(8);
    return total;
}
```

## 6. Switch

The ordered constant cases have terminal bodies. No default transfer is synthesized after the switch.

```ts
function direction(n: int32): string {
    switch (n) {
        case -1: return "left";
        case 1: return "right";
        default: return "stay";
    }
}
```

```csharp
static string direction(int n)
{
    switch (n)
    {
        case -1: return "left";
        case 1: return "right";
        default: return "stay";
    }
}
```

## 7. Destructure with rest

The owned input is a three-element inline array. Its fixed extent proves all selectors. The rest owns a new list, represented by a private array for this selected result. Both tail elements are acquired before record.

```ts
function remainder(stock: owned<int32[3]>): int32[] {
    const [first, ...tail] = move(stock);
    record(first);
    return move(tail);
}
```

```csharp
static int[] remainder(V3<int> stock)
{
    int first = stock[0];
    int[] tail = [stock[1], stock[2]];
    record(first);
    return tail;
}
```

## 8. Spread

The source is a read-only contiguous input. The selected result admits a private array. The two operands are evaluated left to right. No element needs a fallible end.

```ts
function extend(xs: int32[], last: int32): int32[] {
    return [...xs, last];
}
```

```csharp
static int[] extend(ReadOnlySpan<int> xs, int last)
{
    return [.. xs, last];
}
```

## 9. An await inside a loop

The function starts synchronously. Attach receives one native task. The child wait uses the owner flow and resumes inline on an already completed read. No artificial turn is due here. The counter advances only after successful delivery. The compiler-generated CLR continuation holds the loop locals.

```ts
async function sumReadings(count: owned<uint32>): Task<int32> {
    let total = 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        const value = await readAt(i);
        total += value;
    }
    return total;
}
```

```csharp
static Job<int, PlainItems<int>> sumReadings(uint count)
{
    var flow = new Execution<int, PlainItems<int>>();
    return flow.Attach(run());

    async Task<int> run()
    {
        int total = 0;
        for (uint i = 0; i < count; i = unchecked(i + 1))
        {
            int value = await readAt(i).Wait(flow);
            total = unchecked(total + value);
        }
        return total;
    }
}
```

## 10. Generator

This internal sequence has one consumer and no pre-start end. The selected whole list has passive elements and permits an array. MoveNext advances the lazy body and Dispose closes it. The offer is a copied number and there is no held owner to end.

```ts
function* positives(xs: owned<int32[]>): Sequence<int32> {
    for (const x of xs) {
        if (x > 0) yield x;
    }
}
```

```csharp
static IEnumerator<int> positives(int[] xs)
{
    foreach (int x in xs)
    {
        if (x > 0)
            yield return x;
    }
}
```

## 11. A class with a fallible end

The source imports drop and the fixture provider started. That provider takes a sequence, obtains the first item and returns the paused sequence. The integer input is owned. The generator can yield in a try with only a finally. The using declaration disposes the paused cursor. For n equal to 2 this enters the throwing finalizer. The error from close replaces the pending result of visit. The hook has no direct throw. The nested source type needs only its struct storage.

```ts
function* pending(value: owned<int32>): Sequence<int32> {
    try {
        yield value;
    } finally {
        throw new Error("close");
    }
}
class File {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
    @drop close(this: mut<File>): void {
        if (this.n === 2) {
            const items = started(pending(1));
        }
    }
}
function visit(n: int32): int32 {
    const file = new File(n);
    return file.n;
}
```

```csharp
static IEnumerator<int> pending(int value)
{
    try
    {
        yield return value;
    }
    finally
    {
        throw Fault.At(s5, "close");
    }
}
struct File
{
    public int n;
    public File(int n)
    {
        this.n = n;
    }
    public void close()
    {
        if (this.n == 2)
        {
            using var items = started(pending(1));
        }
    }
}
static int visit(int n)
{
    var file = new File(n);
    try { return file.n; }
    finally { file.close(); }
}
```

## 12. Replace a live owner

Failure of the second load leaves the first owner in place. The inner finally installs the prepared replacement even when the old end fails. The outer finally then releases the current occupant once.

```ts
function change(a: int32, b: int32): int32 {
    let file = load(a);
    file = load(b);
    return file.n;
}
```

```csharp
static int change(int a, int b)
{
    var file = load(a);
    try
    {
        var next = load(b);
        try { file.close(); }
        finally { file = next; }
        return file.n;
    }
    finally { file.close(); }
}
```

## 13. Return inside try, catch and finally

Only a language fault from the try enters catch. Both returns pass through finish. An exception from finish replaces either pending value. No transfer exits the finally itself.

```ts
function choose(n: int32): int32 {
    try {
        return parse(n);
    } catch (error) {
        log(error.message);
        return -1;
    } finally {
        finish();
    }
}
```

```csharp
static int choose(int n)
{
    try
    {
        return parse(n);
    }
    catch (Fault error)
    {
        log(error.Message);
        return -1;
    }
    finally
    {
        finish();
    }
}
```

## 14. Two awaits with a live owner

For this fixture the returned managed file is a reference type that implements IDisposable and Dispose invokes the exact end. If open fails there is no owner. The call to read takes a synchronous in input and returns its own job. No CLR byref crosses the await. The local survives in the native continuation until disposal on return, failed read or owner close.

```ts
async function f(): Task<int32> {
    const file = await open();
    const n = await read(file);
    return n + 1;
}
```

```csharp
static Job<int, PlainItems<int>> f()
{
    var flow = new Execution<int, PlainItems<int>>();
    return flow.Attach(run());

    async Task<int> run()
    {
        using var file = await open().Wait(flow);
        int n = await read(in file).Wait(flow);
        return unchecked(n + 1);
    }
}
```
