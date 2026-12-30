#nullable enable
using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Threading.Tasks;

namespace Tsonic.Runtime;

internal interface Source<T> where T : struct
{
    Flow? Worker { get; }
    void Request();
    bool Read(out T item);
    void Close();
    bool MoveNext(out T item)
    {
        Request();
        return Read(out item);
    }
}

internal abstract class Iterator<T> : Source<T> where T : struct
{
    private IEnumerator<T>? iterator;
    private bool more;
    protected bool Interrupted;
    protected Func<T, bool>? Consumer;

    internal bool BeginWalk(Func<T, bool> consume)
    {
        if (iterator != null) return false;
        Consumer = consume;
        return true;
    }

    public Flow? Worker => null;
    protected abstract IEnumerator<T> Produce();

    internal Cursor<T> Start() => new(this);

    public void Request()
    {
        iterator ??= Produce();
        more = iterator.MoveNext();
    }

    public bool Read(out T item)
    {
        item = more ? iterator!.Current : default;
        return more;
    }

    public void Close()
    {
        Interrupted = true;
        if (iterator == null)
        {
            iterator = Produce();
            // The generated Start runs its close edge and stops right here.
            if (iterator.MoveNext()) throw new InvalidOperationException("Unopened sequence yielded");
        }
        CloseCurrent(iterator);
    }

    protected virtual void CloseCurrent(IEnumerator<T> active) => active.Dispose();
}

internal readonly struct Turn<T> where T : struct
{
    internal readonly Cursor<T> Rest;
    internal readonly T Item;
    internal bool More => Rest.Live;
    internal Turn(Cursor<T> rest, T item) { Rest = rest; Item = item; }
}

internal struct Cursor<T> where T : struct
{
    // Converting a nested cursor can copy the descriptor. It must transfer
    // the same registration that the original owner's cleanup will see.
    private sealed class Registration(Source<T> source)
    {
        internal Source<T>? Active = source;
        internal T Current;
    }

    private readonly Registration? registration;
    internal Cursor(Source<T> producer) => registration = new(producer);
    internal readonly bool Live => registration?.Active != null;
    private readonly Source<T> Source => registration?.Active ?? throw new InvalidOperationException("Sequence already consumed");

    internal Cursor<T> Take()
    {
        var saved = this;
        this = default;
        return saved;
    }

    internal void Set(Cursor<T> next)
    {
        try { End(); }
        finally { this = next; }
    }

    internal void End()
    {
        if (!Live) return;
        var source = Source;
        Forget();
        source.Close();
    }

    internal P Project<P>(Func<Source<T>, P> create)
    {
        var view = create(Source);
        Forget();
        return view;
    }

    public Enumerator GetEnumerator() => new(Take());

    internal struct Enumerator(Cursor<T> cursor) : IDisposable
    {
        private Cursor<T> remaining = cursor;
        private T current;
        public readonly T Current => current;
        public bool MoveNext() => remaining.MoveNext(out current);
        public void Dispose() => remaining.End();
    }

    // The reader shares the registration. An explicit loop ends the cursor by its own name.
    internal readonly AsyncReader ReadAsync(Flow owner) => new(this, owner);

    internal struct AsyncReader(Cursor<T> cursor, Flow owner)
    {
        private Cursor<T> remaining = cursor;
        public AsyncReader GetAsyncEnumerator() => new(remaining.Take(), owner);

        public readonly T Current
        {
            get
            {
                var cell = remaining.registration!;
                var value = cell.Current;
                cell.Current = default;
                return value;
            }
        }

        public Request MoveNextAsync() => remaining.RequestNext(owner);

        public ValueTask DisposeAsync()
        {
            remaining.End();
            return ValueTask.CompletedTask;
        }
    }

    // A ready request only transports the answer. A pending request uses
    // the same gate for owner wake-up and close as the producer itself.
    internal readonly struct Request : ICriticalNotifyCompletion
    {
        private readonly Registration? cell;
        private readonly Advance<T>? pending;
        private readonly bool more;

        internal Request(bool more) => this.more = more;
        internal Request(Cursor<T> cursor, Advance<T> pending)
        {
            cell = cursor.registration;
            this.pending = pending;
        }

        public Request GetAwaiter() => this;
        public bool IsCompleted => pending is null || pending.IsCompleted;
        public void OnCompleted(Action next) => pending!.OnCompleted(next);
        public void UnsafeOnCompleted(Action next) => pending!.UnsafeOnCompleted(next);

        public bool GetResult()
        {
            if (pending is null) return more;
            var turn = pending.GetResult();
            if (!turn.More) return false;
            cell!.Current = turn.Item;
            return true;
        }
    }

