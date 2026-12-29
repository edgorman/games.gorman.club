// Writes public/word-tiles/words.txt, the words that Word Tiles accepts. Run it from services/frontend:
//
//   node scripts/word-tiles-words.mjs <word-list's folder> <wordlist-english's folder>
//
// Both are npm packages (`npm pack` fetches one without installing it): word-list 4.1.0 says which words count, and
// wordlist-english 1.2.1 says which are common enough for the computer to play below Hard. Their licences are in
// public/word-tiles/words-licence.txt.
//
// The words are sorted, and each is written as how many letters it shares with the one before (A is none, B is one, ...),
// then the rest of it, then a full stop if it is common. engine.js reads that.
import { readFileSync, writeFileSync } from 'node:fs'

const [words, english] = process.argv.slice(2)
const EXTRA = ['ew', 'ok'] // everyday words the list lacks

const common = new Set([10, 20, 35, 40, 50].flatMap((size) => ['english', 'british'].flatMap((kind) =>
  JSON.parse(readFileSync(`${english}/${kind}-words-${size}.json`, 'utf8')))))
const all = [...new Set([...readFileSync(`${words}/words.txt`, 'utf8').split('\n'), ...EXTRA])].filter((word) => /^[a-z]{2,15}$/.test(word)).sort()

let before = '', out = ''
for (const word of all) {
  let shared = 0
  while (word[shared] === before[shared] && shared < before.length) shared++
  out += String.fromCharCode(65 + shared) + word.slice(shared) + (common.has(word) || EXTRA.includes(word) ? '.' : '')
  before = word
}
writeFileSync('public/word-tiles/words.txt', out)
console.log(`${all.length} words`)
