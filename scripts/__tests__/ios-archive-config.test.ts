// @vitest-environment node
import { expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

it('requires a distinct Release token for device archives and keeps tokens out of logs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'archive-check-'));
  try {
    const scripts = join(dir, 'Scripts');
    const config = join(dir, '.config/where-kindergarten');
    mkdirSync(scripts);
    mkdirSync(config, { recursive: true });
    const plistBuddy = join(dir, 'plist-buddy');
    writeFileSync(plistBuddy, [
      '#!/bin/sh', 'case "$2" in', '"Print :MIXPANEL_TOKEN") cat "$3";;',
      '"Set :MIXPANEL_TOKEN "*) echo "$2" | cut -d" " -f3 > "$3";;', '*) exit 1;;', 'esac',
    ].join('\n'), { mode: 0o700 });
    const script = join(scripts, 'inject.sh');
    const original = readFileSync('ios/WhereKindergartenNative/Scripts/inject_kakao_keys.sh', 'utf8');
    writeFileSync(script, original.replace('/usr/libexec/PlistBuddy', plistBuddy));
    function run(value: string, platform = 'iphoneos', configuration = 'Release') {
      writeFileSync(join(dir, 'token'), value);
      const result = spawnSync('sh', [script], { encoding: 'utf8', env: {
        NODE_ENV: 'test', PATH: process.env.PATH, TARGET_BUILD_DIR: dir, INFOPLIST_PATH: 'token', ACTION: 'install',
        HOME: dir, PLATFORM_NAME: platform, CONFIGURATION: configuration, WK_MIXPANEL_TOKEN_DEBUG: 'debugFixture',
      } });
      expect(result.stdout + result.stderr).not.toMatch(/debugFixture|releaseFixture/);
      return result.status;
    }
    expect(run('')).toBe(1);
    expect(run('$(UNRESOLVED)')).toBe(1);
    expect(run('debugFixture')).toBe(1);
    expect(run('', 'iphonesimulator')).toBe(0);
    expect(run('', 'iphoneos', 'Debug')).toBe(0);
    expect(run('releaseFixture')).toBe(0);
    writeFileSync(join(config, 'KakaoKeys.local.xcconfig'), 'WK_MIXPANEL_TOKEN_RELEASE = releaseFixture\n');
    expect(run('')).toBe(0);
    expect(readFileSync(join(dir, 'token'), 'utf8').trim()).toBe('releaseFixture');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
