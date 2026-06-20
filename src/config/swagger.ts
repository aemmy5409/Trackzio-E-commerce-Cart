import swaggerJsdoc from 'swagger-jsdoc';
import path from 'path';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Trackzio Cart API',
      version: '1.0.0',
      description: 'Production-ready E-Commerce Shopping Cart Engine with tiered promotional pricing.',
    },
    components: {
      schemas: {
        ApiResponse: {
          type: 'object',
          properties: {
            statusCode: { type: 'integer', example: 200 },
            message:    { type: 'string',  example: 'Success' },
            data:       { nullable: true },
          },
        },
        CreateUserInput: {
          type: 'object',
          required: ['name', 'email'],
          properties: {
            name:  { type: 'string', maxLength: 100, example: 'Ada Lovelace' },
            email: { type: 'string', format: 'email', example: 'ada@example.com' },
          },
        },
        User: {
          type: 'object',
          properties: {
            userId:    { type: 'string', example: '550e8400-e29b-41d4-a716-446655440000' },
            name:      { type: 'string', example: 'Ada Lovelace' },
            email:     { type: 'string', example: 'ada@example.com' },
            createdAt: { type: 'string', format: 'date-time' },
          },
        },
        UpsertItemInput: {
          type: 'object',
          required: ['itemId', 'name', 'category', 'price', 'quantity'],
          properties: {
            itemId:   { type: 'string', maxLength: 100, example: 'SKU-001' },
            name:     { type: 'string', maxLength: 200, example: 'Wireless Keyboard' },
            category: { type: 'string', maxLength: 100, example: 'Electronics' },
            price:    { type: 'number', minimum: 0.01, example: 49.99 },
            quantity: { type: 'integer', minimum: 1, example: 2 },
          },
        },
        CartItem: {
          type: 'object',
          properties: {
            itemId:   { type: 'string' },
            name:     { type: 'string' },
            category: { type: 'string' },
            price:    { type: 'number' },
            quantity: { type: 'integer' },
            addedAt:  { type: 'string', format: 'date-time' },
          },
        },
        Cart: {
          type: 'object',
          properties: {
            cartId:    { type: 'string' },
            userId:    { type: 'string' },
            status:    { type: 'string', enum: ['active', 'checked_out'] },
            itemCount: { type: 'integer' },
            items:     { type: 'array', items: { $ref: '#/components/schemas/CartItem' } },
            expiresAt: { type: 'string', format: 'date-time' },
            updatedAt: { type: 'string', format: 'date-time' },
          },
        },
        Promotion: {
          type: 'object',
          properties: {
            type:        { type: 'string', enum: ['tier', 'diversity', 'cap'] },
            name:        { type: 'string' },
            rate:        { type: 'number' },
            description: { type: 'string' },
          },
        },
        CheckoutSummary: {
          type: 'object',
          properties: {
            cartId:            { type: 'string' },
            userId:            { type: 'string' },
            checkedOutAt:      { type: 'string', format: 'date-time' },
            itemCount:         { type: 'integer' },
            subtotal:          { type: 'number' },
            tier:              { type: 'string', enum: ['Bronze', 'Silver', 'Gold', 'Platinum'] },
            tierDiscount:      { type: 'number' },
            uniqueCategories:  { type: 'array', items: { type: 'string' } },
            diversityBonus:    { type: 'number' },
            totalDiscountRate: { type: 'number' },
            discountAmount:    { type: 'number' },
            total:             { type: 'number' },
            appliedPromotions: { type: 'array', items: { $ref: '#/components/schemas/Promotion' } },
          },
        },
        ValidationError: {
          type: 'object',
          properties: {
            statusCode: { type: 'integer', example: 400 },
            message:    { type: 'string',  example: 'Validation failed' },
            data: {
              type: 'object',
              properties: {
                errors: { type: 'array', items: { type: 'string' }, example: ['name is required'] },
              },
            },
          },
        },
      },
    },
  },
  apis: [
    path.join(__dirname, '../routes/*.ts'),
    path.join(__dirname, '../routes/*.js'),
  ],
};

export const swaggerSpec = swaggerJsdoc(options);
