export const WORDS = {
  ka: {
    bus: 'ავტობუსი',
    metro: 'მეტრო',
    foot: 'ფეხით',
    goBus: 'ავტობუსით წადი.',
    goMetro: 'მეტროთი წადი.',
    goFoot: 'ფეხით მიხვალ.',
    hourAt: 'რომელ საათზე გადიხარ',
    same: 'დრო არ იცვლება',
    tapCity: 'აკრიფე ადგილი ან დააჭირე ქალაქზე.',
    canvas: 'თბილისი ზემოდან. ისრებით გადაადგილდი, + და − აახლოებს.',
    jam: 'საცობი',
    tapRoad: 'დააჭირე ყვითელ გზას და ჩაკეტე.',
    city: 'თბილისი',
    me: 'ილია გოგინაშვილი',
    versus: (a, b, m) => (b <= m ? 'ავტობუსი მეტროზე სწრაფია, საცობშიც.' : a >= m ? 'მეტრო უფრო სწრაფია, საცობი თუ არ არის, მაშინაც.' : `თუ გზა თავისუფალია, ავტობუსი ${m - a} წუთით ადრე მიგიყვანს. საცობში ${b - m} წუთით გვიან.`),
    title: 'სად მიდიხარ?',
    ask: 'სად მიდიხარ?',
    begin: 'საიდან',
    other: 'English',
    again: 'ახალი ძებნა',
    min: 'წთ',
    busNone: 'აქ ავტობუსით წასვლა არ ღირს.',
    metroNone: 'მეტრო აქ არ მიდის.',
    note: 'შენობების კონტურები, ქუჩები, მდინარე, ტყეები, გაჩერებები, მეტრო და თავისუფლების მოედნის ჩაკეტვა ნამდვილია, რუკა 2026 წლის 29 დეკემბრისაა. სიმაღლეების უმეტესობა ნავარაუდევია, ფერები და ხეების ადგილი ჩემია. მოძრაობის დრო და საცობები გამოგონილია, სანამ ავტობუსების ნამდვილი მონაცემები არ მექნება. © OpenStreetMap, Overture Maps, Microsoft, GlobalBuildingAtlas.',
    sketch: 'ესკიზია. რა არის ნამდვილი?',
    kind: { metro: 'მეტრო', stop: 'გაჩერება' },
  },
  en: {
    bus: 'Bus',
    metro: 'Metro',
    foot: 'On foot',
    goBus: 'Take the bus.',
    goMetro: 'Take the metro.',
    goFoot: 'Just walk.',
    hourAt: 'When you leave',
    same: 'No difference',
    tapCity: 'Type a place or tap the city.',
    canvas: 'Tbilisi from above. Arrow keys move it, + and − zoom.',
    jam: 'traffic',
    tapRoad: 'Tap the yellow road to close it.',
    city: 'Tbilisi',
    me: 'Ilia Goginashvili',
    versus: (a, b, m) => (b <= m ? 'The bus beats the metro, even in traffic.' : a >= m ? 'The metro is faster, even with clear roads.' : `With clear roads the bus gets you there ${m - a} min sooner. In traffic, ${b - m} min later.`),
    title: 'Where to?',
    ask: 'Where to?',
    begin: 'From',
    other: 'ქართული',
    again: 'New search',
    min: 'min',
    busNone: 'The bus isn’t worth it here.',
    metroNone: 'The metro doesn’t go there.',
    note: 'Building outlines, streets, the river, forests, stops, the metro and the closed Freedom Square are real, from the map as of 29 December 2026. Most building heights are estimates; the colours and where each tree stands are mine. Travel times and traffic are made up until I have real bus data. © OpenStreetMap, Overture Maps, Microsoft, GlobalBuildingAtlas.',
    sketch: 'A sketch. What’s real?',
    kind: { metro: 'metro', stop: 'stop' },
  },
}

const L = { ა: 'a', ბ: 'b', გ: 'g', დ: 'd', ე: 'e', ვ: 'v', ზ: 'z', თ: 't', ი: 'i', კ: 'k', ლ: 'l', მ: 'm', ნ: 'n', ო: 'o', პ: 'p', ჟ: 'zh', რ: 'r', ს: 's', ტ: 't', უ: 'u', ფ: 'p', ქ: 'k', ღ: 'gh', ყ: 'q', შ: 'sh', ჩ: 'ch', ც: 'ts', ძ: 'dz', წ: 'ts', ჭ: 'ch', ხ: 'kh', ჯ: 'j', ჰ: 'h' }
const KIND = {
  გამზირი: 'Avenue', ქუჩა: 'Street', 'ქ.': 'Street', მოედანი: 'Square', სანაპირო: 'Embankment', გზატკეცილი: 'Highway', ხიდი: 'Bridge', აღმართი: 'Ascent',
  შესახვევი: 'Lane', ჩიხი: 'Dead End', პარკი: 'Park', სკვერი: 'Gardens', ბაღი: 'Garden', 'ბაგა-ბაღი': 'Kindergarten', სკოლა: 'School', სასაფლაო: 'Cemetery',
  გამგეობა: 'District Office', უბანი: 'District', კვარტალი: 'Block', კორპუსი: 'Building', 'კორპ.': 'Building', 'კვ.': 'Block', ზღვის: 'Sea', უბნის: 'District', 'მ/რ': 'Microdistrict', 'დას.': 'Settlement', დასახლება: 'Settlement',
  უნივერსიტეტი: 'University', თეატრი: 'Theatre', ცენტრი: 'Centre', გადასახვევი: 'Turn', პლატო: 'Plateau', საავადმყოფო: 'Hospital', ბაზარი: 'Market', ეკლესია: 'Church',
  საჯარო: 'Public', სახელმწიფო: 'State', ეროვნული: 'National', ტექნიკური: 'Technical', წმინდა: 'Saint', და: 'and', მეტრო: 'Metro', სოფელი: 'Village', ავტოსადგური: 'Bus Station',
}
// a name in front of Street or Avenue stands in the genitive: Chavchavadzis, Tseretlis
const bare = (w) =>
  w.replace(/ძის$/, 'ძე').replace(/თლის$/, 'თელი').replace(/ბლის$/, 'ბელი').replace(/([იაო])ს$/, '$1')
const letters = (w) => [...w].map((c) => L[c] ?? c).join('').replace(/^([^\p{L}]*)([a-z])/u, (m, a, c) => a + (/\d/.test(a) ? c : c.toUpperCase()))

// stop names as the map has them, written out for reading
export const tidy = (s) =>
  s
    .replace(/^მ\/ს\.?\s*/, 'მეტრო ')
    .replace(/["„“”«»]/g, '')
    .replace(/\s*მ\/ა\s*\d*$/, '')
    .replace(/^(.{6,}) \(.{12,}\)$/, '$1')
    .replace(/,(?=\S)/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()

export function latin(s) {
  const opposite = /(-ის)?\s*მოპირდაპირედ$/
  const beside = /(-ის)?\s*მიმდებარედ$/
  if (opposite.test(s)) return `Opposite ${latin(s.replace(opposite, ''))}`
  if (beside.test(s)) return `By ${latin(s.replace(beside, ''))}`
  const school = s.match(/^#(\d+)-ე (.+)$/)
  if (school) return `${latin(school[2])} #${school[1]}`
  const all = s.replace('საბავშვო ბაღი', 'ბაგა-ბაღი').split(' ')
  return all.map((w, i) => KIND[w] ?? letters(KIND[all[i + 1]] || /^#|^N?\d|^[IVX]+$/.test(all[i + 1] ?? '') ? bare(w) : w)).join(' ')
}
