import { GetObjectCommandOutput, PutObjectCommandOutput, PutObjectCommandInput } from '@aws-sdk/client-s3';

export interface FileStorage<K> {
  getSignedUrl(key: K): Promise<string>;

  get(key: K): Promise<GetObjectCommandOutput>;

  list(prefix: string): Promise<K[]>;

  put(key: K, body: PutObjectCommandInput['Body']): Promise<PutObjectCommandOutput>;

  delete(key: K): Promise<void>;
}

export default FileStorage;
