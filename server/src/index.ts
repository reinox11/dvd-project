import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Pool } from 'pg';
import path from 'path';
import multer from 'multer';
import nodemailer from 'nodemailer'; 
import fs from 'fs';
import bcrypt from 'bcrypt'; // 🔥 ДОБАВЕН ИМПОРТ ЗА BCRYPT

dotenv.config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

const app = express();
const PORT: number = Number(process.env.PORT) || 5000;

// 🔥 ТУК ДОБАВЯМЕ ЛИНКА ОТ .ENV
const clientUrl = process.env.CLIENT_URL;

const allowedOrigins = [
    process.env.CLIENT_URL?.trim(),
    'http://localhost:3000',
    'http://127.0.0.1:3000'
].filter((origin): origin is string => Boolean(origin));

app.use(cors({
    origin: allowedOrigins,
    credentials: true
}));

app.use(express.json());


// ---------------------------------------------------------
// 📧 CONFIGURATION: NODEMAILER (ЗАЩИТЕН)
// ---------------------------------------------------------
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER, // 🔥 Взима мейла от .env
        pass: process.env.EMAIL_PASS  // 🔥 Взима тайната парола от .env
    }
});

// Проверка на връзката с имейл сървъра при старт
transporter.verify((error, success) => {
    if (error) {
        console.log("❌ Email server error:", error);
    } else {
        console.log("✅ Email server is ready to send messages");
    }
});

// --- БЛОК ЗА MULTER ---

// 1. Пътища до папките
const uploadPath = path.join(process.cwd(), 'uploads');
const rentalsPath = path.join(uploadPath, 'rentals');

// 2. Автоматично създаване на папките, ако липсват
if (!fs.existsSync(uploadPath)) fs.mkdirSync(uploadPath, { recursive: true });
if (!fs.existsSync(rentalsPath)) fs.mkdirSync(rentalsPath, { recursive: true });

// 3. Умна конфигурация на хранилището
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        // Ако в URL-а на заявката има думата 'return', пращаме в /rentals
        if (req.originalUrl.includes('return')) {
            cb(null, rentalsPath);
        } else {
            cb(null, uploadPath);
        }
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});

const upload = multer({ storage: storage });

// Сервиране на статичните файлове (за да ги виждаш в браузъра)
app.use('/uploads', express.static(uploadPath));

// --- КРАЙ НА ЗАМЯНАТА ---

const handleError = (res: Response, err: unknown, message: string) => {
    console.error(`❌ ${message}:`, err);
    res.status(500).json({ error: err instanceof Error ? err.message : "Unknown error" });
};

// АДМИН КОНТРОЛА ОТНОСНО ВРЪЩАНИЯТА НА ФИЛМИ И ДИСКОВЕ 

app.get('/admin/active-rentals', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT ul.*, p.title, u.name as user_name 
             FROM user_library ul 
             JOIN products p ON ul.product_id = p.id 
             JOIN users u ON LOWER(ul.user_email) = LOWER(u.email)
             WHERE ul.purchase_type = 'rent' AND ul.status = 'active'
             ORDER BY ul.due_date ASC`
        );
        res.json(result.rows);
    } catch (err) { handleError(res, err, "Admin rentals error"); }
});

// 🔥 МАРШРУТ ЗА АДМИНИСТРАТОРА: ВИЖ ПРЕСРОЧЕНИТЕ НАЕМИ
app.get('/admin/overdue-rentals', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT ul.*, p.title, u.name as user_name, u.email as user_email
             FROM user_library ul 
             JOIN products p ON ul.product_id = p.id 
             JOIN users u ON LOWER(ul.user_email) = LOWER(u.email)
             WHERE ul.purchase_type = 'rent' 
               AND ul.status = 'active' 
               AND ul.due_date < NOW() -- Проверява дали крайният срок е минал
             ORDER BY ul.due_date ASC`
        );
        res.json(result.rows);
    } catch (err) {
        handleError(res, err, "Error fetching overdue rentals");
    }
});

