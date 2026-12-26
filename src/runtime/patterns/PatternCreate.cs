#nullable enable
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Numerics;
using System.Text;

namespace Tsonic.Generated;

internal sealed partial class PatternProgram
{
    // The shared reader has already accepted this spelling. Only translate to matcher nodes.
    private sealed class Builder(string source, bool fold, bool dotAll)
    {
        internal int Groups;
        internal readonly Dictionary<string, int> Names = new(StringComparer.Ordinal);
        private int at;
        private char Current => at == source.Length ? '\0' : source[at];
        private bool Eat(char c)
        {
            if (Current != c) return false;
            at++;
            return true;
        }

        internal Node Expression()
        {
            var choices = new List<Node>();
            do
            {
                var items = new List<Node>();
                while (at < source.Length && Current is not ('|' or ')'))
                {
                    int first = Groups + 1;
                    var atom = Atom();
                    items.Add(Quantify(atom, first));
                }
                choices.Add(items.Count == 1 ? items[0] : new Series(items.ToArray()));
            } while (Eat('|'));
            return choices.Count == 1 ? choices[0] : new Alternatives(choices.ToArray());
        }

        private BigInteger Number()
        {
            int start = at;
            while (char.IsAsciiDigit(Current)) at++;
            return BigInteger.Parse(source.AsSpan(start, at - start), CultureInfo.InvariantCulture);
        }

        private Node Quantify(Node atom, int first)
        {
            BigInteger min = 0;
            BigInteger? max = null;
            if (Eat('+')) min = 1;
            else if (Eat('?')) max = 1;
            else if (Eat('{'))
            {
                min = Number();
                if (!Eat(',')) max = min;
                else if (Current != '}') max = Number();
                at++;
            }
            else if (!Eat('*')) return atom;
            return new Repeat(atom, min, max, !Eat('?'), first, Groups + 1 - first);
        }

        private Node Atom()
        {
            if (Current is '^' or '$') return new Edge(source[at++]);
            if (Eat('.')) return new Letter(c => dotAll || !PatternSets.Line(c));
            if (Eat('(')) return Group();
            if (Eat('[')) return Set();
            if (Current == '\\')
            {
                char c = source[at + 1];
                if (c is 'b' or 'B') { at += 2; return new Edge(c); }
                if (c == 'k') { at += 3; return new Reference(0, Name()); }
                if (c is >= '1' and <= '9') { at++; return new Reference((int)Number(), null); }
            }
            return new Letter(Member().Test);
        }

        private Node Group()
        {
            bool capture = true, assertion = false, back = false, negative = false;
            if (Eat('?'))
            {
                capture = false;
                if (!Eat(':'))
                {
                    back = Eat('<');
                    if (back && Current is not ('=' or '!'))
                    {
                        Names.Add(Name(), Groups + 1);
                        capture = true;
                    }
                    else
                    {
                        assertion = true;
                        negative = source[at++] == '!';
                    }
                }
            }
            int index = capture ? ++Groups : 0;
            var body = Expression();
            at++;
            if (assertion) return new Assertion(negative, back, body);
            return capture ? new Capture(index, body) : body;
        }

        private string Name()
        {
            var name = new StringBuilder();
            while (!Eat('>')) name.Append(char.ConvertFromUtf32((int)Scalar()));
            return name.ToString();
        }

        private Node Set()
        {
            bool inverted = Eat('^');
            var predicates = new List<Func<uint, bool>>();
            while (!Eat(']'))
            {
                var member = Member();
                if (Current == '-' && source[at + 1] != ']')
                {
                    at++;
                    uint low = member.Code, high = Scalar();
                    predicates.Add(Closure(c => low <= c && c <= high));
                }
                else predicates.Add(member.Test);
            }
            return new Letter(c =>
            {
                foreach (var includes in predicates) if (includes(c)) return !inverted;
                return inverted;
            });
        }

        private Func<uint, bool> Closure(Func<uint, bool> test) =>
            fold ? c => PatternSets.Any(c, test) : test;

        private (uint Code, Func<uint, bool> Test) Member()
        {
            if (Current == '\\')
            {
                char kind = source[at + 1];
                at += 2;
                switch (kind)
                {
                    case 'w': case 'W': return (0, c => PatternSets.Word(c, fold) == (kind == 'w'));
                    case 's': case 'S': return (0, c => PatternSets.Space(c) == (kind == 's'));
                    case 'd': case 'D': return (0, c => (c is >= '0' and <= '9') == (kind == 'd'));
                    case 'p': case 'P':
                        int start = ++at;
                        at = source.IndexOf('}', at);
                        string property = source[start..at++];
                        return (0, Closure(PatternSets.Property(property, kind == 'P')));
                }
                at -= 2;
            }
            uint code = Scalar();
            uint expected = fold ? PatternSets.Canonical(code) : code;
            return (code, c => (fold ? PatternSets.Canonical(c) : c) == expected);
        }

        private uint Hex(int length)
        {
            uint n = uint.Parse(source.AsSpan(at, length), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
            at += length;
            return n;
        }

        private uint Scalar()
        {
            if (!Eat('\\'))
            {
                uint code = (uint)char.ConvertToUtf32(source, at);
                at += (int)Text.Width(code);
                return code;
            }
            char c = source[at++];
            if (c != 'u') return c switch
            {
                'b' => 8, 'f' => 12, 'n' => 10, 'r' => 13, 't' => 9, 'v' => 11,
                '0' => 0, 'c' => (uint)source[at++] % 32, 'x' => Hex(2), _ => c
            };
            if (Eat('{'))
            {
                uint code = Hex(source.IndexOf('}', at) - at);
                at++;
                return code;
            }
            uint high = Hex(4);
            if (high is < 0xd800 or > 0xdbff || source.Length - at < 6 ||
                source[at] != '\\' || source[at + 1] != 'u' ||
                !uint.TryParse(source.AsSpan(at + 2, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out uint low) ||
                low is < 0xdc00 or > 0xdfff) return high;
            at += 6;
            return 0x10000 + ((high - 0xd800) << 10) + (low - 0xdc00);
        }
    }
}
