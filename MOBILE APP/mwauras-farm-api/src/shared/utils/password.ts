import bcrypt from 'bcryptjs';
import { BCRYPT_ROUNDS } from '../../config/constants';

export const hashPassword = (plain: string): Promise<string> => bcrypt.hash(plain, BCRYPT_ROUNDS);

export const verifyPassword = (plain: string, hash: string): Promise<boolean> => bcrypt.compare(plain, hash);