// 1. Маршрут за админа да вижда ВСИЧКИ чакащи заявки за връщане
app.get('/admin/pending-returns', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT ul.id as rental_id, ul.user_email, ul.status, ul.return_image_url, ul.return_date,
                    p.title, p.image_url as product_image
             FROM user_library ul 
             JOIN products p ON ul.product_id = p.id 
             WHERE ul.status = 'return_pending'
             ORDER BY ul.return_date ASC`
        );
        res.json(result.rows);
    } catch (err) { 
        handleError(res, err, "Грешка при взимане на чакащи връщания"); 
    }
});

// 2. Маршрут за админа да ОДОБРЯВА или ОТХВЪРЛЯ връщането
app.patch('/admin/process-return-request/:rentalId', async (req, res) => {
    const { rentalId } = req.params;
    const { action, reason } = req.body; // 🔥 ДОБАВЕНО: Взимаме и reason (причината) от фронтенда

    try {
        if (action === 'approve') {
            await pool.query(
                "UPDATE user_library SET status = 'returned' WHERE id = $1",
                [rentalId]
            );
            res.json({ message: "Връщането е одобрено успешно!" });
        } else if (action === 'reject') {
            // 🔥 ПРОМЯНА: Статусът вече става 'rejected', и записваме причината!
            await pool.query(
                "UPDATE user_library SET status = 'rejected', return_reason = $2, return_image_url = null WHERE id = $1",
                [rentalId, reason || null]
            );
            res.json({ message: "Заявката е отхвърлена. Потребителят ще трябва да прати нова снимка." });
        } else {
            res.status(400).json({ error: "Невалидно действие." });
        }
    } catch (err) {
        handleError(res, err, "Грешка при обработка на заявката за връщане");
    }
});

// Маршрут за връщане на филм със снимка за доказателство
app.post('/library/return/:rentalId', upload.single('return_image'), async (req, res) => {
    const { rentalId } = req.params;
    const fileName = req.file ? req.file.filename : null;

    if (!fileName) {
        return res.status(400).json({ error: "Трябва да прикачите снимка на продукта при връщане." });
    }

    try {
        // 1. Обновяваме статуса на 'pending' и записваме името на снимката
        const result = await pool.query(
            `UPDATE user_library 
             SET status = 'return_pending', 
                 return_image_url = $1, 
                 return_date = NOW() 
             WHERE id = $2 
             RETURNING *`,
            [fileName, rentalId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Наемът не е намерен." });
        }

        res.json({
            message: "Заявката за връщане е изпратена! Админ ще я прегледа.",
            rental: result.rows[0]
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при обработка на връщането." });
    }
});


// Синхронизирахме името на маршрута с това, което вика фронтенда (/library/claim-deposit)
app.post('/library/claim-deposit/:id', async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query(
            "UPDATE user_library SET status = 'completed', deposit_amount = 0 WHERE id = $1",
            [id]
        );
        
        res.json({ message: "Депозитът е възстановен успешно!" });
    } catch (err: unknown) {
        console.error("Грешка при връщане на депозит:", err);

        if (err instanceof Error) {
            res.status(500).json({ error: err.message });
        } else {
            res.status(500).json({ error: "Възникна неочаквана грешка при базата данни." });
        }
    }
});
// ---------------------------------------------------------
// 🚀 ПРОДУКТИ И АВТЕНТИКАЦИЯ
// ---------------------------------------------------------

app.get('/products', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM products ORDER BY id ASC');
        res.json(result.rows);
    } catch (err) { handleError(res, err, "Database error"); }
});

app.get('/products/:id', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM products WHERE id = $1', [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Филмът не е намерен" });
        }
        res.json(result.rows[0]);
    } catch (err) { handleError(res, err, "Fetch single product error"); }
});

app.post('/products', upload.single('image'), async (req, res) => {
    try {
        const { title, description, price_buy, price_rent, category, trailer_url, stock_vhs, stock_dvd } = req.body;

        const categoryArray = typeof category === 'string' ? category.split(',') : category;
        const imageUrl = req.file ? req.file.filename : null;

        const result = await pool.query(
            "INSERT INTO products (title, description, price_buy, price_rent, image_url, category, trailer_url, stock_vhs, stock_dvd) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *",
            [title, description, price_buy, price_rent, imageUrl, categoryArray, trailer_url, stock_vhs || 0, stock_dvd || 0]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error("Грешка при POST /products:", err);
        res.status(500).json({ error: "Грешка при добавяне на филм" });
    }
});

// 🔥 НОВО: РЕДАКТИРАНЕ НА ФИЛМ (PUT)
app.put('/products/:id', upload.single('image'), async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, price_buy, price_rent, category, trailer_url, stock_vhs, stock_dvd } = req.body;

        const categoryArray = typeof category === 'string' ? category.split(',') : category;
        let imageUrl = req.body.image_url;
        if (req.file) imageUrl = req.file.filename;

        const result = await pool.query(
            "UPDATE products SET title = $1, description = $2, price_buy = $3, price_rent = $4, image_url = $5, category = $6, trailer_url = $7, stock_vhs = $8, stock_dvd = $9 WHERE id = $10 RETURNING *",
            [title, description, price_buy, price_rent, imageUrl, categoryArray, trailer_url, stock_vhs, stock_dvd, id]
        );

        if (result.rows.length === 0) return res.status(404).json({ error: "Филмът не е намерен" });
        res.json(result.rows[0]);
    } catch (err) {
        handleError(res, err, "Грешка при обновяване на филм");
    }
}); 

// 🔥 НОВО: ИЗТРИВАНЕ НА ФИЛМ (DELETE)
app.delete('/products/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query("DELETE FROM products WHERE id = $1", [id]);
        res.json({ message: "Успешно изтрит филм" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при изтриване на филм" });
    }
});

// 🔥 НОВО: МАРШРУТ ЗА БЪРЗА ПРОМЯНА НА СКЛАД НА ФИЛМИ (PATCH)
app.patch('/products/:id/stock', async (req, res) => {
    const { id } = req.params;
    const { newStock, type } = req.body; // Вземаме новата стойност и типа (dvd или vhs)

    // Проверка за сигурност - коя колона ще обновяваме
    const column = type === 'vhs' ? 'stock_vhs' : 'stock_dvd';

    try {
        const result = await pool.query(
            `UPDATE products SET ${column} = $1 WHERE id = $2 RETURNING stock_vhs, stock_dvd`,
            [newStock, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Продуктът не е намерен" });
        }

        res.json({
            message: "Складът е обновен!",
            stock_vhs: result.rows[0].stock_vhs,
            stock_dvd: result.rows[0].stock_dvd
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Грешка при PATCH склад" });
    }
});

// 🔥 МАРШРУТ ЗА СКЛАД НА ТЕХНИКА (HARDWARE)
app.patch('/hardware/:id/stock', async (req, res) => {
    const { id } = req.params;
    const { newStock } = req.body;

    try {
        const result = await pool.query(
            'UPDATE hardware SET stock = $1 WHERE id = $2 RETURNING stock',
            [newStock, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Техниката не е намерена" });
        }

        res.json({ message: "Успешно обновена техника", stock: result.rows[0].stock });
    } catch (err) {
        console.error("Грешка при промяна на склад хардуер:", err);
        res.status(500).json({ error: "Грешка в базата данни" });
    }
});

// 🔥 РЕДАКТИРАНЕ НА ТЕХНИКА (PUT)
app.put('/hardware/:id', upload.single('image'), async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, price, category, stock } = req.body;

        // Логика за запазване на старата снимка
        let imageUrl = req.body.image_url;
        if (req.file) imageUrl = req.file.filename;

        const result = await pool.query(
            "UPDATE hardware SET title = $1, description = $2, price = $3, category = $4, image_url = $5, stock = $6 WHERE id = $7 RETURNING *",
            [title, description, price, category, imageUrl, stock, id]
        );

        if (result.rows.length === 0) return res.status(404).json({ error: "Не е намерено" });
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при обновяване на техника" });
    }
});

// 🔥 ИЗТРИВАНЕ НА ТЕХНИКА (DELETE)
app.delete('/hardware/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query("DELETE FROM hardware WHERE id = $1", [id]);
        res.json({ message: "Успешно изтрита техника" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при изтриване" });
    }
});

// 🔥 ПРОМЕНЕН МАРШРУТ ЗА РЕГИСТРАЦИЯ
app.post('/register', async (req: Request, res: Response) => {
    const { name, email, password } = req.body;
    try {
        const userCheck = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email]);
        if (userCheck.rows.length > 0) {
            return res.status(400).json({ error: "Този имейл вече е регистриран!" });
        }

        // 1. Дефинираме "солта" (salt). Повече рундове = по-сигурно, но по-бавно. 10 е стандарт.
        const saltRounds = 10;
        // 2. Хешираме паролата асинхронно
        const hashedPassword = await bcrypt.hash(password, saltRounds);

        // 3. Записваме ХЕШИРАНАТА парола в базата, а НЕ оригиналната
        const result = await pool.query(
            'INSERT INTO users (name, email, password, role) VALUES ($1, LOWER($2), $3, $4) RETURNING *',
            [name, email, hashedPassword, 'user']
        );

        res.json({ message: "Успешна регистрация!", user: result.rows[0] });
    } catch (err) {
        handleError(res, err, "Registration error");
    }
});

// 🔥 ПРОМЕНЕН МАРШРУТ ЗА ВХОД (ЛОГИН)
app.post('/login', async (req: Request, res: Response): Promise<any> => {
    const { email, password } = req.body;
    try {
        // 1. Първо намираме потребителя по имейл
        const result = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email]);
        
        // Ако няма такъв имейл, връщаме грешка
        if (result.rows.length === 0) {
            return res.status(401).json({ error: "Грешни данни" });
        }

        const user = result.rows[0];

        // 2. Сравняваме въведената парола с хешираната от базата данни
        const isPasswordValid = await bcrypt.compare(password, user.password);

        // Ако паролите не съвпадат, връщаме грешка
        if (!isPasswordValid) {
            return res.status(401).json({ error: "Грешни данни" });
        }

        // Ако всичко е наред, връщаме потребителя (може да помислиш за JWT токени тук в бъдеще)
        res.json({ user });
    } catch (err) { 
        handleError(res, err, "Login error"); 
    }
});

// ---------------------------------------------------------
// 💳 ПЛАТЕЖНИ МЕТОДИ
// ---------------------------------------------------------

app.get('/payments/methods/:email', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM payment_methods WHERE LOWER(user_email) = LOWER($1) ORDER BY id DESC',
            [req.params.email]
        );
        res.json(result.rows);
    } catch (err) { handleError(res, err, "Fetch cards error"); }
});

app.post('/payments/add', async (req, res) => {
    const { user_email, card_brand, card_holder, last_four, expiry_date } = req.body;
    try {
        await pool.query(
            'INSERT INTO payment_methods (user_email, card_brand, card_holder, last_four, expiry_date) VALUES (LOWER($1), $2, $3, $4, $5)',
            [user_email, card_brand, card_holder, last_four, expiry_date]
        );
        res.json({ message: "Картата е запазена успешно!" });
    } catch (err) { handleError(res, err, "Add card error"); }
});

app.delete('/payments/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM payment_methods WHERE id = $1', [req.params.id]);
        res.json({ message: "Картата е премахната!" });
    } catch (err) { handleError(res, err, "Delete card error"); }
});

// ---------------------------------------------------------
// ❤️ WISHLIST (СЪРЦА)
// ---------------------------------------------------------

app.post('/wishlist', async (req, res) => {
    const { user_email, product_id } = req.body;
    try {
        await pool.query(
            'INSERT INTO wishlist (user_email, product_id) VALUES (LOWER($1), $2) ON CONFLICT DO NOTHING',
            [user_email, product_id]
        );
        res.json({ message: "Добавено в любими!" });
    } catch (err) { handleError(res, err, "Add to wishlist error"); }
});

app.delete('/wishlist/:email/:productId', async (req, res) => {
    try {
        await pool.query(
            'DELETE FROM wishlist WHERE LOWER(user_email) = LOWER($1) AND product_id = $2',
            [req.params.email, req.params.productId]
        );
        res.json({ message: "Премахнато от любими" });
    } catch (err) { handleError(res, err, "Delete from wishlist error"); }
});

app.get('/wishlist/:email', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT p.* FROM products p 
             JOIN wishlist w ON p.id = w.product_id 
             WHERE LOWER(w.user_email) = LOWER($1)`,
            [req.params.email]
        );
        res.json(result.rows);
    } catch (err) { handleError(res, err, "Get wishlist items error"); }
});

