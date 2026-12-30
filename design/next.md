# After motion

Decided on 30 December. None of it starts before the motion sheet is finished.

## Every project in its own app

- Each project becomes its own app on its own subdomain of iliagoginashvili.com. The bus and metro one gets a NestJS backend. Motion stays Next.js plus its recorder.
- It still has to feel like one place. Going from one subdomain to another is a full page load, so that has to be built: how one page leaves and the next one arrives, one setting for the sound, and the way back to the portfolio. That goes into a small package all of them use.
- What each project looks like stays its own. The sack and everything drawn belong to motion only.
- The split comes after motion is done, so nothing gets moved halfway.

## Bus and metro

The whole of Tbilisi: streets, lights, stops, metro, all of it. Original, with a language of its own, and not handmade like motion. It has to solve something real, and nobody needs another trip planner or live bus map: Tbilisi has My Tbilisi, busti.me, Tbilisi Go and Moovit already.

Rethought the same evening. The three ideas below are one: something is closed to somebody, for some time, and it costs
them minutes. The record of what's closed and every date that was promised comes first, and closing a street yourself is
what you do once you're there. Version one is five real closures and needs no live positions.

Looked into on 30 December 2026. Most of it comes from search results and from code on GitHub, because many of the sites couldn't be opened from here. Every number has to be checked at its source before it goes on a page.

### What the trouble is

- Waits nobody can count on. City Hall itself spoke of 30 to 45 minutes in the evening at Sarajishvili before it added buses. There's no public record of real waits.
- Every argument about bus lanes, the tram or a closed street is had without numbers. Rustaveli was closed from 23 July until about 1 December and more than two dozen routes went another way. No one seems to have published what that cost anybody.
- 16 of the 22 metro stations that were studied need lifts from the street to the platform (ADB).
- Not everything is bad: 63% said in 2023 that transport had got better in four years.

### What it could do

1. **Close a street.** Click a street, a bridge or a station and close it. The city answers: which stops go dark, who walks further, where the buses go instead. When a real closure comes, the forecast stays up and what really happened is written next to it. Planners have tools for the first half. The second half, the bill afterwards for everyone to read, I haven't found anywhere. Only buses and walking, because predicting cars would be guessing.
2. **What a red light costs.** Every light in the city with the time buses lose there, hour by hour, worst first, and a page to print and take to City Hall. Done in studies and by consultants, not for the public that I could find.
3. **The same city in another body.** With a wheelchair or a pram the city gets smaller. How much smaller, and which one lift or crossing would give the most of it back? The map exists for New York, the second question doesn't as far as I can find. Needs people on the ground, since wrong information here hurts somebody.

I'd build the first one, measure with the second and add the third as a chapter.

### Worth learning from

Mini Tokyo 3D (a whole system alive), Visualizing MBTA Data (the chart and the map explain each other), Conductor (one idea and nothing else), Subway Builder (what you decide has consequences), TransitMatters and Israel's Open Bus (what a public record is good for).

### The data

- The transport company (TTC) has no open feed and no published terms. Its app's own address turned two independent projects away in the last week of December. So: ask for permission in writing first. One project says it got it for one route.
- Transitous has a feed with about 1,275 buses and the timetable, made by volunteers, with no licence stated. They want to be asked before anyone reads it all day.
- Open without asking: OpenStreetMap for streets, stops, buildings and some of the lights, and Copernicus for the hills (roughly). Metro only as a timetable. No numbers on how full anything is.
- The first idea works from the map and the timetable alone. The bill afterwards and the lights need the live positions, and history can't be made up later. So the letter to TTC goes out before the drawing starts.
- Buses report every 9 to 27 seconds, and the reports have no time in them. That's enough for an average at a junction
  over a few hundred buses and never for one bus at one light.
- Copernicus measures roofs and trees as well. It can say a district is steep, not that a pavement can be used.
- The volunteer timetable may have the metro's return trips copied from the way out. Check before computing anything.
