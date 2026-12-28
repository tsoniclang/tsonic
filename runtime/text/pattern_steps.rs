#![forbid(unsafe_code)]

// Translation of an already checked pattern. Grammar diagnostics belong to
// the shared reader. All jump distances are relative to their own word.
pub(crate) const END: i32 = -1;
pub(crate) const DOT: i32 = -2;
pub(crate) const RANGE: i32 = -3;
pub(crate) const FORK: i32 = -4;
pub(crate) const JUMP: i32 = -5;
pub(crate) const SAVE: i32 = -6;
pub(crate) const HEAD: i32 = -7;
pub(crate) const TAIL: i32 = -8;
pub(crate) const BOUNDARY: i32 = -9;
pub(crate) const REFERENCE: i32 = -10;
pub(crate) const RESET: i32 = -11;
pub(crate) const REPEAT: i32 = -12;
pub(crate) const AGAIN: i32 = -13;
pub(crate) const LOOK: i32 = -14;
pub(crate) const ACCEPT: i32 = -15;
pub(crate) const DIGIT: i32 = -16;
pub(crate) const WORD: i32 = -18;
pub(crate) const SPACE: i32 = -20;

#[derive(Debug)]
enum Atom {
    Words(Vec<i32>),
    Group(i32, Vec<Vec<Term>>),
    Assertion(bool, bool, Vec<Vec<Term>>),
    Name(String),
}

#[derive(Debug)]
struct Term {
    atom: Atom,
    first: i32,
    last: i32,
    repeat: Option<(u64, u64, bool)>,
}

struct Reader {
    text: Vec<char>,
    at: usize,
    groups: i32,
    names: Vec<(String, i32)>,
}

impl Reader {
    fn peek(&self) -> Option<char> {
        self.text.get(self.at).copied()
    }
    fn next(&mut self) -> char {
        let c = self.text[self.at];
        self.at += 1;
        c
    }
    fn take(&mut self, c: char) -> bool {
        if self.peek() != Some(c) {
            return false;
        }
        self.at += 1;
        true
    }

    fn number(&mut self) -> u64 {
        let mut n = 0u64;
        while let Some(d) = self.peek().and_then(|c| c.to_digit(10)) {
            self.at += 1;
            n = n.saturating_mul(10).saturating_add(d as u64);
        }
        n
    }

    fn hex(&mut self, count: usize) -> i32 {
        (0..count).fold(0, |n, _| n * 16 + self.next().to_digit(16).unwrap() as i32)
    }

    fn unicode(&mut self) -> i32 {
        if self.take('{') {
            let mut n = 0;
            while !self.take('}') {
                n = n * 16 + self.hex(1);
            }
            return n;
        }
        let high = self.hex(4);
        // Only two adjacent fixed-width escapes can form a pair.
        // A lone high surrogate never matches a scalar. Leave the next
        // escape for its own atom when it is not a low surrogate.
        if (0xd800..=0xdbff).contains(&high) {
            let start = self.at;
            if self.take('\\') && self.take('u') && self.peek() != Some('{') {
                let low = self.hex(4);
                if (0xdc00..=0xdfff).contains(&low) {
                    return 0x10000 + ((high - 0xd800) << 10) + (low - 0xdc00);
                }
            }
            self.at = start;
        }
        high
    }

    fn property(&mut self, negative: bool) -> i32 {
        assert!(self.take('{'));
        let mut name = String::new();
        while !self.take('}') {
            name.push(self.next());
        }
        let (kind, value) = match name.split_once('=') {
            Some(("Script" | "sc", value)) => (2, value),
            Some(("Script_Extensions" | "scx", value)) => (3, value),
            Some((_, value)) => (0, value),
            None => (0, name.as_str()),
        };
        let properties = crate::unicode::PROPERTIES;
        let find = |k| {
            let key = format!("{k}{value}");
            properties
                .binary_search_by_key(&key.as_str(), |pair| pair.0)
                .ok()
        };
        let index = find(kind)
            .or_else(|| find(1))
            .expect("checked Unicode property");
        -100 - 2 * properties[index].1 as i32 - negative as i32
    }

