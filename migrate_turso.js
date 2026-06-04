require('dotenv').config();

async function run() {
  const { createClient } = await import('@libsql/client');
  const client = createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });

  try {
    await client.execute('ALTER TABLE "Notification" ADD COLUMN "link" TEXT;');
    console.log("Successfully added link column to Notification table.");
  } catch (err) {
    if (err.message && err.message.includes("duplicate column name")) {
      console.log("Column 'link' already exists.");
    } else {
      console.error(err);
    }
  }
}

run();
