import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from './db';

const JWT_SECRET = 'dvd_secret_key_99'; // В реална среда това се пази в .env

export const registerUser = async (name: string, email: string, password: string) => {
    // 1. Хешираме паролата (никога не пази пароли в чист текст!)
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, 10);

    // 2. Записваме в базата
    const query = 'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, email';
    const values = [name, email, hashedPassword];

    const result = await pool.query(query, values);
    return result.rows[0];
};