    fn scalar(&mut self) -> i32 {
        if !self.take('\\') {
            return self.next() as i32;
        }
        match self.next() {
            'x' => self.hex(2),
            'u' => self.unicode(),
            'd' => DIGIT,
            'D' => DIGIT - 1,
            's' => SPACE,
            'S' => SPACE - 1,
            'w' => WORD,
            'W' => WORD - 1,
            '0' => 0,
            'b' => 8,
            'f' => 12,
            'n' => 10,
            'r' => 13,
            't' => 9,
            'v' => 11,
            'c' => self.next() as i32 % 32,
            'p' => self.property(false),
            'P' => self.property(true),
            c => c as i32,
        }
    }

    fn name(&mut self) -> String {
        let mut text = String::new();
        while !self.take('>') {
            text.push(char::from_u32(self.scalar() as u32).unwrap());
        }
        text
    }

    fn class(&mut self) -> Atom {
        let mut code = vec![RANGE, 0, self.take('^') as i32];
        while !self.take(']') {
            let a = self.scalar();
            let b = if self.peek() == Some('-') && self.text.get(self.at + 1) != Some(&']') {
                self.at += 1;
                self.scalar()
            } else {
                a
            };
            code.extend([a, b]);
        }
        code[1] = i32::try_from(code.len()).unwrap() - 1;
        Atom::Words(code)
    }

    fn group(&mut self) -> Atom {
        let special = self.take('?');
        let named = special && self.take('<');
        let atom = if special && matches!(self.peek(), Some('=' | '!')) {
            let positive = self.next() == '=';
            Atom::Assertion(positive, named, self.alternatives())
        } else if special && !named {
            assert!(self.take(':'));
            Atom::Group(0, self.alternatives())
        } else {
            self.groups += 1;
            let id = self.groups;
            if named {
                let name = self.name();
                self.names.push((name, id));
            }
            Atom::Group(id, self.alternatives())
        };
        assert!(self.take(')'));
        atom
    }

    fn atom(&mut self) -> Atom {
        if self.take('(') {
            return self.group();
        }
        if self.take('[') {
            return self.class();
        }
        if self.take('^') {
            return Atom::Words(vec![HEAD]);
        }
        if self.take('$') {
            return Atom::Words(vec![TAIL]);
        }
        if self.take('.') {
            return Atom::Words(vec![DOT]);
        }
        if self.take('\\') {
            match self.peek().unwrap() {
                'b' | 'B' => return Atom::Words(vec![BOUNDARY, (self.next() == 'b') as i32]),
                '1'..='9' => return Atom::Words(vec![REFERENCE, self.number() as i32]),
                'k' => {
                    self.at += 2;
                    return Atom::Name(self.name());
                }
                _ => self.at -= 1,
            }
        }
        let c = self.scalar();
        if c < 0 {
            Atom::Words(vec![RANGE, 4, 0, c, c])
        } else {
            Atom::Words(vec![c])
        }
    }

    fn quantifier(&mut self) -> Option<(u64, u64, bool)> {
        let (low, high) = if self.take('*') {
            (0, u64::MAX)
        } else if self.take('+') {
            (1, u64::MAX)
        } else if self.take('?') {
            (0, 1)
        } else if self.take('{') {
            let low = self.number();
            let high = if !self.take(',') {
                low
            } else if self.peek() == Some('}') {
                u64::MAX
            } else {
                self.number()
            };
            assert!(self.take('}'));
            (low, high)
        } else {
            return None;
        };
        Some((low, high, !self.take('?')))
    }