app.get('/wishlist/count/:email', async (req, res) => {
    try {
        const result = await pool.query('SELECT COUNT(*) FROM wishlist WHERE LOWER(user_email) = LOWER($1)', [req.params.email]);
        res.json({ count: Number(result.rows[0].count) || 0 });
    } catch (err) { res.json({ count: 0 }); }
});

// ---------------------------------------------------------
// 📦 ПОРЪЧКИ
// ---------------------------------------------------------

app.get('/orders/count/:email', async (req, res) => {
    try {
        const result = await pool.query('SELECT COUNT(*) FROM orders WHERE LOWER(user_email) = LOWER($1)', [req.params.email]);
        res.json({ count: Number(result.rows[0].count) || 0 });
    } catch (err) { res.json({ count: 0 }); }
});

app.post('/orders', async (req, res) => {
    const { user_email, total_price, items_count, details, shipping_method, shipping_price, delivery_details } = req.body;

    try {
        // 1. Започваме транзакция
        await pool.query('BEGIN');

        // 2. Създаваме основната поръчка
        const orderResult = await pool.query(
            'INSERT INTO orders (user_email, total_price, items_count, shipping_method, shipping_price, delivery_details) VALUES (LOWER($1), $2, $3, $4, $5, $6) RETURNING id',
            [user_email, total_price, items_count, shipping_method, shipping_price, delivery_details]
        );

        const orderId = orderResult.rows[0].id;

        // 3. Обработваме всеки филм от количката
        // 3. Обработваме всеки артикул от количката
        if (details && Array.isArray(details)) {
            for (const item of details) {

                const isHardware = item.category === 'hardware';
                const isMerch = item.category === 'merch';
                const isMovie = !isHardware && !isMerch;

                // 🔥 НАМАЛЯВАМЕ СКЛАДА СПОРЕД ТИПА ПРОДУКТ
                if (isMovie) {
                    // Проверка дали филмът съществува
                    const productRes = await pool.query(
                        'SELECT title, price_buy, price_rent FROM products WHERE id = $1',
                        [item.id]
                    );
                    if (productRes.rows.length === 0) {
                        throw new Error(`Продуктът с ID ${item.id} не съществува.`);
                    }

                    if (item.format === 'VHS') {
                        await pool.query(
                            'UPDATE products SET stock_vhs = stock_vhs - 1 WHERE id = $1',
                            [item.id]
                        );
                    } else {
                        await pool.query(
                            'UPDATE products SET stock_dvd = stock_dvd - 1 WHERE id = $1',
                            [item.id]
                        );
                    }

                } else if (isHardware) {
                    await pool.query(
                        'UPDATE hardware SET stock = stock - 1 WHERE id = $1',
                        [item.id]
                    );

                } else if (isMerch) {
                    await pool.query(
                        'UPDATE merch SET stock = stock - 1 WHERE id = $1',
                        [item.id]
                    );
                }

                // 4. ЛОГИКА ЗА БИБЛИОТЕКАТА И НАЕМИТЕ
                const isRent = item.orderType === 'rent';

                // Изчисляваме депозит (Разликата, която ще върнем при връщане на филма)
                const deposit = isRent ? (parseFloat(item.price_buy || "0") - parseFloat(item.price_rent || "0")) : 0;

                // Изчисляваме краен срок за връщане (само ако е под наем)
                let dueDate = null;
                if (isRent) {
                    dueDate = new Date();
                    dueDate.setDate(dueDate.getDate() + 14); // Срокът е 14 дни
                }

                await pool.query(
                    `INSERT INTO user_library 
                    (user_email, product_id, purchase_type, deposit_amount, status, due_date, format) 
                    VALUES (LOWER($1), $2, $3, $4, $5, $6, $7)`,
                    [
                        user_email,
                        item.id,
                        item.orderType,
                        deposit,
                        isRent ? 'active' : 'completed',
                        dueDate,
                        item.format || 'DVD' // Пазим формата, за да знаем какво се връща
                    ]
                );
            }
        }

        // 5. Ако всичко е минало успешно, запазваме промените
        await pool.query('COMMIT');
        res.json({ message: "Успешна поръчка!", orderId: orderId });

    } catch (err) {
        // 6. Ако някъде възникне грешка, връщаме всичко назад (ROLLBACK)
        await pool.query('ROLLBACK');
        console.error("Грешка при поръчка:", err);
        res.status(400).json({ error: err instanceof Error ? err.message : "Грешка при обработка на поръчката" });
    }
});

