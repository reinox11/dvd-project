'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';

// --- Интерфейс за продукта в инвентара ---
interface Product {
    id: number;
    title: string;
    stock: number;
    category: string;
    image_url?: string;
}

export default function InventoryPage() {
    // --- State мениджмънт ---
    const [products, setProducts] = useState<Product[]>([]); // Списък с всички продукти за управление
    const [loading, setLoading] = useState(true); // Статус на зареждане
    const [message, setMessage] = useState(''); // Съобщение за успешна операция (Toast)

    // Проверка за оторизация - взимаме потребителя от локалното хранилище
    const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('user') || 'null') : null;

    // --- Ефект: Зареждане на всички продукти при отваряне на страницата ---
    useEffect(() => {
        fetch(`${process.env.NEXT_PUBLIC_API_URL}/products`)
            .then(res => res.json())
            .then(data => {
                setProducts(data);
                setLoading(false);
            })
            .catch(err => console.error("Грешка при зареждане на инвентара:", err));
    }, []);

    // --- Логика: Актуализация на количеството в склада (Stock Update) ---
    const handleStockUpdate = async (id: number, currentStock: number, addAmount: number) => {
        const newStock = currentStock + addAmount;
        if (newStock < 0) return; // Предотвратяваме негативни стойности

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/products/${id}/stock`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newStock }) // Изпращаме новата стойност към бекенда
            });

            if (res.ok) {
                // Локално обновяване на стейта, за да видим промяната веднага
                setProducts(prev => prev.map(p => p.id === id ? { ...p, stock: newStock } : p));

                // Показване на потвърждение
                setMessage('Наличността е актуализирана успешно!');
                setTimeout(() => setMessage(''), 2000);
            }
        } catch (err) {
            alert("Грешка при връзката със сървъра.");
        }
    };

    // --- ЗАЩИТА: Ако потребителят не е админ, показваме забрана ---
    if (!user || user.email !== 'admin@dvdshop.com') {
        return <div className="min-h-screen bg-black flex items-center justify-center text-red-600 font-black tracking-widest text-3xl">ACCESS DENIED</div>;
    }

    return (
        <div className="min-h-screen bg-[#050505] text-white pt-32 pb-20 px-6">
            <div className="max-w-6xl mx-auto">

                {/* --- Хедър на Инвентарния Панел --- */}
                <div className="flex justify-between items-center mb-16 border-b border-white/5 pb-10">
                    <div>
                        <h1 className="text-5xl font-black uppercase italic tracking-tighter">
                            Master <span className="text-blue-600">Stock</span>
                        </h1>
                        <p className="text-[10px] text-gray-600 font-bold uppercase tracking-[0.4em] mt-3">
                            Цялостен контрол: Филми ● Техника ● Фен Артикули
                        </p>
                    </div>
                    {/* Бутон за връщане към началната страница */}
                    <Link href="/" className="text-[10px] border border-white/20 px-6 py-3 font-black uppercase tracking-widest hover:bg-white hover:text-black transition-all">
                        [ Затвори панела ]
                    </Link>
                </div>

                {/* --- Изскачащо известие (Toast Notification) --- */}
                {message && (
                    <div className="fixed bottom-10 right-10 bg-blue-600 text-white px-8 py-4 text-[10px] font-black uppercase tracking-widest shadow-2xl z-50 animate-bounce">
                        {message}
                    </div>
                )}

                {/* --- Списък с Продукти --- */}
                <div className="grid grid-cols-1 gap-3">
                    {products.map((item) => (
                        <div key={item.id} className="bg-[#0f0f0f] border border-white/5 p-4 flex flex-col md:flex-row items-center justify-between group hover:border-blue-600/40 transition-all">

                            {/* Информация за продукта (Снимка и Име) */}
                            <div className="flex items-center gap-6 w-full md:w-1/2">
                                <div className="w-12 h-12 bg-black border border-white/10 flex-shrink-0">
                                    {item.image_url && (
                                        <img
                                            src={`${process.env.NEXT_PUBLIC_API_URL}/uploads/${item.image_url}`}
                                            className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all"
                                            alt={item.title}
                                        />
                                    )}
                                </div>
                                <div>
                                    <h3 className="font-black uppercase italic text-sm tracking-tight">{item.title}</h3>
                                    <div className="flex gap-2 mt-1">
                                        <span className="text-[8px] bg-white/5 text-gray-500 px-2 py-0.5 font-bold uppercase tracking-widest border border-white/10">
                                            {item.category || 'Обща'}
                                        </span>
                                        {/* Маркер, ако продуктът е свършил */}
                                        {item.stock === 0 && (
                                            <span className="text-[8px] bg-red-600 text-white px-2 py-0.5 font-bold uppercase tracking-widest animate-pulse">
                                                ИЗЧЕРПАНО
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Контроли за наличност (Stock Controls) */}
                            <div className="flex items-center justify-between w-full md:w-auto gap-12">
                                {/* Визуализация на текущата бройка */}
                                <div className="text-center">
                                    <p className="text-[8px] text-gray-600 font-bold uppercase mb-1 tracking-widest">В склад</p>
                                    <span className={`text-2xl font-black italic ${item.stock < 5 ? 'text-red-600' : 'text-green-500'}`}>
                                        {item.stock}
                                    </span>
                                </div>

                                {/* Бутони за бърза промяна (+ / - / +10) */}
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => handleStockUpdate(item.id, item.stock, -1)}
                                        className="w-10 h-10 border border-white/10 hover:bg-red-600 transition-all font-black"
                                    >
                                        -
                                    </button>
                                    <button
                                        onClick={() => handleStockUpdate(item.id, item.stock, 1)}
                                        className="w-10 h-10 border border-white/10 hover:bg-green-600 transition-all font-black"
                                    >
                                        +
                                    </button>
                                    <button
                                        onClick={() => handleStockUpdate(item.id, item.stock, 10)}
                                        className="px-4 h-10 bg-blue-600 text-[10px] font-black uppercase tracking-widest hover:bg-white hover:text-black transition-all"
                                    >
                                        +10
                                    </button>
                                </div>
                            </div>

                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}