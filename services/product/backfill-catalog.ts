import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocument } from '@aws-sdk/lib-dynamodb';
import { PRODUCT_CATALOG_KEY, PRODUCT_TABLE } from './catalog';

async function backfill() {
  const [idsFile] = process.argv.slice(2);
  if (!idsFile) throw new Error('Usage: npm run backfill:catalog -w @rps/product -- /absolute/path/product-ids.txt');

  const client = new DynamoDBClient({});
  const ddb = DynamoDBDocument.from(client);
  const lines = createInterface({ input: createReadStream(idsFile), crlfDelay: Infinity });
  let updated = 0;
  let missing = 0;

  try {
    for await (const id of lines) {
      if (!id.trim()) continue;
      try {
        await ddb.update({
          TableName: PRODUCT_TABLE,
          Key: { id },
          UpdateExpression: 'SET catalogPk = :catalog',
          ConditionExpression: 'attribute_exists(id)',
          ExpressionAttributeValues: { ':catalog': PRODUCT_CATALOG_KEY },
        });
        updated++;
      } catch (error) {
        if (!(error instanceof Error) || error.name !== 'ConditionalCheckFailedException') throw error;
        missing++;
      }
    }
    console.log(`Indexed ${updated} product IDs. Skipped ${missing} missing IDs.`);
  } finally {
    client.destroy();
  }
}

backfill().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
