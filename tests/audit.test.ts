import { describe, expect, it } from 'vitest';
import vectors from './vectors/task-id-audit.json';
import { audit, cycleGroups, folderPath, inFolder, LIMITS, parseNote, type Note, type Skipped } from '../src/audit';
describe('golden acceptance vectors', () => {
 it('has at least twenty cases', () => expect(vectors.cases.length).toBeGreaterThanOrEqual(20));
 for (const c of vectors.cases) it(c.name, () => {
  const [notes, folder] = c.args as [Note[], string]; const before = JSON.stringify(notes);
  expect(audit(notes, folder)).toEqual(c.expected); expect(JSON.stringify(notes)).toBe(before); expect(audit(notes, folder)).toEqual(audit(notes, folder));
 });
});
describe('safe bounds and graph search', () => {
 it('handles a long cycle without recursion', () => { const g = new Map(Array.from({ length: 30000 }, (_, n) => [String(n), [String((n + 1) % 30000)]])); expect(cycleGroups(g)[0]).toHaveLength(30000); });
 it('does not call a size limited audit clean', () => { const r = audit([{ path: 'a.md', text: '- [ ] A 🆔 a' }], '', [], { ...LIMITS, fileChars: 1 }); expect(r.complete).toBe(false); expect(r.tasks).toBe(0); });
 it('reports task truncation and unresolved dependencies', () => { const r = audit([{ path: 'a.md', text: '- [ ] A ⛔ b\n- [ ] B 🆔 b' }], '', [], { ...LIMITS, tasks: 1 }); expect(r.complete).toBe(false); expect(r.issues[0]!.kind).toBe('unresolved'); });
 it('reports an unreadable file as incomplete', () => { const skip: Skipped = { path: 'bad.md', line: 1, reason: 'Read failed' }; expect(audit([], '', [skip]).complete).toBe(false); });
});

describe('defensive edge cases', () => {
 it('handles null, BOM, and Windows paths in folderPath and inFolder', () => {
  expect(folderPath(null as unknown as string)).toBe('');
  expect(folderPath(undefined as unknown as string)).toBe('');
  expect(folderPath('\uFEFF\\Projects\\\\Sub\\')).toBe('Projects/Sub');
  expect(inFolder('Projects\\Sub\\a.md', 'Projects\\Sub')).toBe(true);
  expect(inFolder(null as unknown as string, 'Projects')).toBe(false);
  expect(inFolder('a.md', null as unknown as string)).toBe(true);
 });
 it('normalizes BOM, CRLF, standalone CR, and Windows paths in parseNote', () => {
  expect(parseNote(null as unknown as Note)).toEqual({ tasks: [], skipped: [] });
  expect(parseNote({ path: 'a.md', text: null as unknown as string })).toEqual({ tasks: [], skipped: [] });
  const crlf = parseNote({ path: 'Projects\\a.md', text: '\uFEFF---\r\ntitle: x\r\n---\r\n- [ ] A 🆔 a\r\n- [ ] B ⛔ a' });
  expect(crlf.tasks.map((t) => [t.path, t.line, t.id, t.depends])).toEqual([
   ['Projects/a.md', 4, 'a', []],
   ['Projects/a.md', 5, null, ['a']],
  ]);
  const cr = parseNote({ path: 'b.md', text: '- [ ] First 🆔 x\r- [ ] Second ⛔ x' });
  expect(cr.tasks.map((t) => [t.line, t.id, t.depends])).toEqual([
   [1, 'x', []],
   [2, null, ['x']],
  ]);
 });
 it('guards cycleGroups and audit against invalid inputs and NaN limits', () => {
  expect(cycleGroups(null as unknown as Map<string, string[]>)).toEqual([]);
  const badGraph = new Map<string, string[]>([['a', null as unknown as string[]], ['b', ['b']]]);
  expect(cycleGroups(badGraph)).toEqual([]);
  const empty = audit(null as unknown as Note[], undefined, null as unknown as Skipped[]);
  expect(empty).toMatchObject({ folder: '', files: 0, tasks: 0, complete: true, issues: [], skipped: [] });
  const r = audit(
   [null as unknown as Note, { path: 'Work\\a.md', text: '- [ ] A 🆔 a\r- [ ] B ⛔ missing' }],
   'Work\\',
   [],
   { files: Number.NaN, chars: -1, fileChars: Number.POSITIVE_INFINITY, tasks: Number.NaN },
  );
  expect(r.complete).toBe(true);
  expect(r.tasks).toBe(2);
  expect(r.issues[0]?.kind).toBe('missing');
  expect(r.issues[0]?.sources[0]?.path).toBe('Work/a.md');
 });
});
