import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, writeFile, readFile, rm, access } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

const require = createRequire(import.meta.url);
const builderRequire = createRequire(require.resolve('app-builder-lib/package.json'));
const asar = builderRequire('@electron/asar');
const tar = builderRequire('tar');
const match = builderRequire('minimatch');
assert.equal(builderRequire('tar/package.json').version, '8.0.2');
const root = await mkdtemp(join(tmpdir(), 'pms-packaging-check-'));
try {
  const source = join(root, 'source');
  const extracted = join(root, 'extracted');
  await mkdir(source);
  await mkdir(extracted);
  await writeFile(join(source, 'safe.txt'), 'packaging compatibility');
  const archive = join(root, 'app.asar');
  await asar.createPackage(source, archive);
  assert.equal(asar.extractFile(archive, 'safe.txt').toString(), 'packaging compatibility');
  const tarFile = join(root, 'package.tar.gz');
  await pipeline(tar.c({ cwd: source, gzip: true }, ['safe.txt']), createWriteStream(tarFile));
  await tar.x({ file: tarFile, cwd: extracted });
  assert.equal(await readFile(join(extracted, 'safe.txt'), 'utf8'), 'packaging compatibility');
  for (const literal of ['!literal', 'x\\\\*', '[abc]', 'file?.txt']) {
    assert.equal(match.minimatch(literal, match.escape(literal), { platform: 'linux' }), true);
    assert.equal(match.minimatch('different', match.escape(literal), { platform: 'linux' }), false);
  }
  const installerRequire = createRequire(require.resolve('electron-winstaller/package.json'));
  const temp = installerRequire('temp');
  temp.track();
  const tempPath = temp.mkdirSync('pms-installer-security-');
  await writeFile(join(tempPath, 'valid.txt'), 'temporary packaging file');
  temp.cleanupSync();
  await assert.rejects(access(tempPath));
  console.log('ASAR, tar, minimatch escaping and installer temp cleanup compatibility passed.');
} finally {
  await rm(root, { recursive: true, force: true });
}
