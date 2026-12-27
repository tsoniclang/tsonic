#nullable enable
using System;
using System.Threading.Tasks;

namespace Tsonic.Generated;

internal class Producer<T, Policy> : Execution<Unit, PlainItems<Unit>>, Source<T>
    where T : unmanaged where Policy : struct, ReleaseItem<T>
{
    private readonly Park park;
    private bool offered;
    private T item;
    public Flow Worker => this;
    internal override bool Available => offered || Ready;

    internal Producer() => park = new Park(this);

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
        park.Resume(false);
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
        protected override void Register() {}

        public void GetResult()
        {
            if (!closing) return;
            if (producer.offered)
            {
                producer.offered = false;
                try { Policy.End(ref producer.item); }
                catch (Fault error) { throw new Closed(error); }
            }
            throw new Closed();
        }
    }
}

internal sealed class Advance<T> : Gate where T : unmanaged
{
    private Cursor<T> cursor;
    private readonly Source<T> source;
    internal override Flow Child { get; }

    internal Advance(Flow owner, Cursor<T> cursor, Source<T> source) : base(owner)
    {
        this.cursor = cursor;
        this.source = source;
        Child = source.Worker ?? throw new InvalidOperationException();
    }

    public Advance<T> GetAwaiter() => this;
    public bool IsCompleted => Child.Available;
    protected override void Register() => Child.Listen(Signal);

    public Turn<T> GetResult()
    {
        if (!closing) return cursor.Receive(source);
        Child.Recipient = null;
        cursor.Forget();
        throw new Closed(Child.Discard(ClosingChild));
    }
}