app.get('/orders/list/:email', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM orders WHERE LOWER(user_email) = LOWER($1) ORDER BY created_at DESC',
            [req.params.email]
        );
        res.json(result.rows);
    } catch (err) { handleError(res, err, "Fetch orders list error"); }
});

// Този маршрут може би вече не ти трябва, тъй като добавихме новия за админа, но го оставям за всеки случай
app.patch('/rentals/process-return/:rentalId', async (req, res) => {
    try {
        const { rentalId } = req.params;
        const rentalInfo = await pool.query('SELECT deposit_amount, status FROM user_library WHERE id = $1', [rentalId]);

        if (rentalInfo.rows.length === 0) return res.status(404).json({ error: "Наемът не е намерен" });
        if (rentalInfo.rows[0].status === 'returned') return res.status(400).json({ error: "Дискът вече е върнат" });

        const deposit = rentalInfo.rows[0].deposit_amount;

        await pool.query(
            "UPDATE user_library SET status = 'returned' WHERE id = $1",
            [rentalId]
        );

        res.json({
            message: "Дискът е върнат успешно!",
            refunded_amount: deposit,
            status: "returned"
        });
    } catch (err) { handleError(res, err, "Return process error"); }
});

// ---------------------------------------------------------
// ⭐ ОТЗИВИ И ОЦЕНКИ
// ---------------------------------------------------------

