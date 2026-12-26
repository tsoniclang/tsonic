use crate::pattern_steps::*;
use std::ops::Range;

const NONE: usize = usize::MAX;

fn line(c: char) -> bool {
    matches!(c, '\r' | '\n' | '\u{2028}' | '\u{2029}')
}
fn word(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '_'
}
fn equivalents(c: char) -> &'static [u32] {
    let table = crate::unicode::FOLDINGS;
    table
        .binary_search_by_key(&(c as u32), |row| row.0)
        .map_or(&[], |id| table[id].1)
}

fn same(a: char, b: char) -> bool {
    a == b || equivalents(a).contains(&(b as u32))
}

fn word_char(c: char, fold: bool) -> bool {
    word(c)
        || (fold
            && equivalents(c)
                .iter()
                .any(|&v| v < 128 && word(v as u8 as char)))
}

fn class(c: char, a: i32, b: i32, fold: bool) -> bool {
    if a == WORD || a == WORD - 1 {
        return word_char(c, fold) == (a == WORD);
    }
    member(c, a, b)
        || (fold
            && equivalents(c)
                .iter()
                .any(|&v| member(char::from_u32(v).unwrap(), a, b)))
}

fn member(c: char, a: i32, b: i32) -> bool {
    if a <= -100 {
        let key = (-a - 100) as usize;
        let (first, n) = crate::unicode::PROPERTY_SETS[key / 2];
        let ranges = &crate::unicode::PROPERTY_RANGES[first..first + n];
        let index = ranges.partition_point(|pair| pair.1 < c as u32);
        return ranges.get(index).is_some_and(|pair| pair.0 <= c as u32) != (key & 1 != 0);
    }
    if a >= 0 {
        return (a..=b).contains(&(c as i32));
    }
    let invert = a & 1 != 0;
    let yes = match a + invert as i32 {
        DIGIT => c.is_ascii_digit(),
        SPACE => matches!(c, '\u{0009}'..='\u{000d}' | ' ' | '\u{00a0}' | '\u{1680}' |
            '\u{2000}'..='\u{200a}' | '\u{2028}' | '\u{2029}' | '\u{202f}' |
            '\u{205f}' | '\u{3000}' | '\u{feff}'),
        _ => unreachable!(),
    };
    yes != invert
}

#[derive(Clone, Copy)]
struct Cursor {
    pc: usize,
    byte: usize,
    reverse: bool,
    force: bool,
}

enum Entry {
    Restore(usize, usize),
    Fork(Cursor),
    Assertion(Cursor, bool, Option<usize>),
}

struct Machine<'a> {
    code: &'a [i32],
    text: &'a str,
    slots: Vec<usize>,
    stack: Vec<Entry>,
    assertion: Option<usize>,
    at: Cursor,
}

fn distance(code: &[i32], i: usize) -> usize {
    i.wrapping_add_signed(code[i] as isize)
}
fn count(code: &[i32], i: usize) -> usize {
    code[i] as u32 as usize | ((code[i + 1] as u32 as usize) << 32)
}

