# After motion

Decided on 30 December. None of it starts before the motion sheet is finished.

## Every project in its own app

- Each project becomes its own app on its own subdomain of iliagoginashvili.com. The bus and metro one gets a NestJS backend. Motion stays Next.js plus its recorder.
- It still has to feel like one place. Going from one subdomain to another is a full page load, so that has to be built: how one page leaves and the next one arrives, one setting for the sound, and the way back to the portfolio. That goes into a small package all of them use.
- What each project looks like stays its own. The sack and everything drawn belong to motion only.
- The split comes after motion is done, so nothing gets moved halfway.

## Bus and metro

- The whole of Tbilisi: streets, lights, stops, metro, all of it. Original, with a language of its own, and not handmade like motion.
- Idea for what it answers: when do I have to leave to be there on time? You say where you're going and by when. It answers from what the buses really did and not from the timetable ("leave at 8:12 and you make it 9 days out of 10, at 8:20 only 6"), then plays that trip through the city.
- Behind it a service writes down where every bus is, day and night, and works out how reliable each line is. The history can't be made up afterwards, so it has to start collecting early.
- To find out first: is there open live data for the buses, how often is it updated, and may it be kept? Same for the metro timetable, and what OpenStreetMap has for streets, lights and stops.
