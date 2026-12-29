#![forbid(unsafe_code)]

use crate::{Text, list};
use std::cmp::Ordering;

#[inline]
pub fn compare(a: &Text, b: &Text) -> i32 {
    match a.cmp(b) {
        Ordering::Less => -1,
        Ordering::Equal => 0,
        Ordering::Greater => 1,
    }
}

pub fn bytes(text: &Text) -> Vec<u8> {
    list::count(text.len());
    text.as_bytes().to_vec()
}
pub fn from_bytes(value: &[u8]) -> Option<Text> { str::from_utf8(value).ok().map(Text::from) }
#[inline]
pub fn from_code(code: u32) -> Option<Text> {
    let ch = char::from_u32(code)?;
    Some(Text::from(&*ch.encode_utf8(&mut [0; 4])))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encoding_does_not_replace_invalid_scalars() {
        assert_eq!(from_bytes(&[0xed, 0xa0, 0x80]), None);
        assert_eq!(from_bytes(&[0xf0, 0x9f]), None);
        assert_eq!(from_code(0xdfff), None);
        let text = from_code(0x1f600).unwrap();
        assert_eq!(list::count(text.len()), 4);
        assert_eq!(list::count(text.chars().count()), 1);
        assert_eq!(text.chars().map(u32::from).collect::<Vec<_>>(), [0x1f600]);
        assert_eq!(from_bytes(&bytes(&text)), Some(text));
    }
}

use crate::unicode::{CASED, IGNORED, LOWER, LOWER_GROUPS, UPPER, UPPER_GROUPS};

fn blank(c: char) -> bool {
    matches!(c as u32, 9..=13 | 0x20 | 0x85 | 0xa0 | 0x1680 | 0x2000..=0x200a
        | 0x2028 | 0x2029 | 0x202f | 0x205f | 0x3000)
}

pub fn trim(text: &Text) -> Text {
    let tail = text.trim_start_matches(blank);
    let first = text.len() - tail.len();
    text.part(first..first + tail.trim_end_matches(blank).len())
}

fn contains_scalar(rows: &[(u32, u32)], code: u32) -> bool {
    let limit = rows.partition_point(|row| row.0 <= code);
    if limit == 0 { return false; }
    let (start, count) = rows[limit - 1];
    code - start < count
}

fn append_code(out: &mut String, code: u32) {
    out.push(char::from_u32(code).unwrap());
}

fn change(out: &mut String, code: u32, rows: &[(u32, u32, u32, i32)], groups: &[(u32, [u32; 3])]) {
    if let Ok(i) = groups.binary_search_by_key(&code, |row| row.0) {
        for part in groups[i].1 {
            if part != 0 { append_code(out, part); }
        }
        return;
    }
    let limit = rows.partition_point(|row| row.0 <= code);
    if limit != 0 {
        let (start, count, step, delta) = rows[limit - 1];
        let distance = code - start;
        if distance.is_multiple_of(step) && distance / step < count {
            append_code(out, code.checked_add_signed(delta).unwrap());
            return;
        }
    }
    append_code(out, code);
}

pub fn upper(text: &Text) -> Text {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() { change(&mut out, c as u32, UPPER, UPPER_GROUPS); }
    Text::from(out)
}

pub fn lower(text: &Text) -> Text {
    let mut out = String::with_capacity(text.len());
    let mut after_cased = false;
    let mut chars = text.chars();
    while let Some(c) = chars.next() {
        if c == 'Σ' && after_cased {
            let next = chars.clone().find(|&letter| !contains_scalar(IGNORED, letter as u32));
            out.push_str(if next.is_some_and(|x| contains_scalar(CASED, x as u32)) { "σ" } else { "ς" });
        } else {
            change(&mut out, c as u32, LOWER, LOWER_GROUPS);
        }
        if !contains_scalar(IGNORED, c as u32) { after_cased = contains_scalar(CASED, c as u32); }
    }
    Text::from(out)
}

#[test]
fn contextual_and_expanding_case() {
    assert_eq!(upper(&Text::literal("straße ﬃ")).as_str(), "STRASSE FFI");
    assert_eq!(lower(&Text::literal("Σ ΟΣ ΟΣ'Α Ο'Σ İ")).as_str(), "σ ος οσ'α ο'ς i\u{307}");
    assert_eq!(trim(&Text::literal("\u{85}\u{feff} \u{3000}")).as_str(), "\u{feff}");
}

#[inline]
pub fn extend(suffix: impl std::borrow::Borrow<Text>, target: &mut Text) {
    target.extend(suffix.borrow().as_str());
}

#[test]
fn suffix_can_share_the_old_allocation() {
    let mut value = Text::from("λ");
    extend(value.clone(), &mut value);
    assert_eq!(value.as_str(), "λλ");
    let piece = Text::literal("δ");
    extend(&piece, &mut value);
    assert_eq!(value.as_str(), "λλδ");
    assert_eq!(piece.as_str(), "δ");
}