app.post('/reviews', async (req, res) => {
    const { product_id, user_email, user_name, rating, comment } = req.body;
    try {
        await pool.query(
            `INSERT INTO reviews (product_id, user_email, user_name, rating, comment) 
             VALUES ($1, LOWER($2), $3, $4, $5) 
             ON CONFLICT (product_id, user_email) 
             DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment`,
            [product_id, user_email, user_name, rating, comment]
        );
        res.json({ message: "Отзивът е записан успешно!" });
    } catch (err) { handleError(res, err, "Review POST error"); }
});

app.get('/reviews/:productId', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM reviews WHERE product_id = $1 ORDER BY created_at DESC',
            [req.params.productId]
        );
        res.json(result.rows);
    } catch (err) { res.json([]); }
});

// ---------------------------------------------------------
// 📩 МАРШРУТ ЗА КОНТАКТНАТА ФОРМА (ЗАЩИТЕН)
// ---------------------------------------------------------
app.post('/contact', async (req: Request, res: Response): Promise<any> => {
    const { name, email, message } = req.body;

    if (!name || !email || !message) {
        return res.status(400).json({ error: "Всички полета са задължителни!" });
    }

    const mailOptions = {
        from: process.env.EMAIL_USER, // 🔥 Взима от .env
        to: process.env.EMAIL_RECEIVER, // 🔥 Взима от .env
        subject: `📩 Ново съобщение от: ${name}`,
        text: `Име: ${name}\nЕмейл: ${email}\n\nСъобщение:\n${message}`,
        replyTo: email
    };

    try {
        await transporter.sendMail(mailOptions);
        res.json({ success: true, message: "Имейлът е изпратен успешно!" });
    } catch (err) {
        handleError(res, err, "Email sending error");
    }
});

