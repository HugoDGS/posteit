import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CommuneDto {
  @ApiProperty({ description: 'Distingue les homonymes.', example: '42' })
  department!: string;

  @ApiProperty({ example: '42218' })
  inseeCode!: string;

  @ApiProperty({ example: 'Saint-Étienne' })
  name!: string;
}

export class SearchCommunesQueryDto {
  @ApiPropertyOptional({ default: 10, maximum: 20, minimum: 1 })
  @IsInt({ message: 'De 1 à 20 communes par recherche.' })
  @IsOptional()
  @Max(20, { message: 'De 1 à 20 communes par recherche.' })
  @Min(1, { message: 'De 1 à 20 communes par recherche.' })
  @Type(() => Number)
  limit?: number;

  @ApiProperty({ description: 'Début du nom, ou code INSEE.', example: 'saint-é' })
  @IsString({ message: 'La recherche doit faire de 2 à 100 caractères.' })
  @Length(2, 100, { message: 'La recherche doit faire de 2 à 100 caractères.' })
  q!: string;
}
