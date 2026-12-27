import { Request, Response } from 'express';
import { ProductService } from './service';

const getErrorStatus = (error: unknown): number =>
  error instanceof Error && error.message.startsWith('Validation error:') ? 400 : 500;

export class ProductController {
  private productService: ProductService;

  constructor(productService: ProductService) {
    this.productService = productService;
  }

  getProducts = async (req: Request, res: Response) => {
    try {
      const { search = '', locale = 'tr', limit = '12', cursor } = req.query;
      if (typeof search !== 'string') return res.status(400).json({ error: 'Invalid product search' });
      if (locale !== 'tr' && locale !== 'en') return res.status(400).json({ error: 'Invalid search locale' });
      if (typeof limit !== 'string' || !/^\d{1,2}$/.test(limit) || Number(limit) < 1 || Number(limit) > 50) {
        return res.status(400).json({ error: 'Product page size must be between 1 and 50' });
      }
      if (cursor !== undefined && (typeof cursor !== 'string' || !/^[A-Za-z0-9_-]{1,1366}$/.test(cursor))) {
        return res.status(400).json({ error: 'Invalid product cursor' });
      }

      const products = await this.productService.getProducts({ search, locale, limit: Number(limit), cursor });
      return res.status(200).json(products);
    } catch (error) {
      res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  createProduct = async (req: Request, res: Response) => {
    try {
      const newProduct = await this.productService.createProduct(req.body);
      res.status(201).json(newProduct);
    } catch (error) {
      res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  uploadProductImage = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      if (typeof id !== 'string') return res.status(400).json({ error: 'Invalid product ID' });
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'No image uploaded' });
      }

      const imageUrl = await this.productService.uploadProductImage(id, req.body);
      res.status(200).json({ imageUrl });
    } catch (error) {
      res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  updateProduct = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      if (typeof id !== 'string') return res.status(400).json({ error: 'Invalid product ID' });

      const updatedProduct = await this.productService.updateProduct(id, req.body);
      return res.status(200).json(updatedProduct);
    } catch (error) {
      res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  partialUpdateProduct = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      if (typeof id !== 'string') return res.status(400).json({ error: 'Invalid product ID' });

      const updatedProduct = await this.productService.partialUpdateProduct(id, req.body);
      return res.status(200).json(updatedProduct);
    } catch (error) {
      res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  deleteProduct = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      if (typeof id !== 'string') return res.status(400).json({ error: 'Invalid product ID' });

      await this.productService.deleteProduct(id);
      res.status(204).send();
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };
}
