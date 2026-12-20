import fs from 'node:fs';

/** Finds PRESAGE_API_KEY in .env text. Never log the result. */
export function parseEnvKey(text: string): string | null {
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*PRESAGE_API_KEY\s*=\s*(.*?)\s*$/);
    if (m) {
      const value = m[1].replace(/^["']|["']$/g, '');
      return value || null;
    }
  }
  return null;
}

export function loadApiKey(envPath: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const fromEnv = env.PRESAGE_API_KEY?.trim();
  delete env.PRESAGE_API_KEY; // nothing else in the process should find it
  if (fromEnv) return fromEnv;
  try {
    return parseEnvKey(fs.readFileSync(envPath, 'utf8'));
  } catch {
    return null;
  }
}