impl Machine<'_> {
    fn put(&mut self, i: usize, value: usize) {
        if self.slots[i] != value {
            self.stack.push(Entry::Restore(i, self.slots[i]));
            self.slots[i] = value;
        }
    }

    fn retry(&mut self) -> bool {
        while let Some(entry) = self.stack.pop() {
            match entry {
                Entry::Restore(i, old) => self.slots[i] = old,
                Entry::Fork(at) => {
                    self.at = at;
                    return true;
                }
                Entry::Assertion(at, positive, outer) => {
                    self.assertion = outer;
                    self.at = at;
                    if !positive {
                        return true;
                    }
                }
            }
        }
        false
    }

    fn accept(&mut self) -> bool {
        let mark = self.assertion.unwrap();
        let Entry::Assertion(at, positive, outer) = self.stack[mark] else {
            unreachable!()
        };
        self.assertion = outer;
        self.at = at;
        // Assertions are atomic. A successful positive assertion retains
        // the captures, but only their undo records can escape the assertion.
        let mut keep = mark;
        for i in mark + 1..self.stack.len() {
            if let Entry::Restore(index, value) = self.stack[i] {
                if positive {
                    self.stack[keep] = Entry::Restore(index, value);
                    keep += 1;
                }
            }
        }
        if !positive {
            for entry in self.stack[mark + 1..].iter().rev() {
                if let Entry::Restore(i, old) = *entry {
                    self.slots[i] = old;
                }
            }
        }
        self.stack.truncate(keep);
        positive
    }

    fn repeat(&mut self, pc: usize) -> bool {
        let after = distance(self.code, pc + 1);
        let slot = self.code[pc + 2] as usize;
        let n = self.slots[slot];
        if n == count(self.code, pc + 5) {
            self.at.pc = after;
            return true;
        }
        if n >= count(self.code, pc + 3) && !self.at.force {
            if self.code[pc + 7] == 0 {
                self.stack.push(Entry::Fork(Cursor {
                    pc,
                    force: true,
                    ..self.at
                }));
                self.at.pc = after;
                return true;
            }
            self.stack.push(Entry::Fork(Cursor {
                pc: after,
                ..self.at
            }));
        }
        self.at.force = false;
        self.put(slot + 1, self.at.byte);
        for group in self.code[pc + 8]..=self.code[pc + 9] {
            self.put(group as usize * 2, NONE);
            self.put(group as usize * 2 + 1, NONE);
        }
        self.at.pc = pc + 10;
        true
    }

    fn fold(&self) -> bool {
        self.code[3] & 2 != 0
    }

    fn reference(&mut self, group: usize) -> bool {
        let start = self.slots[group * 2];
        let end = self.slots[group * 2 + 1];
        if start == NONE || end == NONE {
            return true;
        }
        let value = &self.text[start..end];
        let byte = self.at.byte;
        if self.fold() {
            let mut expected = value.chars();
            let mut input = if self.at.reverse {
                self.text[..byte].chars()
            } else {
                self.text[byte..].chars()
            };
            while let Some(want) = if self.at.reverse {
                expected.next_back()
            } else {
                expected.next()
            } {
                let Some(c) = (if self.at.reverse {
                    input.next_back()
                } else {
                    input.next()
                }) else {
                    return false;
                };
                if !same(c, want) {
                    return false;
                }
                if self.at.reverse {
                    self.at.byte -= c.len_utf8();
                } else {
                    self.at.byte += c.len_utf8();
                }
            }
            return true;
        }
        if self.at.reverse {
            if !self.text[..byte].ends_with(value) {
                return false;
            }
            self.at.byte -= value.len();
        } else {
            if !self.text[byte..].starts_with(value) {
                return false;
            }
            self.at.byte += value.len();
        }
        true
    }

    fn consume(&mut self, pc: usize) -> bool {
        let source = self.text;
        let c = if self.at.reverse {
            source[..self.at.byte].chars().next_back()
        } else {
            source[self.at.byte..].chars().next()
        };
        let Some(c) = c else { return false };
        let ok = match self.code[pc] {
            DOT => self.code[3] & 1 != 0 || !line(c),
            RANGE => {
                let next = distance(self.code, pc + 1);
                self.at.pc = next;
                let yes = self.code[pc + 3..next]
                    .chunks_exact(2)
                    .any(|pair| class(c, pair[0], pair[1], self.fold()));
                yes != (self.code[pc + 2] != 0)
            }
            n => n == c as i32 || self.fold() && equivalents(c).contains(&(n as u32)),
        };
        if ok {
            if self.at.reverse {
                self.at.byte -= c.len_utf8();
            } else {
                self.at.byte += c.len_utf8();
            }
        }
        ok
    }

    fn step(&mut self) -> bool {
        let pc = self.at.pc;
        let pos = self.at.byte;
        self.at.pc += 1;
        match self.code[pc] {
            HEAD => {
                return pos == 0
                    || self.code[2] != 0 && self.text[..pos].chars().next_back().is_some_and(line);
            }
            TAIL => {
                return pos == self.text.len()
                    || self.code[2] != 0 && self.text[pos..].chars().next().is_some_and(line);
            }
            BOUNDARY => {
                self.at.pc += 1;
                let different = self.text[..pos]
                    .chars()
                    .next_back()
                    .is_some_and(|c| word_char(c, self.fold()))
                    != self.text[pos..]
                        .chars()
                        .next()
                        .is_some_and(|c| word_char(c, self.fold()));
                return different == (self.code[pc + 1] != 0);
            }
            FORK => {
                self.stack.push(Entry::Fork(Cursor {
                    pc: distance(self.code, pc + 1),
                    ..self.at
                }));
                self.at.pc += 1;
            }
            JUMP => self.at.pc = distance(self.code, pc + 1),
            SAVE | RESET => {
                self.put(
                    self.code[pc + 1] as usize,
                    if self.code[pc] == RESET { 0 } else { pos },
                );
                self.at.pc += 1;
            }
            REFERENCE => {
                self.at.pc += 1;
                return self.reference(self.code[pc + 1] as usize);
            }
            REPEAT => return self.repeat(pc),
            AGAIN => {
                let start = distance(self.code, pc + 1);
                let slot = self.code[start + 2] as usize;
                let n = self.slots[slot];
                if self.slots[slot + 1] == pos && n >= count(self.code, start + 3) {
                    return false;
                }
                self.put(slot, n + 1);
                self.at.pc = start;
            }
            LOOK => {
                let resume = Cursor {
                    pc: distance(self.code, pc + 1),
                    ..self.at
                };
                let outer = self.assertion.replace(self.stack.len());
                self.stack
                    .push(Entry::Assertion(resume, self.code[pc + 2] != 0, outer));
                self.at.pc += 3;
                self.at.reverse = self.code[pc + 3] != 0;
            }
            ACCEPT => return self.accept(),
            _ => return self.consume(pc),
        }
        true
    }
}

pub(crate) fn search(code: &[i32], text: &str, from: usize) -> Option<Vec<Option<Range<usize>>>> {
    let mut at = Cursor {
        pc: 4,
        byte: from,
        reverse: false,
        force: false,
    };
    let mut vm = Machine {
        code,
        text,
        slots: vec![NONE; code[1] as usize],
        stack: Vec::new(),
        assertion: None,
        at,
    };
    loop {
        if code[4] >= 0 && !vm.fold() {
            let first = char::from_u32(code[4] as u32)?;
            at.byte += text[at.byte..].find(first)?;
        }
        vm.at = at;
        let found = loop {
            if code[vm.at.pc] == END {
                break true;
            }
            if !vm.step() && !vm.retry() {
                break false;
            }
        };
        if found {
            vm.slots[0] = at.byte;
            vm.slots[1] = vm.at.byte;
            return Some(
                vm.slots[..2 * (code[0] as usize + 1)]
                    .chunks_exact(2)
                    .map(|pair| (pair[0] != NONE && pair[1] != NONE).then_some(pair[0]..pair[1]))
                    .collect(),
            );
        }
        at.byte += text[at.byte..].chars().next()?.len_utf8();
    }
}
