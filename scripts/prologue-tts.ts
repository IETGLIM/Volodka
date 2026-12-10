import { Buffer } from 'node:buffer';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import {
  PROLOGUE_NARRATION_CUES,
  type PrologueNarrationCueId,
} from '../src/engine/audio/prologueNarration';

const VOICES = ['turgenev', 'dostoevsky', 'vekhi'] as const;
type Voice = (typeof VOICES)[number];

const AUDITION_LINES = [
  {
    id: 'city',
    transcript: 'В этом городе утро наступает не по часам. Его приносит дождь — вместе с тем, что ночь не успела смыть.',
  },
  {
    id: 'signal',
    transcript: 'И вдруг — короткий сигнал. Пакет без адреса, без маршрута, без права на существование.',
  },
] as const;

const ROOT = process.cwd();
const BASE_URL = (process.env.VOICY_BASE_URL ?? 'http://127.0.0.1:8080/v1').replace(/\/+$/, '');
const API_KEY = process.env.VOICY_API_KEY;
const MODEL = process.env.VOICY_MODEL ?? 'tts-1';

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function readArg(name: string): string | undefined {
  const exact = process.argv.indexOf(name);
  if (exact >= 0) return process.argv[exact + 1];
  const pair = process.argv.find((arg) => arg.startsWith(name + '='));
  return pair?.slice(name.length + 1);
}

function assertVoice(value: string | undefined): Voice {
  if (!value || !VOICES.includes(value as Voice)) {
    throw new Error('Choose one voice: ' + VOICES.join(', ') + ' (use --voice <name>).');
  }
  return value as Voice;
}

function authHeaders(): Record<string, string> {
  return API_KEY ? { Authorization: 'Bearer ' + API_KEY } : {};
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function assertMp3(bytes: Buffer, label: string): void {
  const hasId3 = bytes.length >= 3 && bytes.subarray(0, 3).toString('ascii') === 'ID3';
  const hasFrameSync = bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  if (bytes.length < 1024 || (!hasId3 && !hasFrameSync)) {
    throw new Error(label + ' is not a valid MP3 payload (' + bytes.length + ' bytes).');
  }
}

async function ensureVoicyOnline(): Promise<void> {
  const localHost = new URL(BASE_URL).hostname;
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(localHost)) {
    throw new Error('VOICY_BASE_URL must point to localhost. Volodka never sends narration text to remote TTS services.');
  }
  const healthUrl = BASE_URL.endsWith('/v1')
    ? BASE_URL.slice(0, -3) + '/health'
    : BASE_URL + '/health';
  let response: Response;
  try {
    response = await fetch(healthUrl);
  } catch {
    throw new Error(
      'Voicy is not reachable at ' + healthUrl + '. Run scripts/setup-voicy.ps1 and start its local server first.',
    );
  }
  if (!response.ok) {
    throw new Error('Voicy health check failed: HTTP ' + response.status + ' at ' + healthUrl + '.');
  }
  const health = await response.text();
  console.log('Voicy local server: ' + health.slice(0, 500));
}

