#![forbid(unsafe_code)]

use crate::{Failure, Position, Text, fault, list, pattern_search, pattern_steps, position};
use std::ops::Range;
use std::sync::Arc;

#[derive(Clone, Debug)]
pub struct RegExp(Arc<[i32]>);

#[derive(Clone, Debug)]
pub struct Match {
    source: Text,
    pattern: RegExp,
    ranges: Vec<Option<Range<usize>>>,
}

impl RegExp {
    // Only the shared reader may validate the source. This constructor is
    // used by generated literal initializers after the target capability check.
    pub fn literal(source: &'static str, lines: bool, dot_all: bool, fold: bool) -> Self {
        Self::from_checked(source, lines, dot_all, fold)
    }

    pub(crate) fn from_checked(source: &str, lines: bool, dot_all: bool, fold: bool) -> Self {
        Self(pattern_steps::compile(source, lines, dot_all, fold).into())
    }

    fn name(&self, name: &str) -> Option<usize> {
        let mut i = *self.0.last()? as usize;
        while i + 1 < self.0.len() {
            let group = self.0[i] as usize;
            let length = self.0[i + 1] as usize;
            i += 2;
            if self.0[i..i + length]
                .iter()
                .copied()
                .eq(name.bytes().map(i32::from))
            {
                return Some(group);
            }
            i += length;
        }
        None
    }

    pub(crate) fn find(&self, text: &Text, byte: usize) -> Option<Match> {
        let ranges = pattern_search::search(&self.0, text, byte)?;
        Some(Match {
            source: text.clone(),
            pattern: self.clone(),
            ranges,
        })
    }
}

impl Match {
    pub(crate) fn span(&self) -> Range<usize> {
        self.ranges[0].clone().unwrap()
    }

    fn capture(&self, id: usize, site: &'static str) -> Result<Option<Range<usize>>, Failure> {
        self.ranges
            .get(id)
            .cloned()
            .ok_or_else(|| fault::missinggroup(site))
    }

    fn named(&self, name: &Text, site: &'static str) -> Result<Option<Range<usize>>, Failure> {
        let id = self
            .pattern
            .name(name)
            .ok_or_else(|| fault::missinggroup(site))?;
        self.capture(id, site)
    }
}

pub fn test(pattern: &RegExp, text: &Text) -> bool {
    pattern_search::search(&pattern.0, text, 0).is_some()
}
pub fn search(pattern: &RegExp, text: &Text) -> Option<Match> {
    pattern.find(text, 0)
}
pub fn search_from(
    pattern: &RegExp,
    text: &Text,
    from: &Position,
    site: &'static str,
) -> Result<Option<Match>, Failure> {
    Ok(pattern.find(text, position::checked(text, from, site)?))
}
pub fn text(found: &Match) -> Text {
    Text::from(&found.source[found.span()])
}
pub fn start(found: &Match) -> Position {
    position::position(&found.source, found.span().start)
}
pub fn end(found: &Match) -> Position {
    position::position(&found.source, found.span().end)
}

macro_rules! accessor {
    ($by_id:ident,$by_name:ident,$ty:ty,$make:expr) => {
        pub fn $by_id(
            found: &Match,
            index: u32,
            site: &'static str,
        ) -> Result<Option<$ty>, Failure> {
            Ok(found
                .capture(index as usize, site)?
                .map(|range| ($make)(&found.source, range)))
        }

        pub fn $by_name(
            found: &Match,
            name: &Text,
            site: &'static str,
        ) -> Result<Option<$ty>, Failure> {
            Ok(found
                .named(name, site)?
                .map(|range| ($make)(&found.source, range)))
        }
    };
}
accessor!(group, named, Text, |s: &Text, r: Range<usize>| Text::from(
    &s[r]
));
accessor!(
    group_start,
    named_start,
    Position,
    |s: &Text, r: Range<usize>| position::position(s, r.start)
);
accessor!(
    group_end,
    named_end,
    Position,
    |s: &Text, r: Range<usize>| position::position(s, r.end)
);

pub(crate) fn after(text: &str, range: &Range<usize>) -> Option<usize> {
    if range.is_empty() {
        Some(range.end + text[range.end..].chars().next()?.len_utf8())
    } else {
        Some(range.end)
    }
}

