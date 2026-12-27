import { createHash } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocument } from '@aws-sdk/lib-dynamodb';
import bcrypt from 'bcryptjs';

const { STOCKMIND_USER_TABLE: table, STOCKMIND_USER_REGION: region } = process.env;
const email = process.env.STOCKMIND_USER_EMAIL?.trim();
const password = process.env.STOCKMIND_USER_PASSWORD ?? '';

if (!table || !region || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  throw new Error('Set a valid initial user email and DynamoDB table and region');
}

if ([...password].length < 8 || bcrypt.truncates(password)) {
  throw new Error('Use a password with at least 8 characters and at most 72 bytes');
}

const id = createHash('sha256')
  .update('stock-mind/bootstrap/' + email)
  .digest('hex')
  .slice(0, 12);
const hash = await bcrypt.hash(password, 10);
const client = new DynamoDBClient({ region });
const ddb = DynamoDBDocument.from(client);

try {
  await ddb.put({
    TableName: table,
    Item: { id, email, username: 'Admin', password: hash },
    ConditionExpression: 'attribute_not_exists(id)',
  });
  console.log('Initial user created.');
} catch (error) {
  if (error instanceof Error && error.name === 'ConditionalCheckFailedException') {
    console.log('The initial user already exists.');
  } else {
    throw error;
  }
} finally {
  client.destroy();
}