async function synthesize(text: string, voice: Voice): Promise<Buffer> {
  const response = await fetch(BASE_URL + '/audio/speech', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({
      model: MODEL,
      input: text,
      voice,
      response_format: 'mp3',
      language: 'ru',
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error('Voicy synthesis failed (HTTP ' + response.status + '): ' + detail.slice(0, 1200));
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  assertMp3(bytes, 'Voicy response for voice ' + voice);
  return bytes;
}

async function writePlayer(
  directory: string,
  title: string,
  clips: Array<{ file: string; label: string; transcript: string }>,
): Promise<void> {
  const sections = clips.map((clip) => [
    '<section>',
    '<h2>' + escapeHtml(clip.label) + '</h2>',
    '<p>' + escapeHtml(clip.transcript) + '</p>',
    '<audio controls preload="none" src="./' + encodeURIComponent(clip.file) + '"></audio>',
    '</section>',
  ].join('\n')).join('\n');

  const html = [
    '<!doctype html>',
    '<html lang="ru"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>' + escapeHtml(title) + '</title>',
    '<style>body{max-width:860px;margin:40px auto;padding:0 20px;font:16px/1.5 system-ui,sans-serif;background:#111;color:#eee}section{border-top:1px solid #444;padding:18px 0}h2{font-size:18px}p{color:#bbb}audio{width:100%}</style>',
    '</head><body><h1>' + escapeHtml(title) + '</h1>',
    sections,
    '</body></html>',
  ].join('\n');
  await writeFile(join(directory, 'index.html'), html, 'utf8');
}

async function runAudition(): Promise<void> {
  const outputDir = resolve(ROOT, 'artifacts/prologue-voice-audition');
  await mkdir(outputDir, { recursive: true });
  await ensureVoicyOnline();

  const clips: Array<{ file: string; label: string; transcript: string }> = [];
  for (const voice of VOICES) {
    for (const line of AUDITION_LINES) {
      const file = voice + '-' + line.id + '.mp3';
      const destination = join(outputDir, file);
      const bytes = await synthesize(line.transcript, voice);
      await writeFile(destination, bytes);
      console.log('Created ' + destination + ' (' + bytes.length + ' bytes)');
      clips.push({ file, label: voice + ' — ' + line.id, transcript: line.transcript });
    }
  }

  await writePlayer(outputDir, 'Volodka — narrator voice audition', clips);
  console.log('Open ' + join(outputDir, 'index.html') + ' and compare the three voices.');
}

async function runGenerate(voice: Voice): Promise<void> {
  const outputDir = resolve(ROOT, 'artifacts/prologue-narration', voice);
  const manifestPath = join(outputDir, 'manifest.json');
  await mkdir(outputDir, { recursive: true });
  await ensureVoicyOnline();

  const entries = Object.entries(PROLOGUE_NARRATION_CUES) as Array<
    [PrologueNarrationCueId, (typeof PROLOGUE_NARRATION_CUES)[PrologueNarrationCueId]]
  >;
  type ClipManifest = { cueId: string; file: string; transcript: string; bytes: number };
  let previousClips = new Map<string, ClipManifest>();

  if (hasFlag('--resume')) {
    const previousText = await readFile(manifestPath, 'utf8').catch(() => {
      throw new Error('Cannot resume: no staging manifest exists yet. Start a fresh generation without --resume.');
    });
    const previous = JSON.parse(previousText) as {
      voice?: string;
      model?: string;
      clips?: ClipManifest[];
    };
    if (previous.voice !== voice || previous.model !== MODEL || !Array.isArray(previous.clips)) {
      throw new Error('Cannot resume: the saved package uses a different voice, model or manifest format.');
    }
    previousClips = new Map(previous.clips.map((clip) => [clip.cueId, clip]));
  }

  const manifest: {
    voice: Voice;
    model: string;
    generatedAt: string;
    clips: ClipManifest[];
  } = {
    voice,
    model: MODEL,
    generatedAt: new Date().toISOString(),
    clips: [],
  };

  for (const [cueId, cue] of entries) {
    const file = basename(cue.file);
    const destination = join(outputDir, file);
    const previous = previousClips.get(cueId);
    let bytes: Buffer;
    let reused = false;

    if (
      hasFlag('--resume')
      && previous?.file === file
      && previous.transcript === cue.transcript
    ) {
      try {
        bytes = await readFile(destination);
        assertMp3(bytes, destination);
        reused = bytes.length === previous.bytes;
      } catch {
        reused = false;
      }
    } else {
      bytes = Buffer.alloc(0);
    }

    if (reused) {
      console.log('Resume: keeping ' + file);
    } else {
      bytes = await synthesize(cue.transcript, voice);
      await writeFile(destination, bytes);
      console.log('Generated ' + file + ' (' + bytes.length + ' bytes)');
    }

    manifest.clips.push({ cueId, file, transcript: cue.transcript, bytes: bytes.length });
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  }

  await writePlayer(
    outputDir,
    'Volodka — prologue narration — ' + voice,
    manifest.clips.map((clip) => ({
      file: clip.file,
      label: clip.cueId,
      transcript: clip.transcript,
    })),
  );
  console.log('Generated ' + manifest.clips.length + ' clips into ' + outputDir + '.');
  console.log('Listen to index.html before publishing the assets into public/.');
}

async function runPublish(voice: Voice): Promise<void> {
  const sourceDir = resolve(ROOT, 'artifacts/prologue-narration', voice);
  const manifestPath = join(sourceDir, 'manifest.json');
  const rawManifest = await readFile(manifestPath, 'utf8').catch(() => {
    throw new Error('Missing ' + manifestPath + '; generate the full narration package first.');
  });
  const manifest = JSON.parse(rawManifest) as {
    voice?: string;
    clips?: Array<{ cueId: string; file: string; bytes: number }>;
  };
  const expected = Object.entries(PROLOGUE_NARRATION_CUES) as Array<
    [PrologueNarrationCueId, (typeof PROLOGUE_NARRATION_CUES)[PrologueNarrationCueId]]
  >;
  const clips = manifest.clips;
  if (manifest.voice !== voice || !clips || clips.length !== expected.length) {
    throw new Error('The staging manifest does not match the selected voice or the full cue registry.');
  }

  const checked: Array<{ source: string; destination: string; file: string }> = [];
  for (const [index, [cueId, cue]] of expected.entries()) {
    const file = basename(cue.file);
    const item = clips[index];
    if (!item || item.cueId !== cueId || item.file !== file || item.transcript !== cue.transcript) {
      throw new Error('Staging manifest order mismatch at ' + cueId + '; refusing partial publish.');
    }
    const source = join(sourceDir, file);
    const bytes = await readFile(source);
    assertMp3(bytes, source);
    if (bytes.length !== item.bytes) {
      throw new Error('Staged file size changed for ' + file + '; regenerate or restore it before publishing.');
    }
    checked.push({
      source,
      destination: resolve(ROOT, 'public', cue.file.replace(/^\//, '')),
      file,
    });
  }

  for (const entry of checked) {
    await mkdir(dirname(entry.destination), { recursive: true });
    await copyFile(entry.source, entry.destination);
    console.log('Published ' + entry.file);
  }
  console.log('Published all ' + checked.length + ' MP3 assets for voice ' + voice + '.');
}

async function main(): Promise<void> {
  const modes = ['--audition', '--generate', '--publish'].filter(hasFlag);
  if (modes.length !== 1) {
    throw new Error('Choose exactly one mode: --audition, --generate or --publish.');
  }
  if (modes[0] === '--audition') {
    await runAudition();
    return;
  }
  const voice = assertVoice(readArg('--voice') ?? process.env.VOICY_VOICE);
  if (modes[0] === '--generate') {
    await runGenerate(voice);
  } else {
    await runPublish(voice);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
