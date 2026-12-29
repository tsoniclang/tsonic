#nullable enable
using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Tsonic.Runtime;

internal class Producer<T, Policy> : Execution<Unit, PlainItems<Unit>>, Source<T>
    where T : struct where Policy : struct, ReleaseItem<T>
{
    private readonly Park park;
    private bool offered;
    private T item;
    public Flow Worker => this;
    internal override bool Available => offered || Ready;

    private readonly Policy policy;
    internal Producer(Policy policy = default)
    {
        this.policy = policy;
        park = new Park(this);
    }

    internal Cursor<T> Start(Task<Unit> body)
    {
        SetBody(body);
        return new(this);
    }

    internal Park Open() => park;
    internal Park Offer(T value)
    {
        item = value;
        offered = true;
        return park;
    }

    public void Request()
    {
        if (Current != park || offered) throw new InvalidOperationException("Overlapping advance");
        park.Resume();
    }

    public bool Read(out T result)
    {
        result = item;
        item = default;
        if (!offered) { Finish(); return false; }
        offered = false;
        return true;
    }

    void Source<T>.Close() => Close();

    internal sealed class Park : Gate
    {
        private readonly Producer<T, Policy> producer;
        internal Park(Producer<T, Policy> producer) : base(producer) => this.producer = producer;
        public Park GetAwaiter() => this;
        public bool IsCompleted => false;

        public void GetResult()
        {
            if (!closing) return;
            if (producer.offered)
            {
                producer.offered = false;
                var unread = producer.item;
                producer.item = default;
                try { producer.policy.Release(ref unread); }
                catch (Fault error) { throw new Closed(error); }
            }
            throw new Closed();
        }
    }
}

// The CLR owns the iterator state. Only a wait in the generated body
// can keep a move pending. That wait is registered on this Flow.
internal abstract class AsyncIterator<T> : Flow, Source<T> where T : struct
{
    private IAsyncEnumerator<T>? iterator;
    private ValueTask<bool> move;
    private bool reading;
    public Flow Worker => this;
    internal override bool Ready => !reading || move.IsCompleted;
    protected abstract IAsyncEnumerator<T> Produce();
    internal Cursor<T> Start() => new(this);

    private ValueTask<bool> BeginMove()
    {
        if (reading) throw new InvalidOperationException("Overlapping advance");
        iterator ??= Produce();
        return iterator.MoveNextAsync();
    }

    private bool Result(ValueTask<bool> next, out T item)
    {
        bool more = next.GetAwaiter().GetResult();
        item = more ? iterator!.Current : default;
        return more;
    }

    // A native request takes the answer now or leaves the one move
    // with this producer for its pending gate or close.
    internal bool Step(out T item, out bool pending)
    {
        var next = BeginMove();
        pending = !next.IsCompleted;
        if (!pending) return Result(next, out item);
        move = next;
        reading = true;
        item = default;
        return false;
    }

    public void Request()
    {
        move = BeginMove();
        reading = true;
    }

    public bool Read(out T item)
    {
        if (!reading || !move.IsCompleted) throw new InvalidOperationException("No completed move");
        reading = false;
        return Result(move, out item);
    }

    void Source<T>.Close() => Close();
    internal override void Finish() => Read(out _);

    protected virtual void CloseCurrent(IAsyncEnumerator<T> active)
    {
        var end = active.DisposeAsync();
        if (!end.IsCompleted) throw new InvalidOperationException("Suspension during close");
        end.GetAwaiter().GetResult();
    }

    protected virtual void CloseUnopened() {}

    internal override Fault? Discard(bool interrupted)
    {
        if (iterator == null)
        {
            try { CloseUnopened(); return null; }
            catch (Fault error) { return error; }
        }
        if (reading)
        {
            // If the wait was interrupted, its close has run through
            // the iterator already. Observe that move before disposal.
            try { if (!Read(out _)) return null; }
            catch (Closed close) { return close.Failure; }
            catch (Fault error) { return interrupted ? error : null; }
        }
        Interrupted = true;
        try
        {
            CloseCurrent(iterator);
            return null;
        }
        catch (Fault error) { return error; }
    }
}

internal sealed class Advance<T> : Gate where T : struct
{
    private Cursor<T> cursor;
    private readonly Source<T> source;
    private readonly Flow child;

    internal Advance(Flow owner, Cursor<T> cursor, Source<T> source, Flow child) : base(owner)
    {
        this.cursor = cursor;
        this.source = source;
        this.child = child;
    }

    public Advance<T> GetAwaiter() => this;
    public bool IsCompleted => child.Available;
    internal override Flow Child => child;

    protected override Flow TakeOutstanding()
    {
        cursor.Forget();
        return child;
    }

    public Turn<T> GetResult() => closing ? throw new Closed(failure) : cursor.Receive(source);
}
