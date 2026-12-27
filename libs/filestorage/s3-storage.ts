import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  GetObjectCommandOutput,
  PutObjectCommandInput,
  PutObjectCommandOutput,
  ListObjectsV2Command,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import FileStorage from './index';

export class S3Storage<K extends string> implements FileStorage<K> {
  private s3Client: S3Client;
  private bucketName: string;

  constructor(s3Client: S3Client, bucketName: string) {
    this.s3Client = s3Client;
    this.bucketName = bucketName;
  }

  async getSignedUrl(key: K): Promise<string> {
    const signedUrl = await getSignedUrl(
      this.s3Client,
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
      { expiresIn: 3600 }
    );
    return signedUrl;
  }

  async get(key: K): Promise<GetObjectCommandOutput> {
    const response = await this.s3Client.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      })
    );
    return response;
  }

  async list(prefix: string): Promise<K[]> {
    const response = await this.s3Client.send(
      new ListObjectsV2Command({
        Bucket: this.bucketName,
        Prefix: prefix,
      })
    );

    const objects = response.Contents?.map((obj) => obj.Key as K) || [];

    return objects;
  }

  async put(key: K, body: PutObjectCommandInput['Body']): Promise<PutObjectCommandOutput> {
    const response = await this.s3Client.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: body,
      })
    );

    return response;
  }

  async delete(key: K): Promise<void> {
    await this.s3Client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      })
    );
  }
}
