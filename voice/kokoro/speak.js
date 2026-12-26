// Speaks a list of lines with Kokoro, on this computer. Usage: node speak.js jobs.json [part] [parts]
// jobs.json: [{ text, voice, speed, out }]. Lines that already exist are skipped.
import { existsSync, readFileSync } from 'node:fs';
import { load } from './load.js';

// Names Kokoro would misread, as [the sounds it plans, the sounds we want].
const NAMES = [
  ['hˈɑːɹʃɪθ', 'hˈʌɹʃiːθ'], ['mˈænɪdhˌɑːɹ', 'mˌʌnɪdˈɑːɹ'], ['kjˌʊɹɹuːvˈɛlə', 'kˌʊɹuːvˈɛlə'],
  ['ˌɑːɹtʃˈɛstɹə', 'ˈɑːɹkɪstɹə'], ['sˈaɪɚɹə', 'saɪˈɛɹə'],
];
const [file, part = 0, parts = 1] = process.argv.slice(2);
const jobs = JSON.parse(readFileSync(file)).filter((j, i) => i % +parts === +part && !existsSync(j.out));
if (jobs.length) {
  const tts = await load(), tokenizer = tts.tokenizer;
  let sounds = '';
  tts.tokenizer = (s, o) => { for (const [a, b] of NAMES) s = s.replaceAll(a, b); sounds = s; return tokenizer(s, o); };
  for (const j of jobs) {
    const audio = await tts.generate(j.text, { voice: j.voice, speed: j.speed });
    await audio.save(j.out);
    if (/Harshith|Archestra|Cyera|Portkey|dollars|percent/.test(j.text)) console.log(sounds);
  }
}
