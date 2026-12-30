import type { Step, Why } from "./steps";

export function stepSays(s: Step): string {
  switch (s.at) {
    case "line":
      return s.place === 1
        ? "One person is ahead of you."
        : `${s.place} people are ahead of you.`;
    case "camera":
      return "Getting the camera out. This takes up to a minute.";
    case "open":
      return "Opening the page.";
    case "watch":
      return "Watching it load.";
    case "scroll":
      return `Scrolling down, ${s.n} of ${s.of}.`;
    case "follow":
      return "Checking what follows the scroll.";
    case "hover":
      return "Trying what the mouse does.";
    case "click":
      return "Clicking on things.";
    case "timing":
      return "Working out the timing.";
  }
}

export const whySays: Record<Why, string> = {
  empty: "There’s no link in there yet.",
  link: "I can’t open that. A link looks something like example.com.",
  private: "That address is on a private network, so I can’t get to it.",
  closed:
    "The page didn’t open. The link could have a typo in it, or the site doesn’t let robots in.",
  still:
    "Nothing moved while I was watching. If it’s a video or it’s drawn on a canvas, I can’t read it.",
  late: "That page is too heavy and I ran out of time. A smaller page on the same site might work.",
  broke: "Something broke on my side. Try it once more.",
  offline: "I can’t reach the recorder. Check your connection and try again.",
  many: "You’ve done twelve in the last hour. Come back in a bit.",
  busy: "There’s a line of people recording right now. Try again in a minute.",
};
