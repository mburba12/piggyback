import { PrismaClient } from "@prisma/client";
import fs from "fs";
import csv from "csv-parser";

const prisma = new PrismaClient();

async function main() {
  const rows: any[] = [];

  await new Promise<void>((resolve, reject) => {
    fs.createReadStream("data/us_zipcodes.csv")
      .pipe(csv())
      .on("data", row => rows.push(row))
      .on("end", () => resolve())
      .on("error", reject);
  });

  let count = 0;

  for (const row of rows) {
    const zip = String(row.zip).padStart(5, "0");

    await prisma.community.upsert({
      where: {
        slug: `zip-${zip}`,
      },
      update: {},
      create: {
        name: `${row.city}, ${row.state} ${zip}`,
        slug: `zip-${zip}`,
        kind: "NEIGHBORHOOD",
        city: row.city,
        active: true,
      },
    });

    count++;

    if (count % 1000 === 0) {
      console.log(`Imported ${count}`);
    }
  }

  console.log(`Imported ${count} ZIP communities.`);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });