// Checks that every local link in the site resolves, and that the hub links to every game that has been added.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const site = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'site')
const errors = []

function resolves(path) {
  if (!existsSync(path)) return false
  return !statSync(path).isDirectory() || existsSync(join(path, 'index.html'))
}

const pages = readdirSync(site, { recursive: true }).filter((file) => file.endsWith('.html'))
for (const page of pages) {
  // Scripts can hold markup built at run time, so only the static markup is checked.
  const html = readFileSync(join(site, page), 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1')
  for (const [, link] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    const path = link.split(/[?#]/)[0]
    if (!path || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(link)) continue
    const target = path.startsWith('/') ? join(site, path) : join(site, dirname(page), path)
    if (!resolves(target)) errors.push(`${page}: ${link} doesn't exist`)
  }
}

const hub = readFileSync(join(site, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '')
for (const entry of readdirSync(site, { withFileTypes: true })) {
  if (!entry.isDirectory() || !existsSync(join(site, entry.name, 'index.html'))) continue
  if (!hub.includes(`href="/${entry.name}/"`)) errors.push(`index.html: no link to /${entry.name}/`)
}

for (const error of errors) console.error(error)
if (errors.length) process.exit(1)
console.log(`${pages.length} pages checked in ${relative(process.cwd(), site) || '.'}`)
