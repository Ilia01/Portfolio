export const WORDS = {
  ka: {
    title: 'სად მიდიხარ?', ask: 'სად მიდიხარ?', from: 'საიდან?', begin: 'საიდან', hint: 'მოედანი, სადგური, ქუჩა', type: 'დაწერე მოედანი, სადგური ან ქუჩა. ან საწყისი წერტილიდან ხაზი გაწიე.', quick: 'უსაცობოდ', slow: 'საცობში', ride: 'გაწიე და ნახე, რომელ წუთზე სად იქნები', other: 'English', brief: 'EN', cancel: 'გაუქმება', now: 'ახლა', again: 'ახალი ძებნა', tag: 'სიმულაცია',
    bus: 'ავტობუსი', metro: 'მეტრო', foot: 'ფეხით', min: 'წთ', stuck: 'დგას', here: 'საწყისი',
    ends: (a, b) => `${a} – ${b}`,
    busLine: (a, b, m) =>
      m === null ? 'საცობებზეა დამოკიდებული.' : b <= m ? 'მეტროზე სწრაფია.' : a >= m ? 'მეტრო უფრო სწრაფია.' : `თუ საცობი არ არის, მეტროს ${m - a} წუთით უსწრებს. თუ არის, ${b - m} წუთით ჩამორჩება.`,
    busFoot: (w) => `ფეხით სულ ${w} წუთი.`,
    busShut: (w) => `მოედანი 1 იანვრის 12:00-მდე ჩაკეტილია. ბოლო ${w} წუთი ფეხით.`,
    busNone: 'აქ ავტობუსით წასვლა არ ღირს.', metroNone: 'მეტრო აქ არ მიდის.',
    busStuck: 'წინ ქუჩა ჩაკეტილია.',
    busRound: 'სხვა ქუჩით, შემოვლით.',
    change: ['გადაჯდომის გარეშე', 'ერთი გადაჯდომით'], metroFoot: (w) => `ფეხით სულ ${w} წუთი`,
    metroBus: 'მეტრო და ავტობუსი', same: 'მეტრო იგივეა.',
    footLine: 'ახლოსაა, მეტრო არ გჭირდება.',
    shut: 'ახლა ჩაკეტილია',
    crash: 'ნახე, რა ხდება ავარიის დროს', clear: 'გახსენი ქუჩა',
    log: [
      (s) => `სამი ავტობუსი ერთ ადგილას დგას: ${s}.`,
      () => 'მიზეზი ჯერ უცნობია. ამ ქუჩით აღარავის ვუშვებთ.',
      () => 'ორმა მგზავრმა მოგვწერა: ავარიაა.',
    ],
    towards: (s) => `${s}`, go: 'აქ მივდივარ', off: 'აქედან მივდივარ', noStop: 'ავტობუსი აქ 1 იანვრის 12:00-მდე არ ჩერდება.',
    note: 'შენობების კონტურები, ქუჩები, გაჩერებები და მერიის ორი შეზღუდვა ნამდვილია, რუკა 2026 წლის 29 დეკემბრისაა. სიმაღლეების უმეტესობა ნავარაუდევია, გვირაბის სიღრმე პირობითია. ავტობუსების მოძრაობა, დრო და ავარია გამოგონილია. © OpenStreetMap, Overture Maps, Microsoft, GlobalBuildingAtlas.',
    sketch: 'ესკიზია. რა არის ნამდვილი?',
    whole: 'მთელი ხედი', nearer: 'მოახლოება', further: 'დაშორება', or: 'ან',
    kind: { metro: 'მეტრო', stop: 'გაჩერება' }, noFind: 'ვერ ვიპოვეთ. სცადე სადგურის ან ქუჩის სახელი, ან დააჭირე რუკას.', sorry: 'ქალაქი ამ ბრაუზერში ვერ იხსნება, WebGL გამორთულია. სცადე სხვა ბრაუზერით.', close: 'დახურვა', far: 'აქამდე გზა ვერ ვიპოვეთ.',
  },
  en: {
    title: 'Where to?', ask: 'Where to?', from: 'From where?', begin: 'From', hint: 'A square, a station, a street', type: 'Type a square, a station or a street. Or pull a line from your starting point.', quick: 'no traffic', slow: 'in traffic', ride: 'Drag to see where you’d be, minute by minute', other: 'ქართული', brief: 'ქართ', cancel: 'Cancel', now: 'Now', again: 'New search', tag: 'simulated',
    bus: 'Bus', metro: 'Metro', foot: 'On foot', min: 'min', stuck: 'stuck', here: 'Start',
    ends: (a, b) => `${a} – ${b}`,
    busLine: (a, b, m) =>
      m === null ? 'It’s up to traffic.' : b <= m ? 'Faster than the metro.' : a >= m ? 'The metro is faster.' : `With clear roads it beats the metro by ${m - a} min. In traffic it’s ${b - m} min behind.`,
    busFoot: (w) => `${w} min of walking in total.`,
    busShut: (w) => `The square is closed until noon on 1 January. The last ${w} min are on foot.`,
    busNone: 'The bus isn’t worth it here.', metroNone: 'The metro doesn’t go there.',
    busStuck: 'The street ahead is blocked.',
    busRound: 'Another street, the long way round.',
    change: ['no changes', 'one change'], metroFoot: (w) => `${w} min of walking in total`,
    metroBus: 'Metro and bus', same: 'The metro hasn’t changed.',
    footLine: 'It’s close, you don’t need the metro.',
    shut: 'Closed right now',
    crash: 'See what a crash does', clear: 'Open the street again',
    log: [
      (s) => `Three buses have stopped in the same spot: ${s}.`,
      () => 'No reason yet. We’ve stopped sending people down this street.',
      () => 'Two riders wrote in: it’s a crash.',
    ],
    towards: (s) => `${s}`, go: 'I’m going here', off: 'I’m starting here', noStop: 'No buses stop here until noon on 1 January.',
    note: 'Building outlines, streets, stops and the two City Hall closures are real, from the map as of 29 December 2026. Most building heights are estimates and the tunnel depth is not to scale. The buses, times and the crash are made up. © OpenStreetMap, Overture Maps, Microsoft, GlobalBuildingAtlas.',
    sketch: 'A sketch. What’s real?',
    whole: 'Whole view', nearer: 'Zoom in', further: 'Zoom out', or: 'or',
    kind: { metro: 'metro', stop: 'stop' }, noFind: 'Not found. Try a station or street name, or tap the map.', sorry: 'This browser can’t draw the city, WebGL is off. Try another browser.', close: 'Close', far: 'No way there found.',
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
