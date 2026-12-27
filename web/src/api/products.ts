import { createAuthenticatedRequest } from './client';

export interface Product {
  id: string;
  name: string;
  quantity: number;
  price: number;
  imageUrl?: string;
}

export type ProductInput = Pick<Product, 'name' | 'quantity' | 'price'>;

export interface ProductPage {
  items: Product[];
  nextCursor: string | null;
}

const apiBaseUrl = import.meta.env.VITE_PRODUCT_API_BASE_URL || '/api';
const request = createAuthenticatedRequest(apiBaseUrl, 'Product request failed.');

export const getProducts = ({
  search = '',
  locale = 'tr',
  cursor,
  signal,
}: { search?: string; locale?: 'tr' | 'en'; cursor?: string; signal?: AbortSignal } = {}) => {
  const query = new URLSearchParams({ limit: '12' });
  if (search) {
    query.set('search', search);
    query.set('locale', locale);
  }
  if (cursor) query.set('cursor', cursor);
  return request<ProductPage>(`/products?${query}`, { signal });
};

export const createProduct = (product: ProductInput) =>
  request<Product>('/products', {
    method: 'POST',
    body: JSON.stringify(product),
  });

export const updateProduct = (id: string, product: ProductInput) =>
  request<Product>(`/products/${id}`, {
    method: 'PUT',
    body: JSON.stringify(product),
  });

export const deleteProduct = (id: string) =>
  request<void>(`/products/${id}`, {
    method: 'DELETE',
  });
