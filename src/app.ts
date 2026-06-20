import 'reflect-metadata';
import dotenv from 'dotenv';
dotenv.config();

import express, { Request, Response, NextFunction } from 'express';
import swaggerUi from 'swagger-ui-express';
import connectDB from './config/db';
import { swaggerSpec } from './config/swagger';
import responseFormatter from './middleware/responseFormatter';
import { generalLimiter } from './middleware/rateLimiter';
import userRoutes from './routes/user.routes';
import cartRoutes from './routes/cart.routes';

const app = express();

connectDB().catch((err: Error) => {
  console.error('Database connection failed:', err.message);
  process.exit(1);
});

app.use(express.json());
app.use(responseFormatter);
app.use(generalLimiter);

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use('/api/users', userRoutes);
app.use('/api/carts', cartRoutes);

app.get('/health', (_req: Request, res: Response) =>
  res.json({ statusCode: 200, message: 'OK', data: { timestamp: new Date().toISOString() } })
);

app.use((_req: Request, res: Response) => {
  res.sendError(404, 'Route not found.');
});

app.use((err: NodeJS.ErrnoException & { name?: string; errors?: Record<string, { message: string }>; keyValue?: Record<string, unknown>; code?: number }, _req: Request, res: Response, _next: NextFunction) => {
  if (err.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((e) => e.message);
    res.sendError(400, 'Validation failed', details);
    return;
  }
  if (err.name === 'CastError') {
    res.sendError(400, 'Invalid data format.');
    return;
  }
  if (err.code === 11000 && err.keyValue) {
    const field = Object.keys(err.keyValue)[0];
    res.sendError(409, `Duplicate value for ${field}.`);
    return;
  }
  console.error(err);
  res.sendError(500, 'Internal server error.');
});

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

export default app;
