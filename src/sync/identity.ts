const ADJECTIVES = ["Brave", "Calm", "Clever", "Curious", "Eager", "Gentle", "Happy", "Jolly", "Lucky", "Mellow", "Nimble", "Quiet", "Rapid", "Shy", "Sunny", "Witty"];
const ANIMALS = ["Badger", "Crane", "Dolphin", "Falcon", "Fox", "Gecko", "Heron", "Koala", "Lynx", "Otter", "Panda", "Quokka", "Raven", "Seal", "Tiger", "Wombat"];
const COLORS = ["#f24e1e", "#a259ff", "#1abcfe", "#0acf83", "#ff7262", "#f5a623", "#e84393", "#4c6ef5"];
const KEY = "canvas-identity";

export interface Identity {
  name: string;
  color: string;
}

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

function load(): Identity {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    if (stored && typeof stored.name === "string" && typeof stored.color === "string") return stored;
  } catch {}
  const created = { name: `${pick(ADJECTIVES)} ${pick(ANIMALS)}`, color: pick(COLORS) };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(created));
  } catch {}
  return created;
}

export const identity = load();
