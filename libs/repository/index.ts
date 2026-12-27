import { QueryCommandInput, QueryCommandOutput, ScanCommandInput, ScanCommandOutput } from '@aws-sdk/lib-dynamodb';

export interface Repository<K, V> {
  // Full update of an item in the collection with the given id
  put(value: V, key: K): Promise<V>;

  // Read a single item from the collection with the given id
  get(key: K): Promise<V>;

  // Partial update of an item in the collection with the given id
  patch(key: K, value: Partial<V>, expected?: Partial<V>): Promise<V>;

  // Delete an item from the collection with the given id
  delete(key: K): Promise<void>;

  // List all the items in the collection
  scan(query: ScanCommandInput): Promise<ScanCommandOutput>;

  query(query: Omit<QueryCommandInput, 'TableName'>): Promise<QueryCommandOutput>;
}

export default Repository;
