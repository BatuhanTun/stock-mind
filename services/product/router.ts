import { raw, Router } from 'express';
import { DynamoDBDocument } from '@aws-sdk/lib-dynamodb';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';

import { DynamoDBRepository } from '@rps/repository/dynamodb-repository';
import { S3Storage } from '@rps/filestorage/s3-storage';

import { ProductService } from './service';
import { ProductController } from './controller';
import { ProductRecord } from './types';
import { PRODUCT_TABLE } from './catalog';
import { createAuthenticateMiddleware, JwtService } from '@rps/auth';

const router = Router();

// DynamoDB Client
const client = new DynamoDBClient({});
const ddb = DynamoDBDocument.from(client);
const s3 = new S3Client({});

// Repository instance
const productRepository = new DynamoDBRepository<string, Omit<ProductRecord, 'id'>>(ddb, PRODUCT_TABLE);
const productFileStorage = new S3Storage<string>(s3, process.env.PRODUCT_IMAGE_BUCKET || 'products');

// Service + Controller instance
const productService = new ProductService(productRepository, productFileStorage);
const productController = new ProductController(productService);
const jwtService = new JwtService(process.env.JWT_SECRET || '', '1h');
const authenticate = createAuthenticateMiddleware(jwtService);

// Routes
router.get('/products', authenticate, productController.getProducts);
router.post('/products', authenticate, productController.createProduct);
router.put('/products/:id', authenticate, productController.updateProduct);
router.patch('/products/:id', authenticate, productController.partialUpdateProduct);
router.delete('/products/:id', authenticate, productController.deleteProduct);
router.post(
  '/products/:id/image',
  authenticate,
  raw({ type: 'image/*', limit: '10mb' }),
  productController.uploadProductImage
);

export default router;
