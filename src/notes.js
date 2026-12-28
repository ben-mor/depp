// Tags in a game's note: one line per tag added at the end, tags cut out
// again with the line they leave empty. Used by the autopilot's order and stop
// tags and by plan-repair's tags.

// Puts `line` on a new line at the end of the note.
export function appendLine(note, line) {
  const text = note || '';
  if (text === '') return line;
  return text.endsWith('\n') ? text + line : `${text}\n${line}`;
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A pattern for one exact tag, not matching a longer tag that starts the same.
export const exactTag = (tag) => new RegExp(`${escape(tag)}(?![\\d-])`, 'g');

// Cuts every match of `pattern` (a global RegExp) out of the note, with the
// space before it; a line left empty goes too. With `replacement` the match is
// replaced by it instead, and its line stays.
export function cutTags(note, pattern, replacement = '') {
  const withSpace = new RegExp(` ?(?:${pattern.source})`, 'g');
  const kept = [];
  for (const line of (note || '').split('\n')) {
    if (!new RegExp(pattern.source).test(line)) {
      kept.push(line);
      continue;
    }
    const changed = replacement ? line.replace(pattern, replacement) : line.replace(withSpace, '');
    if (changed.trim() !== '') kept.push(changed);
  }
  return kept.join('\n');
}
