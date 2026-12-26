use crate::{Text, list};
use std::cmp::Ordering;

pub fn is_empty(value: &Text) -> bool { value.is_empty() }
pub fn byte_count(value: &Text) -> u32 { list::count(value.len()) }
pub fn character_count(value: &Text) -> u32 { list::count(value.chars().count()) }

pub fn compare(a: &Text, b: &Text) -> i32 {
    match a.cmp(b) {
        Ordering::Less => -1,
        Ordering::Equal => 0,
        Ordering::Greater => 1,
    }
}

pub fn contains(text: &Text, needle: &Text) -> bool { text.contains(needle.as_str()) }
pub fn starts_with(text: &Text, needle: &Text) -> bool { text.starts_with(needle.as_str()) }
pub fn ends_with(text: &Text, needle: &Text) -> bool { text.ends_with(needle.as_str()) }
pub fn bytes(text: &Text) -> Vec<u8> {
    byte_count(text);
    text.as_bytes().to_vec()
}
pub fn from_bytes(value: &[u8]) -> Option<Text> { str::from_utf8(value).ok().map(Text::from) }
pub fn from_code(code: u32) -> Option<Text> {
    let ch = char::from_u32(code)?;
    Some(Text::from(&*ch.encode_utf8(&mut [0; 4])))
}

// Only core character iteration supplies these offsets, one scalar at a time.
pub fn code_at(text: &Text, at: u32) -> u32 {
    text[at as usize..].chars().next().expect("character iteration before end") as u32
}
pub fn width(code: u32) -> u32 {
    char::from_u32(code).expect("character iteration yields scalars").len_utf8() as u32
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
        assert_eq!(byte_count(&text), 4);
        assert_eq!(character_count(&text), 1);
        assert_eq!(width(code_at(&text, 0)), 4);
        assert_eq!(from_bytes(&bytes(&text)), Some(text));
    }
}