// --- МАРШРУТИ ЗА ТЕХНИКА И МЪРЧ (POSTGRESQL) ---

app.get('/hardware', async (req, res) => {
    const category = req.query.category as string | undefined;
    try {
        let result;
        if (category) {
            result = await pool.query(
                "SELECT * FROM hardware WHERE category = $1 ORDER BY created_at DESC",
                [category]
            );
        } else {
            result = await pool.query("SELECT * FROM hardware ORDER BY created_at DESC");
        }
        res.json(result.rows);
    } catch (err) {
        handleError(res, err, "Hardware list error");
    }
});

app.get('/hardware/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query("SELECT * FROM hardware WHERE id = $1", [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Не е намерен артикул" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        handleError(res, err, "Hardware single item error");
    }
});

app.post('/hardware', upload.single('image'), async (req, res) => {
    const { title, description, price, category } = req.body;
    const image_url = req.file ? req.file.filename : null;
    try {
        const sql = "INSERT INTO hardware (title, description, price, category, image_url) VALUES ($1, $2, $3, $4, $5) RETURNING id";
        const result = await pool.query(sql, [title, description, price, category, image_url]);
        res.json({ message: "Успешно добавено!", id: result.rows[0].id });
    } catch (err) { handleError(res, err, "Hardware POST error"); }
});

