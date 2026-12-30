import type { ColorFamily, CoreColorFamily } from "./types";

export interface ColorMeta {
  id: ColorFamily;
  name: string;
  fantasy: string;
  role: string;
  hex: string;
  brightHex: string;
  darkHex: string;
  glowRgba: string;
  pixelfxPalette: string;
  statFocus: string;
}

export const CORE_COLORS: CoreColorFamily[] = [
  "braise",
  "givre",
  "seve",
  "eclat",
  "venin",
  "echo",
];

export const COLOR_META: Record<ColorFamily, ColorMeta> = {
  braise: {
    id: "braise",
    name: "Rouge",
    fantasy: "Braise",
    role: "Agressivité, prise de risque, escalade de dégâts",
    hex: "#e8452c",
    brightHex: "#ff9b54",
    darkHex: "#7d1b12",
    glowRgba: "rgba(255, 110, 48, 0.72)",
    pixelfxPalette: "fire",
    statFocus: "Puissance",
  },
  givre: {
    id: "givre",
    name: "Bleu",
    fantasy: "Givre",
    role: "Tempo, manipulation ATB, contrôle & Percée",
    hex: "#38a5f2",
    brightHex: "#9ee5ff",
    darkHex: "#15467a",
    glowRgba: "rgba(88, 195, 255, 0.75)",
    pixelfxPalette: "ice",
    statFocus: "Vitesse",
  },
  seve: {
    id: "seve",
    name: "Vert",
    fantasy: "Sève",
    role: "Endurance, régénération, survie sur la durée",
    hex: "#34c759",
    brightHex: "#9dff9c",
    darkHex: "#145928",
    glowRgba: "rgba(76, 232, 120, 0.72)",
    pixelfxPalette: "heal",
    statFocus: "PV",
  },
  eclat: {
    id: "eclat",
    name: "Or",
    fantasy: "Éclat",
    role: "Synergies 3v3, protection d'équipe, Interception",
    hex: "#f5be2e",
    brightHex: "#fff099",
    darkHex: "#7a530a",
    glowRgba: "rgba(255, 214, 72, 0.78)",
    pixelfxPalette: "holy",
    statFocus: "Résistance & Équipe",
  },
  venin: {
    id: "venin",
    name: "Violet",
    fantasy: "Venin",
    role: "Altérations, poisons cumulables, parasitage",
    hex: "#a84bf5",
    brightHex: "#dfa6ff",
    darkHex: "#441770",
    glowRgba: "rgba(186, 98, 255, 0.75)",
    pixelfxPalette: "arcane",
    statFocus: "Altérations",
  },
  echo: {
    id: "echo",
    name: "Argent",
    fantasy: "Écho",
    role: "Réaction, contre-attaque, esquive & riposte",
    hex: "#cbd6e8",
    brightHex: "#ffffff",
    darkHex: "#4d596e",
    glowRgba: "rgba(216, 234, 255, 0.78)",
    pixelfxPalette: "metal",
    statFocus: "Réaction & Résistance",
  },
  faille: {
    id: "faille",
    name: "Fissuré",
    fantasy: "Faille",
    role: "Contrainte assumée qui mute les Nœuds voisins",
    hex: "#1c1326",
    brightHex: "#ff3cb8",
    darkHex: "#08050c",
    glowRgba: "rgba(255, 56, 184, 0.75)",
    pixelfxPalette: "shadow",
    statFocus: "Mutation",
  },
};