pub fn rewrite(
    text: &Text,
    pattern: &RegExp,
    all: bool,
    mut by: impl FnMut(&Match) -> Result<Text, Failure>,
) -> Result<Text, Failure> {
    let mut output = Text::literal("");
    let mut tail = 0;
    let mut cursor = 0;
    while let Some(found) = pattern.find(text, cursor) {
        let range = found.span();
        output.extend(&text[tail..range.start]);
        output.extend(&by(&found)?);
        tail = range.end;
        if !all {
            break;
        }
        let Some(next) = after(text, &range) else {
            break;
        };
        cursor = next;
    }
    output.extend(&text[tail..]);
    Ok(output)
}

pub fn replace(text: &Text, pattern: &RegExp, by: &Text) -> Text {
    rewrite(text, pattern, false, |_| Ok(by.clone())).unwrap()
}
pub fn replace_all(text: &Text, pattern: &RegExp, by: &Text) -> Text {
    rewrite(text, pattern, true, |_| Ok(by.clone())).unwrap()
}

pub fn split(text: &Text, pattern: &RegExp) -> Vec<Text> {
    let mut output = Vec::new();
    if text.is_empty() && test(pattern, text) {
        return output;
    }
    let mut tail = 0;
    let mut cursor = 0;
    while cursor < text.len() {
        let Some(found) = pattern.find(text, cursor) else {
            break;
        };
        let range = found.span();
        if range.start == text.len() {
            break;
        }
        if range.end != tail {
            list::add(&mut output, Text::from(&text[tail..range.start]));
            tail = range.end;
        }
        cursor = after(text, &range).unwrap();
    }
    list::add(&mut output, Text::from(&text[tail..]));
    output
}

#[cfg(test)]
mod tests {
    use super::*;
    fn re(s: &'static str) -> RegExp {
        RegExp::literal(s, false, false, false)
    }
    fn source(s: &'static str) -> Text {
        Text::literal(s)
    }

    #[test]
    fn progress_by_character_and_literal_replacement() {
        let value = source("😀");
        let empty = re("(?:)");
        assert_eq!(replace_all(&value, &empty, &source("$")), source("$😀$"));
        assert_eq!(split(&value, &empty), vec![value]);
        assert!(split(&source(""), &empty).is_empty());
        assert_eq!(split(&source(""), &re("x")), vec![source("")]);
    }

    #[test]
    fn named_lookbehind_and_missing_groups() {
        let m = search(&re("(?<=(?<lead>a))b(c)?"), &source("ab")).unwrap();
        assert_eq!(text(&m), source("b"));
        assert_eq!(named(&m, &source("lead"), "x").unwrap(), Some(source("a")));
        assert_eq!(group(&m, 2, "x").unwrap(), None);
        assert!(group(&m, 3, "x").is_err());
    }

    #[test]
    fn unicode_sets_and_case_insensitive_backreferences() {
        let folded = |s| RegExp::literal(s, false, false, true);
        assert!(test(&folded(r"^(k)\1$"), &source("kK")));
        assert!(test(&folded(r"^\b\w\b$"), &source("ſ")));
        assert!(!test(&folded(r"^\W$"), &source("K")));
        assert!(test(&folded(r"^\P{Lowercase_Letter}$"), &source("a")));
        assert!(test(&re(r"^\p{Script=Greek}+$"), &source("αβ")));
        assert!(test(&re(r"^[\p{L}\d]+$"), &source("ह7")));
    }

    #[test]
    fn backtracking() {
        for (pat, input, expected) in [
            ("a|ab", "ab", "a"),
            ("a*?b", "aaab", "aaab"),
            ("a{2,4}?", "aaaa", "aa"),
            (r"(a|b)\1", "abb", "bb"),
            (r"(?<x>a)\k<x>", "aa", "aa"),
            ("a(?!b)", "aba", "a"),
            ("(?<=ab)c", "abc", "c"),
            ("[a-z]+", "123abc5", "abc"),
            (r"\b\d+\b", " 12 ", "12"),
            (r"\u{1F600}+", "😀😀", "😀😀"),
        ] {
            assert_eq!(
                text(&search(&re(pat), &source(input)).unwrap()),
                source(expected)
            );
        }
        assert!(!test(&re("abc"), &source("ab")));
        let m = search(&re("(a(b)?)+"), &source("aba")).unwrap();
        assert_eq!(group(&m, 2, "x").unwrap(), None);
    }
}
