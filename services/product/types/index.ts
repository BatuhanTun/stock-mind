export interface Product {
  id: string;
  name: string;
  quantity: number;
  price: number;
}

export interface ProductWithImage extends Product {
  imageUrl?: string;
}

export interface ProductRecord extends Product {
  catalogPk: string;
}

export interface ProductPage {
  items: ProductWithImage[];
  nextCursor: string | null;
}
