import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { Pool } from 'pg';
import multer from 'multer';
import nodemailer from 'nodemailer';
import bcrypt from 'bcrypt';
import { v2 as cloudinary, UploadApiResponse, UploadApiErrorResponse } from 'cloudinary';

dotenv.config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

const app = express();
const PORT: number = Number(process.env.PORT) || 5000;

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
// CONFIGURATION: NODEMAILER
// ---------------------------------------------------------
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

transporter.verify((error) => {
    if (error) {
        console.log("Email server error:", error);
    } else {
        console.log("Email server is ready to send messages");
    }
});

// ---------------------------------------------------------
// CONFIGURATION: CLOUDINARY & MULTER (MEMORY STORAGE)
// ---------------------------------------------------------
cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
});

function uploadToCloudinary(buffer: Buffer, folder = 'dvd-project'): Promise<UploadApiResponse> {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            { folder, resource_type: 'image' },
            (error: UploadApiErrorResponse | undefined, result: UploadApiResponse | undefined) => {
                if (error || !result) {
                    return reject(error || new Error('Cloudinary upload failed'));
                }
                resolve(result);
            }
        );
        stream.end(buffer);
    });
}

const handleError = (res: Response, err: unknown, message: string) => {
    console.error(`${message}:`, err);
    res.status(500).json({ error: err instanceof Error ? err.message : "Unknown error" });
};

// ---------------------------------------------------------
// ADMIN & RENTALS
// ---------------------------------------------------------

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
    } catch (err) {
        handleError(res, err, "Admin rentals error");
    }
});

