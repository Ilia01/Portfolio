import type { Scene } from "../stage";
import { dough } from "./dough";
import { flour } from "./flour";
import { home } from "./home";
import { oven } from "./oven";

export const SCENES: Scene[] = [flour, dough, oven, home];
