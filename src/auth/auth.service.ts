
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';

import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';

import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

import * as bcrypt from 'bcryptjs';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  // REGISTER
  async register(data: RegisterDto) {
    const existingUser =
      await this.usersService.findByUsername(data.username);

    if (existingUser) {
      throw new ConflictException(
        'Username already exists',
      );
    }

    const newUser = await this.usersService.createUser(
      data.username,
      data.password,
      'customer',
    );

    return {
      message: 'User registered successfully',
      user: newUser,
    };
  }

  // VALIDATE USER
  async validateUser(
    username: string,
    password: string,
  ) {
    const user =
      await this.usersService.findByUsername(username);

    if (!user) {
      throw new UnauthorizedException(
        'Invalid username or password',
      );
    }

    const passwordMatch = await bcrypt.compare(
      password,
      user.password,
    );

    if (!passwordMatch) {
      throw new UnauthorizedException(
        'Invalid username or password',
      );
    }

    return {
      id: user.id,
      username: user.username,
      role: user.role,
    };
  }

  // LOGIN
  async login(data: LoginDto) {
    const user = await this.validateUser(
      data.username,
      data.password,
    );

    const payload = {
      sub: user.id,
      username: user.username,
      role: user.role,
    };

    const accessToken =
      await this.jwtService.signAsync(payload);

    return {
      message: 'Login successful',
      access_token: accessToken,
      user,
    };
  }

  // GET PROFILE
  async getProfile(id: number) {
    return this.usersService.findById(id);
  }
}
