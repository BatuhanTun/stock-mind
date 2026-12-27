import {
  DynamoDBDocument,
  QueryCommandInput,
  QueryCommandOutput,
  ScanCommandInput,
  ScanCommandOutput,
} from '@aws-sdk/lib-dynamodb';
import { Repository } from '.';

export class DynamoDBRepository<K, V> implements Repository<K, V> {
  private ddb: DynamoDBDocument;
  private tableName: string;

  constructor(ddb: DynamoDBDocument, tableName: string) {
    this.ddb = ddb;
    this.tableName = tableName;
  }

  async put(value: V, key: K): Promise<V> {
    const item = { ...value, id: key || (value as any).id };
    await this.ddb.put({
      TableName: this.tableName,
      Item: item,
    });
    return value;
  }

  async get(key: K): Promise<V> {
    const result = await this.ddb.get({
      TableName: this.tableName,
      Key: { id: key },
    });
    if (!result.Item) throw new Error(`Item with id ${key} not found`);
    return result.Item as V;
  }

  async patch(key: K, value: Partial<V>, expected?: Partial<V>): Promise<V> {
    const fields = Object.entries(value);
    if (fields.length === 0) return this.get(key);

    const expectedFields = Object.entries(expected ?? {});
    const assignments = fields.map((_, index) => `#field${index} = :value${index}`);
    const conditions = expectedFields.map((_, index) => `#expected${index} = :expected${index}`);

    const result = await this.ddb.update({
      TableName: this.tableName,
      Key: { id: key },
      UpdateExpression: `SET ${assignments.join(', ')}`,
      ConditionExpression: ['attribute_exists(id)', ...conditions].join(' AND '),
      ExpressionAttributeNames: {
        ...Object.fromEntries(fields.map(([field], index) => [`#field${index}`, field])),
        ...Object.fromEntries(expectedFields.map(([field], index) => [`#expected${index}`, field])),
      },
      ExpressionAttributeValues: {
        ...Object.fromEntries(fields.map(([, fieldValue], index) => [`:value${index}`, fieldValue])),
        ...Object.fromEntries(expectedFields.map(([, fieldValue], index) => [`:expected${index}`, fieldValue])),
      },
      ReturnValues: 'ALL_NEW',
    });

    return result.Attributes as V;
  }

  async delete(key: K): Promise<void> {
    await this.ddb.delete({
      TableName: this.tableName,
      Key: { id: key },
    });
  }

  async scan(query: ScanCommandInput): Promise<ScanCommandOutput> {
    const result = await this.ddb.scan({
      ...query,
      TableName: this.tableName,
    });
    return result;
  }

  query(query: Omit<QueryCommandInput, 'TableName'>): Promise<QueryCommandOutput> {
    return this.ddb.query({ ...query, TableName: this.tableName });
  }
}
