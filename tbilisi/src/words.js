export const WORDS = {
  ka: {
    canvas: 'თბილისის მოდელი. ისრები მარჯვნივ და მარცხნივ ატრიალებს, ზემოთ ისარი მეტროს აჩენს, + და − აახლოებს.',
    city: 'თბილისი',
    to: 'სად',
    under: 'ქვემოთ მეტროა',
    byBus: 'ავტობუსით',
    byMetro: 'მეტროთი',
    byFoot: 'ფეხით',
    takes: (how) => ` წუთი ${how}`,
    leaveAt: (t, how) => ['გადი ', t, `-ზე, ${how}`],
    leaving: (t) => `გავდივარ ${t}-ზე`,
    arriving: (t) => `უნდა ვიყო ${t}-ზე`,
    shutter: 'ჩაკეტე ქუჩა',
    dist: 'მანძილი',
    mins: 'დრო',
    hour: 'გადაათრიე საათი. დააჭირე და აირჩიე, გადიხარ თუ უნდა იყო.',
    me: 'ილია გოგინაშვილი',
    tellFirst: 'ატრიალე ქალაქი, ასწიე ზედა ნახევარი. აკრიფე ადგილი ან დააჭირე რუკაზე.',
    tellShut: 'დააჭირე ქუჩას და ჩაიკეტება. კიდევ ერთხელ დააჭირე და გაიხსნება.',
    tellTime: 'შუაში შენ ხარ, კიდემდე ერთი საათია. საცობში მხოლოდ ზედა ქალაქი იწელება.',
    worst: (name, m) => `საცობი ყველაზე მეტ დროს აქ წაგართმევს: ${name}, +${m} წუთი.`,
    tellArrive: 'ყველაზე გვიანი დრო, რომ ცუდ დღესაც მიასწრო.',
    versus: (a, b, m) => (b <= m ? 'ავტობუსი მეტროზე სწრაფია, საცობშიც.' : a >= m ? 'მეტრო უფრო სწრაფია, საცობი თუ არ არის, მაშინაც.' : `თუ გზა თავისუფალია, ავტობუსი ${m - a} წუთით ადრე მიგიყვანს. საცობში ${b - m} წუთით გვიან.`),
    title: 'სად მიდიხარ?',
    ask: 'სად მიდიხარ?',
    begin: 'საიდან',
    hint: 'მოედანი, სადგური, ქუჩა',
    quick: 'უსაცობოდ',
    slow: 'საცობში',
    other: 'English',
    again: 'ახალი ძებნა',
    min: 'წთ',
    here: 'საწყისი',
    busNone: 'აქ ავტობუსით წასვლა არ ღირს.',
    metroNone: 'მეტრო აქ არ მიდის.',
    note: 'შენობების კონტურები, ქუჩები, გაჩერებები, შუქნიშნები, გადასასვლელები, საბაგიროები და თავისუფლების მოედნის ჩაკეტვა ნამდვილია, რუკა 2026 წლის 29 დეკემბრისაა. სიმაღლეების უმეტესობა ნავარაუდევია. მეტროს ხაზები და სადგურების ადგილი ნამდვილია, დარბაზები კი ყველგან ერთნაირად დავხატე. მანქანები, მოძრაობის დრო და საცობები გამოგონილია, სანამ ავტობუსების ნამდვილი მონაცემები არ მექნება. © OpenStreetMap, Overture Maps, Microsoft, GlobalBuildingAtlas.',
    sketch: 'ესკიზია. რა არის ნამდვილი?',
    whole: 'მთელი ქალაქი',
    kind: { metro: 'მეტრო', stop: 'გაჩერება' },
    sorry: 'ქალაქი ამ ბრაუზერში ვერ იხსნება, WebGL გამორთულია. სცადე სხვა ბრაუზერით.',
  },
  en: {
    canvas: 'A model of Tbilisi. Left and right arrows turn it, the up arrow shows the metro, + and − zoom.',
    city: 'Tbilisi',
    to: 'To',
    under: 'The metro is below',
    byBus: 'by bus',
    byMetro: 'by metro',
    byFoot: 'on foot',
    takes: (how) => ` min ${how}`,
    leaveAt: (t, how) => ['leave at ', t, ` ${how}`],
    leaving: (t) => `Leaving at ${t}`,
    arriving: (t) => `There by ${t}`,
    shutter: 'Close a street',
    dist: 'Distance',
    mins: 'Time',
    hour: 'Drag the dial to change the hour. Click to switch between leaving and arriving.',
    me: 'Ilia Goginashvili',
    tellFirst: 'Turn the city, lift its top half. Type a place or tap one.',
    tellShut: 'Tap a street to close it. Tap again to open it.',
    tellTime: 'You’re in the middle, the edge is an hour away. Traffic stretches only the city on top.',
    worst: (name, m) => `Traffic costs you most on the way to ${name}: +${m} min.`,
    tellArrive: 'The latest you can go and still make it on a bad day.',
    versus: (a, b, m) => (b <= m ? 'The bus beats the metro, even in traffic.' : a >= m ? 'The metro is faster, even with clear roads.' : `With clear roads the bus gets you there ${m - a} min sooner. In traffic, ${b - m} min later.`),
    title: 'Where to?',
    ask: 'Where to?',
    begin: 'From',
    hint: 'A square, a station, a street',
    quick: 'no traffic',
    slow: 'in traffic',
    other: 'ქართული',
    again: 'New search',
    min: 'min',
    here: 'Start',
    busNone: 'The bus isn’t worth it here.',
    metroNone: 'The metro doesn’t go there.',
    note: 'Building outlines, streets, stops, traffic lights, crossings, cable cars and the closed Freedom Square are real, from the map as of 29 December 2026. Most building heights are estimates. Metro stations are where they really are, but I drew every hall the same. Cars, travel times and traffic are made up until I have real bus data. © OpenStreetMap, Overture Maps, Microsoft, GlobalBuildingAtlas.',
    sketch: 'A sketch. What’s real?',
    whole: 'Whole city',
    kind: { metro: 'metro', stop: 'stop' },
    sorry: 'This browser can’t draw the city, WebGL is off. Try another browser.',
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
