import os from "node:os";

const VIRTUAL = /(vethernet|wsl|hyper-v|virtualbox|vmware|docker|loopback|tailscale|zerotier|bluetooth|npcap)/i;

/** This computer's addresses a phone on the same Wi-Fi can reach, best guess first. */
export function lanAddresses(): string[] {
  const found: { ip: string; score: number }[] = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family !== "IPv4" || a.internal || a.address.startsWith("169.254.")) continue;
      let score = 0;
      if (/wi-?fi|wlan|wireless/i.test(name)) score += 3;
      if (/ethernet/i.test(name) && !VIRTUAL.test(name)) score += 2;
      if (a.address.startsWith("192.168.")) score += 2;
      if (a.address.startsWith("10.")) score += 1;
      if (VIRTUAL.test(name)) score -= 5;
      found.push({ ip: a.address, score });
    }
  }
  return found.sort((x, y) => y.score - x.score).map((f) => f.ip);
}