app.get('/admin/overdue-rentals', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT ul.*, p.title, u.name as user_name, u.email as user_email
             FROM user_library ul 
             JOIN products p ON ul.product_id = p.id 
             JOIN users u ON LOWER(ul.user_email) = LOWER(u.email)
             WHERE ul.purchase_type = 'rent' 
               AND ul.status = 'active' 
               AND ul.due_date < NOW()
             ORDER BY ul.due_date ASC`
        );
        res.json(result.rows);
    } catch (err) {
        handleError(res, err, "Error fetching overdue rentals");
    }
});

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
        handleError(res, err, "Грешка при зареждане на чакащи връщания");
    }
});

app.patch('/admin/process-return-request/:rentalId', async (req, res) => {
    const { rentalId } = req.params;
    const { action, reason } = req.body;

    try {
        if (action === 'approve') {
            await pool.query(
                "UPDATE user_library SET status = 'returned' WHERE id = $1",
                [rentalId]
            );
            res.json({ message: "Връщането е одобрено!" });
        } else if (action === 'reject') {
            await pool.query(
                "UPDATE user_library SET status = 'rejected', return_reason = $2, return_image_url = null WHERE id = $1",
                [rentalId, reason || null]
            );
            res.json({ message: "Връщането е отказано." });
        } else {
            res.status(400).json({ error: "Невалидно действие." });
        }
    } catch (err) {
        handleError(res, err, "Грешка при обработка на заявка за връщане");
    }
});

app.post('/library/return/:rentalId', upload.single('return_image'), async (req, res) => {
    const { rentalId } = req.params;

    if (!req.file) {
        return res.status(400).json({ error: "Моля качете снимка при връщане." });
    }

    try {
        const uploaded = await uploadToCloudinary(req.file.buffer, 'dvd-project/rentals');

        const result = await pool.query(
            `UPDATE user_library 
             SET status = 'return_pending', 
                 return_image_url = $1, 
                 return_date = NOW() 
             WHERE id = $2 
             RETURNING *`,
            [uploaded.secure_url, rentalId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Записът не е намерен." });
        }

        res.json({
            message: "Заявката за връщане е изпратена!",
            rental: result.rows[0]
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при връщане на наем." });
    }
});

app.post('/library/claim-deposit/:id', async (req, res) => {
    const { id } = req.params;
    try {
        await pool.query(
            "UPDATE user_library SET status = 'completed', deposit_amount = 0 WHERE id = $1",
            [id]
        );
        res.json({ message: "Депозитът е обработен!" });
    } catch (err: unknown) {
        console.error("Грешка при депозит:", err);
        if (err instanceof Error) {
            res.status(500).json({ error: err.message });
        } else {
            res.status(500).json({ error: "Неочаквана грешка при депозит." });
        }
    }
});

// ---------------------------------------------------------
// PRODUCTS (MOVIES)
// ---------------------------------------------------------

app.get('/products', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM products ORDER BY id ASC');
        res.json(result.rows);
    } catch (err) {
        handleError(res, err, "Database error");
    }
});

app.get('/products/:id', async (req, res) => {
    try {
        const result = await pool.query('SELECT * FROM products WHERE id = $1', [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Продуктът не е намерен" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        handleError(res, err, "Fetch single product error");
    }
});

app.post('/products', upload.single('image'), async (req, res) => {
    try {
        const { title, description, price_buy, price_rent, category, trailer_url, stock_vhs, stock_dvd } = req.body;

        const categoryArray = typeof category === 'string' ? category.split(',') : category;
        let imageUrl: string | null = null;

        if (req.file) {
            const uploaded = await uploadToCloudinary(req.file.buffer, 'dvd-project/products');
            imageUrl = uploaded.secure_url;
        }

        const result = await pool.query(
            "INSERT INTO products (title, description, price_buy, price_rent, image_url, category, trailer_url, stock_vhs, stock_dvd) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *",
            [title, description, price_buy, price_rent, imageUrl, categoryArray, trailer_url, stock_vhs || 0, stock_dvd || 0]
        );

        res.status(201).json(result.rows[0]);
    } catch (err) {
        console.error("Грешка POST /products:", err);
        res.status(500).json({ error: "Грешка при добавяне на продукт" });
    }
});

app.put('/products/:id', upload.single('image'), async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, price_buy, price_rent, category, trailer_url, stock_vhs, stock_dvd } = req.body;

        const categoryArray = typeof category === 'string' ? category.split(',') : category;
        let imageUrl: string | null = req.body.image_url || null;

        if (req.file) {
            const uploaded = await uploadToCloudinary(req.file.buffer, 'dvd-project/products');
            imageUrl = uploaded.secure_url;
        }

        const result = await pool.query(
            "UPDATE products SET title = $1, description = $2, price_buy = $3, price_rent = $4, image_url = $5, category = $6, trailer_url = $7, stock_vhs = $8, stock_dvd = $9 WHERE id = $10 RETURNING *",
            [title, description, price_buy, price_rent, imageUrl, categoryArray, trailer_url, stock_vhs, stock_dvd, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Продуктът не е намерен" });
        }

        res.json(result.rows[0]);
    } catch (err) {
        handleError(res, err, "Грешка при редакция на продукт");
    }
});

app.delete('/products/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query("DELETE FROM products WHERE id = $1", [id]);
        res.json({ message: "Продуктът е изтрит" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при изтриване на продукт" });
    }
});

app.patch('/products/:id/stock', async (req, res) => {
    const { id } = req.params;
    const { newStock, type } = req.body;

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
            message: "Наличността е обновена!",
            stock_vhs: result.rows[0].stock_vhs,
            stock_dvd: result.rows[0].stock_dvd
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Грешка при PATCH наличност" });
    }
});

// ---------------------------------------------------------
// HARDWARE
// ---------------------------------------------------------

app.patch('/hardware/:id/stock', async (req, res) => {
    const { id } = req.params;
    const { newStock } = req.body;

    try {
        const result = await pool.query(
            'UPDATE hardware SET stock = $1 WHERE id = $2 RETURNING stock',
            [newStock, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Устройството не е намерено" });
        }

        res.json({ message: "Наличността е обновена", stock: result.rows[0].stock });
    } catch (err) {
        console.error("Грешка при обновяване на наличност хардуер:", err);
        res.status(500).json({ error: "Грешка при обновяване" });
    }
});

app.put('/hardware/:id', upload.single('image'), async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description, price, category, stock } = req.body;

        let imageUrl: string | null = req.body.image_url || null;

        if (req.file) {
            const uploaded = await uploadToCloudinary(req.file.buffer, 'dvd-project/hardware');
            imageUrl = uploaded.secure_url;
        }

        const result = await pool.query(
            "UPDATE hardware SET title = $1, description = $2, price = $3, category = $4, image_url = $5, stock = $6 WHERE id = $7 RETURNING *",
            [title, description, price, category, imageUrl, stock, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Устройството не е намерено" });
        }

        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при редакция на хардуер" });
    }
});

app.delete('/hardware/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query("DELETE FROM hardware WHERE id = $1", [id]);
        res.json({ message: "Устройството е изтрито" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при изтриване" });
    }
});

app.get('/hardware', async (req, res) => {
    const category = req.query.category as string | undefined;
    try {
        const result = category
            ? await pool.query("SELECT * FROM hardware WHERE category = $1 ORDER BY created_at DESC", [category])
            : await pool.query("SELECT * FROM hardware ORDER BY created_at DESC");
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
            return res.status(404).json({ message: "Устройството не е намерено" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        handleError(res, err, "Hardware single item error");
    }
});

app.post('/hardware', upload.single('image'), async (req, res) => {
    const { title, description, price, category } = req.body;
    try {
        let imageUrl: string | null = null;

        if (req.file) {
            const uploaded = await uploadToCloudinary(req.file.buffer, 'dvd-project/hardware');
            imageUrl = uploaded.secure_url;
        }

        const sql = "INSERT INTO hardware (title, description, price, category, image_url) VALUES ($1, $2, $3, $4, $5) RETURNING id";
        const result = await pool.query(sql, [title, description, price, category, imageUrl]);
        res.json({ message: "Добавено успешно!", id: result.rows[0].id });
    } catch (err) {
        handleError(res, err, "Hardware POST error");
    }
});

app.get('/hardware-reviews/:id', async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM hardware_reviews WHERE hardware_id = $1 ORDER BY created_at DESC",
            [req.params.id]
        );
        res.json(result.rows);
    } catch (err) {
        handleError(res, err, "Hardware reviews fetch error");
    }
});

app.post('/hardware-reviews', async (req, res) => {
    const { hardware_id, user_name, rating, comment } = req.body;
    try {
        const sql = "INSERT INTO hardware_reviews (hardware_id, user_name, rating, comment) VALUES ($1, $2, $3, $4)";
        await pool.query(sql, [hardware_id, user_name, rating, comment]);
        res.json({ message: "Отзивът е добавен!" });
    } catch (err) {
        handleError(res, err, "Hardware review post error");
    }
});

// ---------------------------------------------------------
// AUTH (REGISTER & LOGIN)
// ---------------------------------------------------------

app.post('/register', async (req: Request, res: Response) => {
    const { name, email, password } = req.body;
    try {
        const userCheck = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email]);
        if (userCheck.rows.length > 0) {
            return res.status(400).json({ error: "Вече съществува потребител с този имейл!" });
        }

        const saltRounds = 10;
        const hashedPassword = await bcrypt.hash(password, saltRounds);

        const result = await pool.query(
            'INSERT INTO users (name, email, password, role) VALUES ($1, LOWER($2), $3, $4) RETURNING *',
            [name, email, hashedPassword, 'user']
        );

        res.json({ message: "Регистрацията е успешна!", user: result.rows[0] });
    } catch (err) {
        handleError(res, err, "Registration error");
    }
});

app.post('/login', async (req: Request, res: Response): Promise<any> => {
    const { email, password } = req.body;
    try {
        const result = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email]);

        if (result.rows.length === 0) {
            return res.status(401).json({ error: "Невалиден имейл или парола" });
        }

        const user = result.rows[0];
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            return res.status(401).json({ error: "Невалиден имейл или парола" });
        }

        res.json({ user });
    } catch (err) {
        handleError(res, err, "Login error");
    }
});

// ---------------------------------------------------------
// PAYMENT METHODS
// ---------------------------------------------------------

app.get('/payments/methods/:email', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM payment_methods WHERE LOWER(user_email) = LOWER($1) ORDER BY id DESC',
            [req.params.email]
        );
        res.json(result.rows);
    } catch (err) {
        handleError(res, err, "Fetch cards error");
    }
});

app.post('/payments/add', async (req, res) => {
    const { user_email, card_brand, card_holder, last_four, expiry_date } = req.body;
    try {
        await pool.query(
            'INSERT INTO payment_methods (user_email, card_brand, card_holder, last_four, expiry_date) VALUES (LOWER($1), $2, $3, $4, $5)',
            [user_email, card_brand, card_holder, last_four, expiry_date]
        );
        res.json({ message: "Картата е добавена успешно!" });
    } catch (err) {
        handleError(res, err, "Add card error");
    }
});

app.delete('/payments/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM payment_methods WHERE id = $1', [req.params.id]);
        res.json({ message: "Картата е изтрита!" });
    } catch (err) {
        handleError(res, err, "Delete card error");
    }
});

// ---------------------------------------------------------
// WISHLIST
// ---------------------------------------------------------

app.post('/wishlist', async (req, res) => {
    const { user_email, product_id } = req.body;
    try {
        await pool.query(
            'INSERT INTO wishlist (user_email, product_id) VALUES (LOWER($1), $2) ON CONFLICT DO NOTHING',
            [user_email, product_id]
        );
        res.json({ message: "Добавено в любими!" });
    } catch (err) {
        handleError(res, err, "Add to wishlist error");
    }
});

app.delete('/wishlist/:email/:productId', async (req, res) => {
    try {
        await pool.query(
            'DELETE FROM wishlist WHERE LOWER(user_email) = LOWER($1) AND product_id = $2',
            [req.params.email, req.params.productId]
        );
        res.json({ message: "Премахнато от любими" });
    } catch (err) {
        handleError(res, err, "Delete from wishlist error");
    }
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
    } catch (err) {
        handleError(res, err, "Get wishlist items error");
    }
});

app.get('/wishlist/count/:email', async (req, res) => {
    try {
        const result = await pool.query('SELECT COUNT(*) FROM wishlist WHERE LOWER(user_email) = LOWER($1)', [req.params.email]);
        res.json({ count: Number(result.rows[0].count) || 0 });
    } catch (err) {
        res.json({ count: 0 });
    }
});

// ---------------------------------------------------------
// ORDERS & RENTALS
// ---------------------------------------------------------

app.get('/orders/count/:email', async (req, res) => {
    try {
        const result = await pool.query('SELECT COUNT(*) FROM orders WHERE LOWER(user_email) = LOWER($1)', [req.params.email]);
        res.json({ count: Number(result.rows[0].count) || 0 });
    } catch (err) {
        res.json({ count: 0 });
    }
});

app.post('/orders', async (req, res) => {
    const { user_email, total_price, items_count, details, shipping_method, shipping_price, delivery_details } = req.body;

    try {
        await pool.query('BEGIN');

        const orderResult = await pool.query(
            'INSERT INTO orders (user_email, total_price, items_count, shipping_method, shipping_price, delivery_details) VALUES (LOWER($1), $2, $3, $4, $5, $6) RETURNING id',
            [user_email, total_price, items_count, shipping_method, shipping_price, delivery_details]
        );

        const orderId = orderResult.rows[0].id;

        if (details && Array.isArray(details)) {
            for (const item of details) {
                const isHardware = item.category === 'hardware';
                const isMerch = item.category === 'merch';
                const isMovie = !isHardware && !isMerch;

                if (isMovie) {
                    const productRes = await pool.query(
                        'SELECT title, price_buy, price_rent FROM products WHERE id = $1',
                        [item.id]
                    );
                    if (productRes.rows.length === 0) {
                        throw new Error(`Продукт с ID ${item.id} не е намерен.`);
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

                const isRent = item.orderType === 'rent';
                const deposit = isRent ? (parseFloat(item.price_buy || "0") - parseFloat(item.price_rent || "0")) : 0;

                let dueDate = null;
                if (isRent) {
                    dueDate = new Date();
                    dueDate.setDate(dueDate.getDate() + 14);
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
                        item.format || 'DVD'
                    ]
                );
            }
        }

        await pool.query('COMMIT');
        res.json({ message: "Поръчката е успешна!", orderId: orderId });
    } catch (err) {
        await pool.query('ROLLBACK');
        console.error("Грешка при поръчка:", err);
        res.status(400).json({ error: err instanceof Error ? err.message : "Грешка при обработка на поръчка" });
    }
});

app.get('/orders/list/:email', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM orders WHERE LOWER(user_email) = LOWER($1) ORDER BY created_at DESC',
            [req.params.email]
        );
        res.json(result.rows);
    } catch (err) {
        handleError(res, err, "Fetch orders list error");
    }
});

app.patch('/rentals/process-return/:rentalId', async (req, res) => {
    try {
        const { rentalId } = req.params;
        const rentalInfo = await pool.query('SELECT deposit_amount, status FROM user_library WHERE id = $1', [rentalId]);

        if (rentalInfo.rows.length === 0) {
            return res.status(404).json({ error: "Наемът не е намерен" });
        }
        if (rentalInfo.rows[0].status === 'returned') {
            return res.status(400).json({ error: "Наемът вече е върнат" });
        }

        const deposit = rentalInfo.rows[0].deposit_amount;

        await pool.query(
            "UPDATE user_library SET status = 'returned' WHERE id = $1",
            [rentalId]
        );

        res.json({
            message: "Наемът е маркиран като върнат!",
            refunded_amount: deposit,
            status: "returned"
        });
    } catch (err) {
        handleError(res, err, "Return process error");
    }
});

// ---------------------------------------------------------
// REVIEWS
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
        res.json({ message: "Отзивът е запазен!" });
    } catch (err) {
        handleError(res, err, "Review POST error");
    }
});

app.get('/reviews/:productId', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM reviews WHERE product_id = $1 ORDER BY created_at DESC',
            [req.params.productId]
        );
        res.json(result.rows);
    } catch (err) {
        res.json([]);
    }
});

// ---------------------------------------------------------
// CONTACT FORM
// ---------------------------------------------------------

app.post('/contact', async (req: Request, res: Response): Promise<any> => {
    const { name, email, message } = req.body;

    if (!name || !email || !message) {
        return res.status(400).json({ error: "Моля попълнете всички полета!" });
    }

    const mailOptions = {
        from: process.env.EMAIL_USER,
        to: process.env.EMAIL_RECEIVER,
        subject: `Ново съобщение от сайта: ${name}`,
        text: `Име: ${name}\nИмейл: ${email}\n\nСъобщение:\n${message}`,
        replyTo: email
    };

    try {
        await transporter.sendMail(mailOptions);
        res.json({ success: true, message: "Съобщението е изпратено успешно!" });
    } catch (err) {
        handleError(res, err, "Email sending error");
    }
});

// ---------------------------------------------------------
// MERCH
// ---------------------------------------------------------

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
        let imageUrl: string | null = null;

        if (req.file) {
            const uploaded = await uploadToCloudinary(req.file.buffer, 'dvd-project/merch');
            imageUrl = uploaded.secure_url;
        }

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
        let imageUrl: string | null = req.body.image_url || null;

        if (req.file) {
            const uploaded = await uploadToCloudinary(req.file.buffer, 'dvd-project/merch');
            imageUrl = uploaded.secure_url;
        }

        const result = await pool.query(
            "UPDATE merch SET title = $1, description = $2, price = $3, image_url = $4, category = $5 WHERE id = $6 RETURNING *",
            [title, description, price, imageUrl, category, id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Артикулът не е намерен" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при редакция на мърч" });
    }
});

app.delete('/merch/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query("DELETE FROM merch WHERE id = $1", [id]);
        res.json({ message: "Артикулът е изтрит" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Грешка при изтриване" });
    }
});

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

        res.json({ message: "Наличността е обновена", stock: result.rows[0].stock });
    } catch (err) {
        console.error("Грешка при обновяване на наличност мърч:", err);
        res.status(500).json({ error: "Грешка при обновяване" });
    }
});

// ---------------------------------------------------------
// USER LIBRARY
// ---------------------------------------------------------

app.get('/library', (req, res) => {
    return res.status(400).json({ error: "Моля посочете имейл адрес!" });
});

app.get('/library/:email', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT p.*, ul.id as rental_id, ul.purchase_type, ul.purchased_at, ul.status, ul.deposit_amount, ul.return_reason 
             FROM products p JOIN user_library ul ON p.id = ul.product_id 
             WHERE LOWER(ul.user_email) = LOWER($1) ORDER BY ul.purchased_at DESC`,
            [req.params.email]
        );
        res.json(result.rows);
    } catch (err) {
        handleError(res, err, "Library error");
    }
});

app.get('/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Сървърът работи на порт ${PORT}`);
});