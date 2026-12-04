// Checks every college's emailDomain in data/colleges.json actually receives email (has MX records).
// If a domain has no MX (e.g. a website host like "uaa.alaska.edu"), tries its parent domain
// ("alaska.edu"). Writes data/college-domain-report.json and, with --write, updates colleges.json.
// Usage: node scripts/check-college-domains.mjs [--write]
import { promises as dns } from "node:dns";
import { readFileSync, writeFileSync } from "node:fs";

const FILE = "data/colleges.json";
const colleges = JSON.parse(readFileSync(FILE, "utf8"));

async function hasMx(domain) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const mx = await dns.resolveMx(domain);
      return mx.some((r) => r.exchange && r.exchange !== ".");
    } catch (e) {
      if (["ENOTFOUND", "ENODATA", "ESERVFAIL", "EREFUSED"].includes(e.code) && attempt === 2) return false;
      if (["ENOTFOUND", "ENODATA"].includes(e.code)) return false;
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
  return false;
}

/** The domain itself, then each parent while it still ends in .edu or has 2+ labels. */
function candidates(domain) {
  const parts = domain.toLowerCase().replace(/^www\./, "").split(".");
  const out = [];
  for (let i = 0; i <= parts.length - 2; i++) out.push(parts.slice(i).join("."));
  return out;
}

const report = { ok: [], fixed: [], noMail: [], missing: [] };
let i = 0;
async function worker() {
  while (i < colleges.length) {
    const c = colleges[i++];
    if (!c.emailDomain) { report.missing.push(c.name); continue; }
    let found = null;
    for (const d of candidates(c.emailDomain)) if (await hasMx(d)) { found = d; break; }
    if (found === c.emailDomain.toLowerCase()) report.ok.push(c.name);
    else if (found) { report.fixed.push({ name: c.name, from: c.emailDomain, to: found }); c.emailDomain = found; }
    else { report.noMail.push({ name: c.name, domain: c.emailDomain }); c.emailDomain = null; }
  }
}
await Promise.all(Array.from({ length: 24 }, worker));
writeFileSync("data/college-domain-report.json", JSON.stringify(report, null, 1));
if (process.argv.includes("--write")) writeFileSync(FILE, JSON.stringify(colleges));
console.log(`ok ${report.ok.length} · fixed ${report.fixed.length} · no mail ${report.noMail.length} · missing ${report.missing.length}`);
