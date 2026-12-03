import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  Matches,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '@placecampus/shared-types';

export class RegisterDto {
  @ApiProperty({ example: 'John Doe', description: 'Full name of the user' })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({ example: 'john@example.com', description: 'Email address' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({
    example: 'password123',
    description: 'Password, minimum 8 characters',
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  password: string;
}

export class RecruiterRegisterDto extends RegisterDto {
  @ApiProperty({ example: 'Northstar Technologies', description: 'Recruiter company or organization' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  companyName: string;
}

export class LoginDto {
  @ApiProperty({ example: 'john@example.com', description: 'Email address' })
  @IsEmail()
  @IsNotEmpty()
  email: string;

  @ApiProperty({ example: 'password123', description: 'Password' })
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class ChangePasswordDto {
  @ApiProperty({ description: 'The current account password' })
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @ApiProperty({
    description: 'New password (12–128 characters)',
    minLength: 12,
    maxLength: 128,
  })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  @Matches(/[A-Z]/, { message: 'Password must contain an uppercase letter.' })
  @Matches(/[a-z]/, { message: 'Password must contain a lowercase letter.' })
  @Matches(/[0-9]/, { message: 'Password must contain a number.' })
  @Matches(/[^A-Za-z0-9]/, { message: 'Password must contain a special character.' })
  newPassword: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Single-use password reset token' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  token: string;

  @ApiProperty({ description: 'New password (12–128 characters)', minLength: 12, maxLength: 128 })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  @Matches(/[A-Z]/, { message: 'Password must contain an uppercase letter.' })
  @Matches(/[a-z]/, { message: 'Password must contain a lowercase letter.' })
  @Matches(/[0-9]/, { message: 'Password must contain a number.' })
  @Matches(/[^A-Za-z0-9]/, { message: 'Password must contain a special character.' })
  newPassword: string;

  @ApiProperty({ description: 'Repeat the new password' })
  @IsString()
  @IsNotEmpty()
  confirmPassword: string;
}

export class SetActiveRoleDto {
  @ApiProperty({
    enum: Object.values(UserRole),
    example: UserRole.FACULTY,
    description: 'One of the signed-in user\'s own role assignments',
  })
  @IsIn(Object.values(UserRole))
  role: UserRole;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'john@example.com', description: 'Email address' })
  @IsEmail()
  @IsNotEmpty()
  email: string;
}
