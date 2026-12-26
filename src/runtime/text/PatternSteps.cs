#nullable enable
using System;
using System.Collections.Generic;
using System.Numerics;

namespace Tsonic.Generated;

internal sealed partial class PatternProgram
{
    private sealed record FinishGroup(int Index, uint Start) : Node;
    private sealed record Check(int Depth, uint Start, bool Negative) : Node;
    private sealed record Again(Repeat Rule, BigInteger Done, uint Start) : Node;
    private sealed record Frame(Node Action, bool Back, Frame? Next);
    private readonly record struct Choice(Frame? Next, uint At, int Mark);
    private readonly record struct Change(int Index, Extent? Old);

    private sealed class Machine(PatternProgram program, Text text)
    {
        private readonly Stack<Choice> choices = new();
        private readonly Stack<Change> changes = new();
        private readonly Extent?[] captures = new Extent?[program.groups + 1];
        private Frame? next;
        private uint at;

        private void Save(int index, Extent? value)
        {
            if (choices.Count != 0) changes.Push(new(index, captures[index]));
            captures[index] = value;
        }

        private void Push(Node action, bool back) => next = new(action, back, next);

        private bool Retry()
        {
            if (!choices.TryPop(out var choice)) return false;
            next = choice.Next;
            at = choice.At;
            while (changes.Count > choice.Mark)
            {
                var change = changes.Pop();
                captures[change.Index] = change.Old;
            }
            return true;
        }

        internal Result? Run(uint first)
        {
            at = first;
            Array.Clear(captures);
            Push(program.root, false);
            while (next is Frame frame)
            {
                next = frame.Next;
                if (!Step(frame.Action, frame.Back) && !Retry())
                {
                    changes.Clear();
                    next = null;
                    return null;
                }
            }
            captures[0] = new(first, at);
            return new Result(captures, program.names);
        }

        private bool Step(Node node, bool back)
        {
            switch (node)
            {
                case Letter letter:
                    return Move(ref at, back, out uint code) && letter.Includes(code);
                case Reference reference:
                    int index = reference.Name is string name ? program.names[name] : reference.Index;
                    return captures[index] is not Extent range || Same(range, back);
                case Edge edge: return Boundary(edge.Kind);
                case Series series:
                    var items = series.Items;
                    for (int i = 0; i < items.Length; i++)
                        Push(items[back ? i : items.Length - 1 - i], back);
                    break;
                case Alternatives either:
                    for (int i = either.Choices.Length - 1; i > 0; i--)
                        choices.Push(new(new Frame(either.Choices[i], back, next), at, changes.Count));
                    Push(either.Choices[0], back);
                    break;
                case Capture group:
                    Push(new FinishGroup(group.Index, at), back);
                    Push(group.Body, back);
                    break;
                case FinishGroup finish:
                    Save(finish.Index, back ? new Extent(at, finish.Start) : new Extent(finish.Start, at));
                    break;
                case Assertion test:
                    int depth = choices.Count;
                    if (test.Negative) choices.Push(new(next, at, changes.Count));
                    Push(new Check(depth, at, test.Negative), back);
                    Push(test.Body, test.Back);
                    break;
                case Check check:
                    while (choices.Count > check.Depth) choices.Pop();
                    at = check.Start;
                    return !check.Negative;
                case Repeat rule:
                    Schedule(rule, 0, back);
                    break;
                case Again again:
                    if (again.Start == at && again.Done >= again.Rule.Min) return false;
                    Schedule(again.Rule, again.Done + 1, back);
                    break;
                case Clear clear:
                    for (int i = clear.Rule.First; i < clear.Rule.First + clear.Rule.Count; i++)
                        if (captures[i].HasValue) Save(i, null);
                    break;
                default: throw new InvalidOperationException();
            }
            return true;
        }

        private sealed record Clear(Repeat Rule) : Node;

        private void Schedule(Repeat rule, BigInteger done, bool back)
        {
            if (done == rule.Max) return;
            Frame? stop = next;
            Push(new Again(rule, done, at), back);
            Push(rule.Body, back);
            if (rule.Count != 0) Push(new Clear(rule), back);
            if (done < rule.Min) return;
            if (!rule.Greedy) (next, stop) = (stop, next);
            choices.Push(new(stop, at, changes.Count));
        }

        private bool Move(ref uint pos, bool back, out uint code)
        {
            code = 0;
            if (back ? pos == 0 : pos == Text.Units(text)) return false;
            if (back) pos = Text.Before(text, pos);
            code = Text.CodeAt(text, pos);
            if (!back) pos += Text.Width(code);
            return true;
        }

        private bool Same(Extent range, bool back)
        {
            uint pos = back ? range.Last : range.First;
            while (pos != (back ? range.First : range.Last))
            {
                if (!Move(ref pos, back, out uint a) || !Move(ref at, back, out uint b)) return false;
                if (a != b && !(program.fold && PatternSets.Canonical(a) == PatternSets.Canonical(b))) return false;
            }
            return true;
        }

        private bool Boundary(char kind)
        {
            uint left = at, right = at;
            bool before = Move(ref left, true, out uint a), after = Move(ref right, false, out uint b);
            if (kind == '^') return !before || program.lines && PatternSets.Line(a);
            if (kind == '$') return !after || program.lines && PatternSets.Line(b);
            bool first = before && PatternSets.Word(a, program.fold);
            bool last = after && PatternSets.Word(b, program.fold);
            return (first != last) == (kind == 'b');
        }
    }
}