    fn alternatives(&mut self) -> Vec<Vec<Term>> {
        let mut choices = Vec::new();
        loop {
            let mut terms = Vec::new();
            while !matches!(self.peek(), None | Some(')' | '|')) {
                let first = self.groups + 1;
                let atom = self.atom();
                let repeat = self.quantifier();
                terms.push(Term {
                    first,
                    last: self.groups,
                    atom,
                    repeat,
                });
            }
            choices.push(terms);
            if !self.take('|') {
                return choices;
            }
        }
    }
}

struct Table {
    words: Vec<i32>,
    names: Vec<(String, i32)>,
    slots: i32,
}

impl Table {
    fn patch(&mut self, index: usize) {
        self.words[index] = i32::try_from(self.words.len() - index).unwrap();
    }

    fn emit(&mut self, alternatives: &[Vec<Term>], reverse: bool) {
        let mut ends = Vec::new();
        for (i, branch) in alternatives.iter().enumerate() {
            let more = i + 1 != alternatives.len();
            let fork = self.words.len() + 1;
            if more {
                self.words.extend([FORK, 0]);
            }
            for j in 0..branch.len() {
                self.term(
                    &branch[if reverse { branch.len() - 1 - j } else { j }],
                    reverse,
                );
            }
            if more {
                ends.push(self.words.len() + 1);
                self.words.extend([JUMP, 0]);
                self.patch(fork);
            }
        }
        for end in ends {
            self.patch(end);
        }
    }

    fn term(&mut self, term: &Term, reverse: bool) {
        let Some((min, max, greedy)) = term.repeat else {
            return self.atom(&term.atom, reverse);
        };
        let slot = self.slots;
        self.slots += 2;
        self.words.extend([RESET, slot]);
        let start = self.words.len();
        self.words.extend([
            REPEAT,
            0,
            slot,
            min as i32,
            (min >> 32) as i32,
            max as i32,
            (max >> 32) as i32,
            greedy as i32,
            term.first,
            term.last,
        ]);
        self.atom(&term.atom, reverse);
        let back = i32::try_from(self.words.len() + 1 - start).unwrap();
        self.words.extend([AGAIN, -back]);
        self.patch(start + 1);
    }

    fn atom(&mut self, atom: &Atom, reverse: bool) {
        match atom {
            Atom::Words(code) => self.words.extend_from_slice(code),
            Atom::Name(name) => {
                let id = self.names.iter().find(|(n, _)| n == name).unwrap().1;
                self.words.extend([REFERENCE, id]);
            }
            Atom::Group(id, alts) => {
                if *id != 0 {
                    self.words.extend([SAVE, 2 * id + reverse as i32]);
                }
                self.emit(alts, reverse);
                if *id != 0 {
                    self.words.extend([SAVE, 2 * id + (!reverse) as i32]);
                }
            }
            Atom::Assertion(positive, behind, alts) => {
                let offset = self.words.len() + 1;
                self.words
                    .extend([LOOK, 0, *positive as i32, *behind as i32]);
                self.emit(alts, *behind);
                self.words.push(ACCEPT);
                self.patch(offset);
            }
        }
    }
}

pub(crate) fn compile(source: &str, lines: bool, dot_all: bool, fold: bool) -> Vec<i32> {
    let mut reader = Reader {
        text: source.chars().collect(),
        at: 0,
        groups: 0,
        names: Vec::new(),
    };
    let alts = reader.alternatives();
    let mut table = Table {
        words: vec![
            reader.groups,
            0,
            lines as i32,
            dot_all as i32 | (fold as i32) << 1,
        ],
        names: reader.names,
        slots: 2 * reader.groups + 2,
    };
    table.emit(&alts, false);
    table.words.push(END);
    table.words[1] = table.slots;
    let names = table.words.len() as i32;
    for (name, id) in table.names {
        table.words.extend([id, name.len() as i32]);
        table.words.extend(name.bytes().map(i32::from));
    }
    table.words.push(names);
    table.words
}