    // Only synchronous, plain elements enter the provider ABI.
    internal IEnumerator<T> Publish() => new Published(Take());

    internal static Cursor<T> Import(IEnumerator<T> iterator)
    {
        ArgumentNullException.ThrowIfNull(iterator);
        if (iterator is Published own) return own.Detach();
        try { return new Cursor<T>(new Imported(iterator)); }
        catch { iterator.Dispose(); throw; }
    }

    private sealed class Published(Cursor<T> initial) : IEnumerator<T>
    {
        private Cursor<T> cursor = initial;
        public T Current { get; private set; }
        object System.Collections.IEnumerator.Current => Current;
        public bool MoveNext()
        {
            if (!cursor.Live) return false;
            var turn = cursor.Next();
            cursor = turn.Rest;
            Current = turn.Item;
            return turn.More;
        }

        internal Cursor<T> Detach() => cursor.Take();
        public void Reset() => throw new NotSupportedException();
        public void Dispose() => cursor.End();
    }

    // A synchronous Advance may use the CLR reader only for this request.
    // The cursor retains its registration on success, including a null item.
    internal readonly Imported? Reader => Source as Imported;

    internal sealed class Imported(IEnumerator<T> iterator) : Source<T>
    {
        private bool closed;
        private bool more;
        private T current;
        public Flow? Worker => null;
        public void Request() => more = MoveNext(out current);
        [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.AggressiveInlining)]
        internal bool Step(out T item)
        {
            if (iterator.MoveNext()) { item = iterator.Current; return true; }
            item = default;
            return false;
        }
        public bool MoveNext(out T item)
        {
            bool found = false;
            try { return found = Step(out item); }
            finally { if (!found) Close(); }
        }
        public bool Read(out T item)
        {
            item = current;
            return more;
        }
        public void Close()
        {
            if (closed) return;
            closed = true;
            iterator.Dispose();
        }
    }

    internal bool MoveNext(out T item)
    {
        bool more = false;
        try { return more = Source.MoveNext(out item); }
        finally { if (!more) Forget(); }
    }

    // True leaves a live offer for the caller's close edge. Current was
    // already consumed, even for a stop forwarded through several yields.
    internal bool Walk(Func<T, bool> consume)
    {
        if (Source is Iterator<T> producer && producer.BeginWalk(consume))
            return MoveNext(out _);
        if (Source is Imported)
        {
            bool stopped = false;
            try
            {
                while (Reader!.Step(out var item))
                    if (!consume(item)) return stopped = true;
                return false;
            }
            finally { if (!stopped) End(); }
        }
        // Started and gated producers keep their current request protocol.
        while (MoveNext(out var item)) if (!consume(item)) return true;
        return false;
    }

    internal Turn<T> Next() => MoveNext(out var item) ? new(Take(), item) : default;

    internal readonly AsyncIterator<T>? Moves => Source as AsyncIterator<T>;

    private Request RequestNext(Flow owner)
    {
        var source = Source;
        var cell = registration!;
        try
        {
            if (source is AsyncIterator<T> moves)
            {
                bool more = moves.Step(out cell.Current, out bool waiting);
                if (waiting) return new(this, new Advance<T>(owner, this, moves, moves));
                if (!more) Forget();
                return new(more);
            }

            source.Request();
            if (source.Worker is { Available: false } child)
                return new(this, new Advance<T>(owner, this, source, child));
            return new(Read(source, out cell.Current));
        }
        catch
        {
            Forget();
            throw;
        }
    }

    internal Turn<T> Receive(Source<T> source) =>
        Read(source, out var item) ? new(Take(), item) : default;

    private bool Read(Source<T> source, out T item)
    {
        bool more = false;
        try { return more = source.Read(out item); }
        finally { if (!more) Forget(); }
    }

    internal readonly void Forget() => registration!.Active = null;
}

