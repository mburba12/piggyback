// Imports every NCAA, NAIA and community college in the US (50 states + DC) as a starting
// community, keyed by its ZIP code. Source: data/colleges.json, built from the federal IPEDS
// 2024 directory (HD2024) and athletic-association data (IC2024). See DECISIONS.md.
//
// Safe to re-run: existing communities (matched by slug) are left untouched.
//   npm run import-colleges            -> uses DATABASE_URL
//   npm run import-colleges -- --dry   -> prints counts only
import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

type College = {
  slug: string;
  name: string;
  city: string;
  zipCode: string;
  emailDomain: string | null;
  tags: string[]; // NCAA | NAIA | CC
  ipedsId: string;
};

const prisma = new PrismaClient();

async function main() {
  const file = path.join(__dirname, "..", "data", "colleges.json");
  const colleges: College[] = JSON.parse(fs.readFileSync(file, "utf8"));
  const count = (t: string) => colleges.filter((c) => c.tags.includes(t)).length;
  console.log(`${colleges.length} colleges: NCAA ${count("NCAA")}, NAIA ${count("NAIA")}, community colleges ${count("CC")}`);
  if (process.argv.includes("--dry")) return;

  let created = 0;
  for (let i = 0; i < colleges.length; i += 500) {
    const batch = colleges.slice(i, i + 500);
    const res = await prisma.community.createMany({
      data: batch.map((c) => ({
        name: c.name,
        slug: c.slug,
        kind: "UNIVERSITY",
        city: c.city,
        zipCode: c.zipCode,
        emailDomain: c.emailDomain,
        active: true,
      })),
      skipDuplicates: true,
    });
    created += res.count;
    console.log(`  ${Math.min(i + 500, colleges.length)}/${colleges.length}`);
  }
  // Every community needs a "General" subgroup so members can join it.
  const bare = await prisma.community.findMany({ where: { slug: { in: colleges.map((c) => c.slug) }, subgroups: { none: {} } }, select: { id: true } });
  for (let i = 0; i < bare.length; i += 1000) {
    await prisma.subgroup.createMany({ data: bare.slice(i, i + 1000).map((c) => ({ communityId: c.id, name: "General" })), skipDuplicates: true });
  }
  console.log(`Added a General subgroup to ${bare.length} communities.`);
  console.log(`Created ${created} new communities (${colleges.length - created} already existed).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
