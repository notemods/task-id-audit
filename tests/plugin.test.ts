import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from 'obsidian-test-mocks/obsidian';
import TaskIdAuditPlugin, { reportText } from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { bindPro, isPro, resetPro, SPONSORS } from '../src/pro';
import { audit } from '../src/audit';
import manifest from '../manifest.json';
afterEach(() => resetPro());
const make = () => new TaskIdAuditPlugin(App.createConfigured__({ files: { 'a.md': '- [ ] A 🆔 a' } }) as never, manifest as never);
describe('plugin and Pro', () => {
 it('loads defaults from the vault', async () => { const p = make(); await p.loadSettings(); expect(p.settings).toEqual(DEFAULT_SETTINGS); });
 it('repairs invalid settings', () => { expect(normalizeSettings({ profiles: 1, reports: [null, {}] })).toEqual(DEFAULT_SETTINGS); });
 it('uses the reference sponsorship terms', () => { expect(SPONSORS).toMatchObject({ clientId: 'Ov23lic5UPGPZqhBlBGg', minMonthlyUsd: 5, oneTimeUsd: 15, oneTimeMonths: 0 }); });
 it('blocks profile and report storage without Pro', async () => { const p = make(); const save = vi.spyOn(p, 'saveData'); expect(await p.saveProfile('Work', 'Projects')).toBe(false); expect(await p.saveReport('Work', audit([]))).toBe(false); expect(save).not.toHaveBeenCalled(); });
 it('saves profiles and bounded reports with Pro', async () => {
  bindPro({ isPro: () => true, onChange: () => () => undefined } as never);
  const p = make(); p.settings = { profiles: [], reports: [] }; vi.spyOn(p, 'saveData').mockResolvedValue(undefined);
  expect(isPro()).toBe(true); expect(await p.saveProfile('Work', 'Projects/')).toBe(true);
  expect(p.settings.profiles).toEqual([{ name: 'Work', folder: 'Projects' }]);
  for (let n = 0; n < 7; n++) await p.saveReport(String(n), audit([]));
  expect(p.settings.reports).toHaveLength(5); expect(p.settings.reports[0]!.name).toBe('6');
 });
 it('reads notes without modifying them', async () => { const p = make(); const before = await p.app.vault.cachedRead(p.app.vault.getMarkdownFiles()[0]!); expect(await p.scan()).toEqual(await p.scan()); expect(await p.app.vault.cachedRead(p.app.vault.getMarkdownFiles()[0]!)).toBe(before); });
 it('keeps source locations in stored report text', () => { expect(reportText(audit([{ path: 'a.md', text: '- [ ] A ⛔ gone' }]))).toContain('a.md:1'); });
 it('guards reportText, saveProfile, saveReport, and openSource against invalid inputs', async () => {
  expect(reportText(null as unknown as ReturnType<typeof audit>)).toBe('');
  expect(reportText({ folder: '', files: Number.NaN, tasks: Number.NaN, complete: true, issues: [], skipped: [] })).toContain('0 files indexed; 0 tasks; 0 groups');
  bindPro({ isPro: () => true, onChange: () => () => undefined } as never);
  const p = make();
  vi.spyOn(p, 'saveData').mockResolvedValue(undefined);
  expect(await p.saveProfile(null as unknown as string, 'Projects')).toBe(false);
  expect(await p.saveReport(null as unknown as string, null as unknown as ReturnType<typeof audit>)).toBe(false);
  await expect(p.openSource(null as unknown as { path: string; line: number })).resolves.toBeUndefined();
  await expect(p.openSource({ path: 'a.md', line: Number.NaN })).resolves.toBeUndefined();
 });
 it('normalizes Windows profile folders and drops whitespace-only profile names', () => {
  expect(normalizeSettings({ profiles: [{ name: '   ', folder: 'a' }, { name: ' Work ', folder: 'Work\\Sub\\' }], reports: [] })).toEqual({
   profiles: [{ name: 'Work', folder: 'Work/Sub' }],
   reports: [],
  });
 });
 it('survives throwing modal close during onunload and resets state', () => {
  bindPro({ isPro: () => true, onChange: () => () => undefined } as never);
  const p = make();
  p.modal = { close: () => { throw new Error('boom'); } } as never;
  p.openSnapshot('Snap', 'Body');
  expect(() => p.onunload()).not.toThrow();
  expect(p.modal).toBeNull();
  expect(p.pro).toBeNull();
  expect(isPro()).toBe(false);
 });
});