// A published cursor has one reader. The enumerator owns the source until end, disposal or exit
// from the host. This also works for cursors nested in copied containers.
internal abstract class PublishedCursor<T, Policy, P>
    where T : struct where Policy : struct, ReleaseItem<T>
{
    private readonly int owner = Environment.CurrentManagedThreadId;
    protected Source<T>? source;
    private readonly Func<T, P> convert;
    private bool claimed;
    public P Current { get; private set; } = default!;

    private readonly Policy policy;
    protected PublishedCursor(Source<T> input, Func<T, P> convert, Policy policy)
    {
        this.policy = policy;
        this.convert = convert;
        source = input;
    }

    protected void Check()
    {
        if (Environment.CurrentManagedThreadId != owner)
        {
            throw new InvalidOperationException("Use the sequence on its host thread");
        }
    }

    protected void Claim()
    {
        Check();
        if (claimed || source == null) throw new InvalidOperationException("Sequence already consumed");
        claimed = true;
    }

    protected bool Accept(bool more, T item)
    {
        if (!more) { Close(); return false; }
        try { Current = convert(item); }
        finally { policy.Release(ref item); }
        return true;
    }

    protected virtual void Close()
    {
        var active = source;
        if (active == null) return;
        source = null;
        Current = default!;
        active.Close();
    }
}

internal sealed class PublishedValues<T, Policy, P>(Source<T> input, Func<T, P> convert, Policy policy = default)
    : PublishedCursor<T, Policy, P>(input, convert, policy), IEnumerable<P>, IEnumerator<P>
    where T : struct where Policy : struct, ReleaseItem<T>
{
    public IEnumerator<P> GetEnumerator() { Claim(); return this; }
    System.Collections.IEnumerator System.Collections.IEnumerable.GetEnumerator() => GetEnumerator();
    object? System.Collections.IEnumerator.Current => Current;
    public void Reset() => throw new NotSupportedException();
    public void Dispose() { if (source != null) { Check(); Close(); } }

    public bool MoveNext()
    {
        Check();
        if (source == null) return false;
        try { return Accept(source.MoveNext(out var item), item); }
        catch { Close(); throw; }
    }
}

internal sealed class PublishedAsyncValues<T, Policy, P>
    : PublishedCursor<T, Policy, P>, IAsyncEnumerable<P>, IAsyncEnumerator<P>
    where T : struct where Policy : struct, ReleaseItem<T>
{
    private readonly Root root;
    private CancellationToken token;
    private CancellationTokenRegistration cancellation;
    private TaskCompletionSource<bool>? pending;
    private bool polling;

    internal PublishedAsyncValues(Source<T> input, Func<T, P> convert, Action<Root, bool> admit, Policy policy = default) : base(input, convert, policy)
    {
        root = new Root(Poll, End);
        // Project owns the source until the view is successfully constructed.
        source = null;
        root.Start(admit, true);
        source = input;
    }

    public IAsyncEnumerator<P> GetAsyncEnumerator(CancellationToken token = default)
    {
        Claim();
        this.token = token;
        return this;
    }

    public ValueTask<bool> MoveNextAsync()
    {
        Check();
        if (pending != null) { throw new InvalidOperationException("Overlapping advance"); }
        if (source == null) { return new(false); }
        try
        {
            token.ThrowIfCancellationRequested();
            source.Request();
            var flow = source.Worker;
            if (flow == null || flow.Available) { return new(Read()); }
            var promise = pending = new TaskCompletionSource<bool>();
            if (token.CanBeCanceled)
            {
                cancellation = token.UnsafeRegister(static state => ((Wake)state!).Post(), root.Wake);
            }
            root.Wake.Post();
            return new(promise.Task);
        }
        catch (Exception error)
        {
            Close();
            return ValueTask.FromException<bool>(error);
        }
    }

    private bool Read()
    {
        token.ThrowIfCancellationRequested();
        return Accept(source!.Read(out var item), item);
    }

    private bool? Poll(Wake wake)
    {
        Check();
        var promise = pending;
        if (promise == null) { return source == null; }
        if (!token.IsCancellationRequested)
        {
            bool? ready = source!.Worker!.Poll(wake);
            if (ready != true) { return ready; }
        }
        pending = null;
        cancellation.Unregister();
        polling = true;
        try
        {
            try { promise.SetResult(Read()); }
            catch (Exception error)
            {
                try { base.Close(); }
                catch (Exception failure) { promise.SetException(failure); return true; }
                if (error is OperationCanceledException) { promise.SetCanceled(token); }
                else { promise.SetException(error); }
            }
            return source == null;
        }
        finally { polling = false; }
    }

    private void End()
    {
        var promise = pending;
        pending = null;
        cancellation.Unregister();
        try { base.Close(); }
        finally { promise?.TrySetResult(false); }
    }

    protected override void Close()
    {
        if (polling) { End(); }
        else { root.Stop(); }
    }

    public ValueTask DisposeAsync()
    {
        if (source != null) { Check(); Close(); }
        return default;
    }
}
