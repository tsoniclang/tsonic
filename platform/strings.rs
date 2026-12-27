#![allow(non_snake_case)]
use tsonic_runtime::{Text, list};

pub fn validLabel(text: &Text) -> bool {
    !text.is_empty()
}
pub fn unitLength(text: &Text) -> u32 {
    list::count(text.len())
}

pub fn scalarAt(text: &Text, offset: u32) -> Option<u32> {
    text.get(offset as usize..)?.chars().next().map(u32::from)
}

pub fn sliceUnits(text: &Text, start: u32, end: u32) -> Option<Text> {
    text.get(start as usize..end as usize).map(Text::from)
}

pub fn startsAt(text: &Text, start: u32, expected: &Text) -> bool {
    text.get(start as usize..)
        .is_some_and(|tail| tail.starts_with(expected.as_str()))
}

pub fn findUnits(text: &Text, part: &Text, start: u32) -> Option<u32> {
    let base = start as usize;
    let index = text.get(base..)?.find(part.as_str())?;
    Some(list::count(base + index))
}

pub fn lastUnits(text: &Text, part: &Text) -> Option<u32> {
    text.rfind(part.as_str()).map(list::count)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offsets_are_bytes_on_native_hosts() {
        let text = Text::literal("A😀B");
        assert_eq!(scalarAt(&text, 1), Some(0x1f600));
        assert!(sliceUnits(&text, 1, 3).is_none());
        assert_eq!(findUnits(&text, &Text::literal("B"), 1), Some(5));
        assert!(startsAt(&text, 5, &Text::literal("B")));
        assert_eq!(lastUnits(&text, &Text::literal("")), Some(6));
    }
}
