import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const EXPERIMENTS = [
  ['cc-domcontentloaded', 'content-column.ts', "DOMContentLoaded', scheduleFullScan"],
  ['cc-load', 'content-column.ts', "addEventListener('load', scheduleFullScan"],
  ['cc-layout', 'content-column.ts', "addEventListener('te:layout'"],
  ['cc-route', 'content-column.ts', 'onRouteChanged('],
  ['cc-timeline', 'content-column.ts', 'onTimelineChanged('],
  ['mc-domcontentloaded', 'media-cap.ts', "DOMContentLoaded', reconcileMediaCap"],
  ['mc-load', 'media-cap.ts', "addEventListener('load', reconcileMediaCap"],
  ['mc-layout', 'media-cap.ts', "addEventListener('te:layout', onLayout"],
  ['mc-route', 'media-cap.ts', 'onRouteChanged(onLayout'],
  ['mc-media-load', 'media-cap.ts', "addEventListener('load', onMediaLoad, true"],
  ['mc-media-loadeddata', 'media-cap.ts', "'loadeddata'"],
  ['mc-resize', 'media-cap.ts', "addEventListener('resize', scheduleReconcile"],
  ['mc-visibility', 'media-cap.ts', "'visibilitychange'"],
  ['sb-on-dom-changed', 'sidebar.ts', 'onDomChanged('],
  ['sb-load', 'sidebar.ts', "addEventListener('load', applySidebarGap"],
  ['sb-route', 'sidebar.ts', 'onRouteChanged(applySidebarGap)'],
  ['sb-layout', 'sidebar.ts', "addEventListener('te:layout', applySidebarGap"],
  ['tw-domcontentloaded', 'timeline-width.ts', "DOMContentLoaded', scheduleLayout"],
  ['tw-load', 'timeline-width.ts', "addEventListener('load', scheduleLayout"],
  ['tw-resize', 'timeline-width.ts', "addEventListener('resize', scheduleLayout"],
  ['tw-layout', 'timeline-width.ts', "addEventListener('te:layout', scheduleLayout"],
  ['tw-route', 'timeline-width.ts', 'onRouteChanged(() => scheduleLayout())'],
  ['tw-page', 'timeline-width.ts', 'onPageKindChanged(() => applyTimelineLayout())'],
];

const run = (cmd, args) => spawnSync(cmd, args, { cwd: ROOT, shell: true, encoding: 'utf8' });

const dirty = run('git', ['status', '--porcelain']).stdout.trim();
if (dirty) {
  console.error('工作树不干净，拒绝运行（本脚本用 git checkout 还原实验补丁，会冲掉你的改动）：\n' + dirty);
  process.exit(2);
}

const results = [];
for (const [id, file, needle] of EXPERIMENTS) {
  const path = `src/features/${file}`;
  if (!existsSync(join(ROOT, path))) {
    results.push({ id, verdict: 'SKIP', detail: `文件不存在：${path}` });
    console.log(`SKIP  ${id}（文件不存在：${path}）`);
    continue;
  }
  run('git', ['checkout', '--', path]);

  const lines = readFileSync(join(ROOT, path), 'utf8').split('\n');
  const index = lines.findIndex((line) => line.includes(needle));
  const duplicated = index !== -1 && lines.slice(index + 1).some((line) => line.includes(needle));
  if (index === -1 || duplicated) {
    const detail = index === -1 ? `找不到片段：${JSON.stringify(needle)}` : `片段不唯一：${JSON.stringify(needle)}`;
    results.push({ id, verdict: 'SKIP', detail });
    console.log(`SKIP  ${id}（${detail}）`);
    continue;
  }
  lines[index] = lines[index].replace(/^(\s*)/, '$1if (false) ');
  writeFileSync(join(ROOT, path), lines.join('\n'));

  const build = run('npm', ['run', 'build']);
  if (build.status !== 0) {
    const tsError = (build.stdout + build.stderr).split('\n').find((l) => l.includes('error TS')) ?? '构建失败';
    results.push({ id, verdict: 'TSC', detail: tsError.trim() });
    console.log(`TSC   ${id}  ← ${tsError.trim()}`);
  } else {
    const verify = run('node', ['scripts/verify.mjs']);
    const out = verify.stdout.split('\n');
    const firstFail = out.find((l) => l.startsWith('FAIL')) ?? '';
    const summary = out.find((l) => l.includes('项失败') || l.includes('全部通过')) ?? '';
    results.push({
      id,
      verdict: verify.status === 0 ? 'GREEN' : 'RED',
      detail: `${summary.trim()} ${firstFail.trim()}`.trim(),
    });
    console.log(`${verify.status === 0 ? 'GREEN' : 'RED  '} ${id}  ${summary.trim()}`);
    if (firstFail) console.log(`      ${firstFail.trim()}`);
  }
  run('git', ['checkout', '--', path]);
}

const outFile = join(tmpdir(), 'twitter-enhancer-audit-result.json');
writeFileSync(outFile, JSON.stringify(results, null, 2));

const red = results.filter((r) => r.verdict === 'RED');
console.log(`\n=== 汇总：${results.length} 条订阅点，门禁覆盖 ${red.length} 条 ===`);
for (const r of results) console.log(`${r.verdict.padEnd(6)} ${r.id.padEnd(22)} ${r.detail}`);
console.log(`\n完整结果：${outFile}`);
