import IdGenerator from '@rps/idgen';
import Repository from '@rps/repository';
import FileStorage from '@rps/filestorage';
import Ajv, { Schema } from 'ajv';
import { Product, ProductPage, ProductRecord } from './types';
import { ProductSchema } from './schemas';
import { PRODUCT_CATALOG_INDEX, PRODUCT_CATALOG_KEY } from './catalog';

interface ProductPageOptions {
  search: string;
  locale: 'tr' | 'en';
  limit: number;
  cursor?: string;
}

const productWithId = ({ name, quantity, price }: Omit<Product, 'id'>, id: string): Product => ({
  id,
  name,
  quantity,
  price,
});

export class ProductService {
  private idGen: IdGenerator;
  private ajv: Ajv;

  constructor(
    private readonly productStorage: Repository<string, Omit<ProductRecord, 'id'>>,
    private readonly productFileStorage: FileStorage<string>
  ) {
    this.idGen = IdGenerator.create();
    this.ajv = new Ajv();
  }

  static validate<T>(schema: Schema, body: Partial<T>, ajv: Ajv): void {
    const validate = ajv.compile(schema);
    const valid = validate(body);
    if (!valid && validate.errors) throw new Error(`Validation error: ${ajv.errorsText(validate.errors)}`);
  }

  async getProducts({ search, locale, limit, cursor }: ProductPageOptions): Promise<ProductPage> {
    const query = search.trim().normalize().toLocaleLowerCase(locale);
    const products: Product[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;

    if (cursor !== undefined) {
      const id = Buffer.from(cursor, 'base64url').toString('utf8');
      if (!id || Buffer.byteLength(id) > 1024 || Buffer.from(id).toString('base64url') !== cursor) {
        throw new Error('Validation error: Invalid product cursor');
      }
      exclusiveStartKey = { id, catalogPk: PRODUCT_CATALOG_KEY };
    }

    do {
      const result = await this.productStorage.query({
        IndexName: PRODUCT_CATALOG_INDEX,
        KeyConditionExpression: '#catalogPk = :catalog',
        ExpressionAttributeNames: { '#catalogPk': 'catalogPk' },
        ExpressionAttributeValues: { ':catalog': PRODUCT_CATALOG_KEY },
        ScanIndexForward: false,
        Limit: query ? 100 : limit + 1 - products.length,
        ExclusiveStartKey: exclusiveStartKey,
      });
      for (const product of (result.Items ?? []) as Product[]) {
        if (
          !query ||
          (typeof product.name === 'string' && product.name.normalize().toLocaleLowerCase(locale).includes(query))
        ) {
          products.push(productWithId(product, product.id));
          if (products.length > limit) break;
        }
      }
      exclusiveStartKey = result.LastEvaluatedKey;
    } while (exclusiveStartKey && products.length <= limit);

    const page = products.slice(0, limit);
    const nextCursor = products.length > limit ? Buffer.from(page[page.length - 1].id).toString('base64url') : null;
    if (page.length === 0) return { items: [], nextCursor };
    const productImages = new Set(await this.productFileStorage.list('products/'));
    const items = await Promise.all(
      page.map(async (product) => {
        const imageKey = `products/${product.id}`;
        const imageUrl = productImages.has(imageKey) ? await this.productFileStorage.getSignedUrl(imageKey) : undefined;
        return { ...product, imageUrl };
      })
    );
    return { items, nextCursor };
  }

  async createProduct(productData: Omit<Product, 'id'>): Promise<Product> {
    ProductService.validate<Product>(
      { ...ProductSchema, required: ['name', 'price', 'quantity'] },
      productData,
      this.ajv
    );

    const productId = this.idGen.generate().toString('hex');

    const createdProduct = await this.productStorage.put({ ...productData, catalogPk: PRODUCT_CATALOG_KEY }, productId);
    return productWithId(createdProduct, productId);
  }

  async uploadProductImage(productId: string, fileBuffer: Buffer): Promise<string> {
    const fileKey = `products/${productId}`;
    await this.productFileStorage.put(fileKey, fileBuffer);
    return await this.productFileStorage.getSignedUrl(fileKey);
  }

  async updateProduct(productId: string, updateData: Omit<Product, 'id'>): Promise<Product> {
    ProductService.validate<Product>(
      { ...ProductSchema, required: ['name', 'price', 'quantity'] },
      updateData,
      this.ajv
    );

    const updatedProduct = await this.productStorage.put({ ...updateData, catalogPk: PRODUCT_CATALOG_KEY }, productId);
    return productWithId(updatedProduct, productId);
  }

  async partialUpdateProduct(productId: string, updateData: Partial<Omit<Product, 'id'>>): Promise<Product> {
    ProductService.validate<Product>({ ...ProductSchema, required: [] }, updateData, this.ajv);

    const updatedProduct = await this.productStorage.patch(productId, {
      ...updateData,
      catalogPk: PRODUCT_CATALOG_KEY,
    });
    return productWithId(updatedProduct, productId);
  }

  async deleteProduct(productId: string): Promise<void> {
    await this.productStorage.delete(productId);
    await this.productFileStorage.delete(`products/${productId}`);
  }
}
