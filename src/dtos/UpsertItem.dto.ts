import { IsInt, IsNotEmpty, IsNumber, IsPositive, IsString, MaxLength, Min } from 'class-validator';
import { Expose } from 'class-transformer';

export class UpsertItemDto {
  @Expose()
  @IsString()
  @IsNotEmpty({ message: 'itemId is required' })
  @MaxLength(100)
  itemId!: string;

  @Expose()
  @IsString()
  @IsNotEmpty({ message: 'name is required' })
  @MaxLength(200)
  name!: string;

  @Expose()
  @IsString()
  @IsNotEmpty({ message: 'category is required' })
  @MaxLength(100)
  category!: string;

  @Expose()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'price must be a number with at most 2 decimal places' })
  @IsPositive({ message: 'price must be a positive number' })
  price!: number;

  @Expose()
  @IsInt({ message: 'quantity must be a whole number' })
  @Min(1, { message: 'quantity must be at least 1' })
  quantity!: number;
}