app.get('/hardware-reviews/:id', async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM hardware_reviews WHERE hardware_id = $1 ORDER BY created_at DESC",
            [req.params.id]
        );
        res.json(result.rows);
    } catch (err) { handleError(res, err, "Hardware reviews fetch error"); }
});

app.post('/hardware-reviews', async (req, res) => {
    const { hardware_id, user_name, rating, comment } = req.body;
    try {
        const sql = "INSERT INTO hardware_reviews (hardware_id, user_name, rating, comment) VALUES ($1, $2, $3, $4)";
        await pool.query(sql, [hardware_id, user_name, rating, comment]);
        res.json({ message: "Отзивът е добавен!" });
    } catch (err) { handleError(res, err, "Hardware review post error"); }
});

// --- МАРШРУТИ ЗА МЪРЧ (MERCH) ---

app.get('/merch', async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM merch ORDER BY created_at DESC");
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при зареждане на мърч" });
    }
});

app.get('/merch/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const result = await pool.query("SELECT * FROM merch WHERE id = $1", [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Артикулът не е намерен" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        handleError(res, err, "Fetch single merch error");
    }
});

app.post('/merch', upload.single('image'), async (req, res) => {
    try {
        const { title, description, price, category } = req.body;
        const imageUrl = req.file ? req.file.filename : null;
        const result = await pool.query(
            "INSERT INTO merch (title, description, price, image_url, category) VALUES ($1, $2, $3, $4, $5) RETURNING *",
            [title, description, price, imageUrl, category]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при добавяне на мърч" });
    }
});

app.put('/merch/:id', upload.single('image'), async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, price, category } = req.body;
        let imageUrl = req.body.image_url;
        if (req.file) imageUrl = req.file.filename;
        const result = await pool.query(
            "UPDATE merch SET title = $1, description = $2, price = $3, image_url = $4, category = $5 WHERE id = $6 RETURNING *",
            [title, description, price, imageUrl, category, id]
        );
        if (result.rows.length === 0) return res.status(404).json({ error: "Не е намерен" });
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при обновяване" });
    }
});

app.delete('/merch/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query("DELETE FROM merch WHERE id = $1", [id]);
        res.json({ message: "Успешно изтрит" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при изтриване" });
    }
});
// 🔥 МАРШРУТ ЗА СКЛАД НА МЪРЧ (MERCH)
app.patch('/merch/:id/stock', async (req, res) => {
    const { id } = req.params;
    const { newStock } = req.body;

    try {
        const result = await pool.query(
            'UPDATE merch SET stock = $1 WHERE id = $2 RETURNING stock',
            [newStock, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Артикулът не е намерен" });
        }

        res.json({ message: "Успешно обновен мърч", stock: result.rows[0].stock });
    } catch (err) {
        console.error("Грешка при промяна на склад мърч:", err);
        res.status(500).json({ error: "Грешка в базата данни" });
    }
});

// --------------------------------------------------------
// 🗓️ БИБЛИОТЕКА
// ---------------------------------------------------------

app.get('/library', (req, res) => {
    return res.status(400).json({ error: "Липсва имейл на потребителя в заявката!" });
});

app.get('/library/:email', async (req, res) => {
    try {
        // 🔥 ПРОМЯНА: ДОБАВИХМЕ return_reason В SELECT ЗАЯВКАТА ТУК
        const result = await pool.query(
            `SELECT p.*, ul.id as rental_id, ul.purchase_type, ul.purchased_at, ul.status, ul.deposit_amount, ul.return_reason 
             FROM products p JOIN user_library ul ON p.id = ul.product_id 
             WHERE LOWER(ul.user_email) = LOWER($1) ORDER BY ul.purchased_at DESC`,
            [req.params.email]
        );
        res.json(result.rows);
    } catch (err) { handleError(res, err, "Library error"); }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Сървърът работи на порт ${PORT}`);
});