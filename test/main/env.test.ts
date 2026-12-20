import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadApiKey, parseEnvKey } from '../../src/main/env';

describe('parseEnvKey', () => {
  it('reads a plain value', () => expect(parseEnvKey('PRESAGE_API_KEY=abc123')).toBe('abc123'));
  it('strips quotes and spaces, handles CRLF', () =>
    expect(parseEnvKey('OTHER=1\r\n  PRESAGE_API_KEY = "abc 123" \r\n')).toBe('abc 123'));
  it('returns null when missing or empty', () => {
    expect(parseEnvKey('OTHER=1')).toBeNull();
    expect(parseEnvKey('PRESAGE_API_KEY=')).toBeNull();
  });
});

describe('loadApiKey', () => {
  it('forgets the key from the environment once read', () => {
    const env: NodeJS.ProcessEnv = { PRESAGE_API_KEY: 'k'.repeat(40) };
    expect(loadApiKey('missing.env', env)).toBe('k'.repeat(40));
    expect(env.PRESAGE_API_KEY).toBeUndefined();
  });
  it('prefers the environment variable', () =>
    expect(loadApiKey('does-not-exist.env', { PRESAGE_API_KEY: ' fromenv ' })).toBe('fromenv'));
  it('reads the file when the variable is absent', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qos-'));
    const file = path.join(dir, '.env');
    fs.writeFileSync(file, 'PRESAGE_API_KEY=fromfile\n');
    expect(loadApiKey(file, {})).toBe('fromfile');
    fs.rmSync(dir, { recursive: true });
  });
  it('returns null when the file is missing', () => expect(loadApiKey('does-not-exist.env', {})).toBeNull());
});
