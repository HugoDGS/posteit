import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { toDate } from '@posteit/contracts';
import { Role, type User } from '@posteit/contracts/identity';
import { IsEmail, IsIn, IsString, Length, MaxLength, ValidateIf } from 'class-validator';

/** Rôles qu'une inscription peut choisir : admin est réservé au seed. */
const SELF_SERVICE_ROLES = ['candidate', 'recruiter'] as const;

export type RoleName = 'admin' | 'candidate' | 'recruiter';

const ROLE_NAMES = new Map<Role, RoleName>([
  [Role.ROLE_ADMIN, 'admin'],
  [Role.ROLE_CANDIDATE, 'candidate'],
  [Role.ROLE_RECRUITER, 'recruiter'],
]);

export class LoginDto {
  @ApiProperty({ example: 'ada@example.org' })
  @IsString()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ format: 'password' })
  @IsString()
  @MaxLength(128)
  password!: string;
}

export class UserDto {
  @ApiProperty({ description: 'Admin de son entreprise : invite et retire les recruteurs.' })
  companyAdmin!: boolean;

  @ApiProperty({
    description: 'Entreprise du recruteur ; null pour un candidat ou un admin.',
    example: '6b17d8f55a4f89216edec420',
    nullable: true,
    type: String,
  })
  companyId!: null | string;

  @ApiProperty({ example: '2026-12-08T10:00:00.000Z', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ example: 'ada@example.org' })
  email!: string;

  @ApiProperty()
  emailVerified!: boolean;

  @ApiProperty({ example: '6b17d8f55a4f89216edec419' })
  id!: string;

  @ApiProperty({ example: 'Ada Lovelace' })
  name!: string;

  @ApiProperty({ enum: ['admin', 'candidate', 'recruiter'] })
  role!: RoleName;
}

export class LoginResponseDto {
  @ApiProperty({ description: 'JWT EdDSA, à envoyer en « Authorization: Bearer … ».' })
  accessToken!: string;

  @ApiProperty({ description: 'Durée de validité du jeton, en secondes.', example: 900 })
  expiresIn!: number;

  @ApiProperty({ example: 'Bearer' })
  tokenType!: 'Bearer';

  @ApiProperty({ type: UserDto })
  user!: UserDto;
}

// Mêmes limites que identity.proto : la gateway refuse tôt, identity revérifie.
export class RegisterDto {
  @ApiPropertyOptional({
    description:
      "Obligatoire pour un recruteur : l'entreprise qu'il crée, et dont il devient l'admin. " +
      'Interdit pour un candidat.',
    example: 'Analytical Engines',
    maxLength: 100,
    minLength: 1,
  })
  @IsString({ message: 'Le nom de l’entreprise est obligatoire pour un recruteur.' })
  @Length(1, 100, { message: 'Le nom de l’entreprise doit faire de 1 à 100 caractères.' })
  // Vérifié s'il est requis (recruteur) ou s'il est donné. Le refus d'une
  // entreprise pour un candidat vient d'identity, avec son message.
  @ValidateIf((dto: RegisterDto) => dto.role === 'recruiter' || dto.companyName !== undefined)
  companyName?: string;

  @ApiProperty({ example: 'ada@example.org', maxLength: 254 })
  @IsEmail({}, { message: 'Email invalide.' })
  email!: string;

  @ApiProperty({ example: 'Ada Lovelace', maxLength: 100, minLength: 1 })
  @IsString()
  @Length(1, 100, { message: 'Le nom doit faire de 1 à 100 caractères.' })
  name!: string;

  @ApiProperty({ format: 'password', maxLength: 128, minLength: 12 })
  @IsString()
  @Length(12, 128, { message: 'Le mot de passe doit faire de 12 à 128 caractères.' })
  password!: string;

  @ApiProperty({ enum: SELF_SERVICE_ROLES })
  @IsIn(SELF_SERVICE_ROLES, { message: 'Rôle interdit : candidate ou recruiter uniquement.' })
  role!: (typeof SELF_SERVICE_ROLES)[number];
}

export function toRole(name: RegisterDto['role']): Role {
  return name === 'candidate' ? Role.ROLE_CANDIDATE : Role.ROLE_RECRUITER;
}

/** Réponse publique : jamais le hash, et un rôle lisible. */
export function toUserDto(user: undefined | User): UserDto {
  const createdAt = toDate(user?.createdAt);
  // grpc-js rend null, et non undefined, pour un message absent.
  const role = user ? ROLE_NAMES.get(user.role) : undefined;

  // identity rend toujours un utilisateur complet : sinon, c'est un bug à remonter en 500.
  if (!user || !createdAt || !role) {
    throw new Error('Réponse d’identity incomplète');
  }

  return Object.assign(new UserDto(), {
    companyAdmin: user.companyAdmin,
    // null et non undefined : la clé reste dans le JSON, le front n'a pas à deviner.
    // eslint-disable-next-line unicorn/no-null -- voir ci-dessus
    companyId: user.companyId === '' ? null : user.companyId,
    createdAt: createdAt.toISOString(),
    email: user.email,
    emailVerified: user.emailVerified,
    id: user.id,
    name: user.name,
    role,
  });
}
