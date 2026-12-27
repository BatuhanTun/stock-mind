export const ProductSchema = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    quantity: { type: 'number' },
    price: { type: 'number' },
  },
  required: ['name', 'quantity', 'price'],
  additionalProperties: false,
};
