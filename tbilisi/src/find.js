// Finding a place by whatever people type: Georgian, or Georgian in Latin letters.
import { latin, tidy } from './words.js'

const FOLD = [[/kh|x/g, 'h'], [/gh/g, 'g'], [/ts|w/g, 'c'], [/dz/g, 'z'], [/zh/g, 'j'], [/ch/g, 'c'], [/[qy]/g, 'k'], [/f|ph/g, 'p'], [/(.)\1/g, '$1']]
const fold = (s) => FOLD.reduce((t, [a, b]) => t.replace(a, b), s)
const clean = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s/]/gu, ' ').replace(/\s+/g, ' ').trim()
const stem = (q) => {
  const s = q.replace(/(ისკენ|ამდე|ის|ში|ზე|თან|ს|is|shi|ze|tan|s)$/, '')
  return (s.length >= 3 ? s : q).replace(/(.{3,})[აეიოუaeiou]$/, '$1')
}
const ALSO = {
  'სადგურის მოედანი': 'ვაგზალი vagzali railway station train',
  'ვაკის პარკი': 'ვაკე vake',
  'სამედიცინო უნივერსიტეტი': 'საბურთალო saburtalo',
  'ტექნიკური უნივერსიტეტი': 'პოლიტექნიკური politeqnikuri politeknikuri',
  დელისი: 'საბურთალო saburtalo',
  'ვაჟა-ფშაველა': 'საბურთალო saburtalo',
  'თავისუფლების მოედანი': 'liberty square სოლოლაკი sololaki',
  რუსთაველი: 'მთაწმინდა mtatsminda',
}

export function openFinder(list) {
  for (const p of list) {
    const lat = latin(tidy(p.ka)).toLowerCase()
    p.keys = [clean(tidy(p.ka)), clean(p.en ?? ''), fold(clean(lat)), fold(clean([...p.ka].map((c) => latin(c)).join('')))].filter(Boolean)
    p.also = ALSO[p.ka] ? [clean(ALSO[p.ka]), fold(clean(ALSO[p.ka]))] : []
  }
  const rank = { metro: 0, place: 0.1, stop: 0.6 }
  const score = (p, q) => {
    let best = Infinity
    const ask = [...new Set([q, fold(q)])]
    for (const [add, words] of [[0, ask], [1.2, ask.map(stem)]])
      for (const w of words)
        for (const [plus, keys] of [[0, p.keys], [0.3, p.also]])
          for (const k of keys) {
            const i = k.indexOf(w)
            if (i < 0) continue
            best = Math.min(best, add + plus + (i === 0 ? 0 : k[i - 1] === ' ' ? 1 : 2.4))
          }
    return best + rank[p.kind ?? 'place']
  }
  return (text, most) => {
    const q = clean(text)
    if (!q) return null
    return list
      .map((p) => ({ p, s: score(p, q) }))
      .filter((x) => x.s < 99)
      .sort((a, b) => a.s - b.s || a.p.ka.length - b.p.ka.length)
      .slice(0, most)
      .map((x) => x.p)
  }
}
