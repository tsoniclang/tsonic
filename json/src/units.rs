use tsonic_runtime::Text;

#[inline]
pub fn unitCount(text: &str) -> u32 { text.len() as u32 }

#[inline]
pub fn unit(text: &str, offset: u32) -> u32 {
    match text.as_bytes().get(offset as usize).copied() {
        None => 128,
        Some(b @ 0..=127) => b.into(),
        Some(128..=223) => 130,
        Some(224..=239) => 131,
        Some(_) => 136,
    }
}

pub fn part(text: &str, start: u32, end: u32) -> Text {
    Text::from(&text[start as usize..end as usize])
}

#[inline]
pub fn plainEnd(text: &str, offset: u32) -> u32 {
    let mut i = offset as usize;
    while let Some(&b) = text.as_bytes().get(i) {
        if !(32..=127).contains(&b) || matches!(b, b'"' | b'\\') {
            break;
        }
        i += 1;
    }
    i as u32
}

#[inline]
pub fn same(a: &str, first: u32, b: &str, second: u32, length: u32) -> bool {
    a[first as usize..(first + length) as usize] == b[second as usize..(second + length) as usize]
}

#[inline]
pub fn starts(text: &str, offset: u32, prefix: &str) -> bool {
    text[offset as usize..].starts_with(prefix)
}
