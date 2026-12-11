'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';

// 1. ТИПОВЕ
interface User {
    name: string;
    email: string;
    role?: string;
}

interface Hardware {
    id: number;
    title: string;
    description: string;
    price: string;
    category: string;
    image_url?: string;
    stock: number;
}

export default function HardwarePage() {
    const [items, setItems] = useState<Hardware[]>([]);
    const [user, setUser] = useState<User | null>(null);
    const [mounted, setMounted] = useState(false);
    const [editingItem, setEditingItem] = useState<Partial<Hardware> | null>(null);
    const [imageFile, setImageFile] = useState<File | null>(null);

    // ⭐ НОВО: Стейт за любими продукти
    const [favorites, setFavorites] = useState<number[]>([]);

    // 🔥 СТЕЙТ ЗА TOAST СЪОБЩЕНИЯ
    const [toast, setToast] = useState<{ message: string, visible: boolean, type?: 'success' | 'error' }>({ message: '', visible: false, type: 'success' });

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';

    // 🔥 ФУНКЦИЯ ЗА ПОКАЗВАНЕ НА TOAST
    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        setToast({ message, visible: true, type });
        setTimeout(() => {
            setToast(prev => ({ ...prev, visible: false }));
        }, 3000);
    };

    const getImageSrc = (product: Hardware) => {
        const raw = product.image_url;
        if (!raw) {
            return `/${product.title.toLowerCase().trim().replace(/\s+/g, '-')}.jpg`;
        }
        if (raw.startsWith('http://') || raw.startsWith('https://')) {
            return raw;
        }
        const cleanPath = raw.replace(/^\/?uploads\//, '');
        return `${apiUrl}/uploads/${cleanPath}`;
    };

    // 🔄 ЕФЕКТ: Проверка за потребител и зареждане на любими
    useEffect(() => {
        const checkUser = () => {
            if (typeof window !== 'undefined') {
                const stored = localStorage.getItem('user');
                if (stored) {
                    try {
                        setUser(JSON.parse(stored) as User);
                    } catch {
                        setUser(null);
                    }
                }

                const storedFavs = localStorage.getItem('hardwareFavorites');
                if (storedFavs) {
                    setFavorites(JSON.parse(storedFavs));
                }
            }
        };
        checkUser();
    }, []);

    // ⭐ НОВО: Функция за добавяне/премахване от любими
    const toggleFavorite = (e: React.MouseEvent, id: number) => {
        e.preventDefault();
        e.stopPropagation();

        let newFavs;
        if (favorites.includes(id)) {
            newFavs = favorites.filter(favId => favId !== id);
            showToast("Премахнато от любими", "success");
        } else {
            newFavs = [...favorites, id];
            showToast("Добавено в любими", "success");
        }

        setFavorites(newFavs);
        localStorage.setItem('hardwareFavorites', JSON.stringify(newFavs));
        window.dispatchEvent(new Event('storage'));
    };

    // 🔄 ЕФЕКТ: Зареждане на данни
    useEffect(() => {
        const timer = setTimeout(() => {
            setMounted(true);
            fetch(`${apiUrl}/hardware`, { cache: 'no-store' })
                .then(res => res.json())
                .then(data => {
                    setItems(Array.isArray(data) ? data : []);
                })
                .catch(err => console.error("Грешка хардуер:", err));
        }, 0);

        return () => clearTimeout(timer);
    }, [apiUrl]);

    // 🔥 ФУНКЦИЯ: Бързо обновяване на склада
    const updateStock = async (productId: number, addAmount: number) => {
        const product = items.find(p => p.id === productId);
        if (!product) return;

        const currentStock = product.stock || 0;
        const newStock = currentStock + addAmount;

        if (newStock < 0) return;

        try {
            const res = await fetch(`${apiUrl}/hardware/${productId}/stock`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ newStock })
            });

            if (res.ok) {
                setItems(prev => prev.map(p => p.id === productId ? { ...p, stock: newStock } : p));
            } else {
                showToast("Грешка при запис в базата.", 'error');
            }
        } catch (err) {
            console.error("Грешка при промяна на наличност:", err);
            showToast("Проблем с връзката към сървъра.", 'error');
        }
    };

    // 🛒 ФУНКЦИЯ: Добавяне в количката
    const addToCart = (product: Hardware) => {
        if (product.stock !== undefined && product.stock <= 0) {
            showToast("Съжаляваме, този артикул е изчерпан.", 'error');
            return;
        }

        const cartItem = {
            id: product.id,
            title: product.title,
            finalPrice: product.price,
            image_url: product.image_url,
            orderType: 'buy',
            category: 'hardware'
        };

        const existingCart = JSON.parse(localStorage.getItem('cart') || '[]');
        localStorage.setItem('cart', JSON.stringify([...existingCart, cartItem]));

        window.dispatchEvent(new Event('storage'));
        showToast(`${product.title} е добавен в количката!`, 'success');
    };

    // 💾 ФУНКЦИЯ: Запазване (Админ)
    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        const formData = new FormData();
        formData.append('title', editingItem?.title || '');
        formData.append('description', editingItem?.description || '');
        formData.append('price', editingItem?.price || '');
        formData.append('category', editingItem?.category || 'TECH');
        formData.append('stock', (editingItem?.stock || 10).toString());
        if (imageFile) formData.append('image', imageFile);

        const isEdit = !!editingItem?.id;
        const url = isEdit ? `${apiUrl}/hardware/${editingItem.id}` : `${apiUrl}/hardware`;
        const method = isEdit ? 'PUT' : 'POST';

        fetch(url, { method, body: formData })
            .then(res => {
                if (res.ok) {
                    setEditingItem(null);
                    setImageFile(null);
                    showToast("Артикулът е запазен успешно!", 'success');
                    return fetch(`${apiUrl}/hardware`, { cache: 'no-store' });
                }
                throw new Error("Грешка");
            })
            .then(res => res.json())
            .then(data => setItems(Array.isArray(data) ? data : []))
            .catch(() => showToast("Проблем при запис.", 'error'));
    };

    if (!mounted) return <div className="min-h-screen bg-[#0a0a0a]" />;

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white font-sans relative">

            {/* 🔥 TOAST ИЗВЕСТИЕ */}
            <div className={`fixed bottom-6 right-6 z-[200] transition-all duration-500 transform ${toast.visible ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'}`}>
                <div className={`px-6 py-4 border backdrop-blur-md shadow-2xl flex items-center gap-3 ${toast.type === 'error' ? 'bg-red-900/20 border-red-600/50 text-red-500' : 'bg-[#111] border-blue-600/30 text-blue-500'}`}>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {toast.type === 'error'
                            ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                        }
                    </svg>
                    <p className="text-[10px] font-black uppercase tracking-widest text-white">{toast.message}</p>
                </div>
            </div>

            {/* HERO */}
            <section className="relative h-[40vh] flex items-center justify-center overflow-hidden border-b border-white/5">
                <div className="absolute inset-0 bg-gradient-to-b from-blue-900/10 to-transparent opacity-50" />
                <h1 className="relative z-10 text-5xl md:text-7xl font-black italic uppercase tracking-tighter">
                    CINEMA <span className="text-blue-600">HARDWARE</span>
                </h1>
            </section>

            <main className="max-w-[1500px] mx-auto px-8 py-20">

                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-16 border-l-4 border-blue-600 pl-6">
                    <h2 className="text-2xl md:text-4xl font-black uppercase italic">КАТАЛОГ</h2>

                    {user?.email === 'admin@dvdshop.com' && (
                        <button
                            onClick={() => setEditingItem({ stock: 10 })}
                            className="bg-blue-600 hover:bg-white hover:text-black text-white px-10 py-4 font-black uppercase text-[10px] tracking-widest transition-all shadow-xl active:scale-95"
                        >
                            + ДОБАВИ НОВА ТЕХНИКА
                        </button>
                    )}
                </div>

                {/* GRID */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
                    {items.map((item) => (
                        <div key={item.id} className="group relative bg-[#111] p-6 border border-white/5 hover:border-blue-600 transition-all duration-500 shadow-2xl flex flex-col">

                            <Link href={`/hardware/${item.id}`} className="flex-grow">
                                <div className="relative aspect-video overflow-hidden mb-6 bg-black rounded-sm">
                                    <img
                                        src={getImageSrc(item)}
                                        className="w-full h-full object-contain opacity-80 group-hover:opacity-100 group-hover:scale-105 transition duration-700 cursor-pointer"
                                        alt={item.title}
                                        onError={(e) => { e.currentTarget.src = "/hero-cinema.jpg" }}
                                    />

                                    {/* ⭐ НОВО: БУТОН ЗА ЛЮБИМИ (СЪРЦЕ) */}
                                    <button
                                        onClick={(e) => toggleFavorite(e, item.id)}
                                        className="absolute top-2 right-2 z-30 p-2 rounded-full bg-black/40 backdrop-blur-md border border-white/10 hover:scale-110 active:scale-95 transition-all group/heart"
                                    >
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            fill={favorites.includes(item.id) ? "red" : "none"}
                                            viewBox="0 0 24 24"
                                            strokeWidth={1.5}
                                            stroke={favorites.includes(item.id) ? "red" : "white"}
                                            className="w-4 h-4 transition-colors"
                                        >
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
                                        </svg>
                                    </button>

                                    {/* 🔥 ВИЗУАЛЕН ЕТИКЕТ ЗА СКЛАД */}
                                    <div className="absolute bottom-2 left-2 z-10">
                                        <span className={`text-[7px] font-black uppercase px-2 py-0.5 border ${item.stock > 0 ? 'bg-green-600/20 text-green-500 border-green-500/30' : 'bg-red-600/20 text-red-600 border-red-600/30 animate-pulse'}`}>
                                            {item.stock > 0 ? `STOCK: ${item.stock}` : 'SOLD OUT'}
                                        </span>
                                    </div>
                                </div>
                                <h3 className="text-lg font-bold uppercase italic truncate group-hover:text-blue-500 transition cursor-pointer">
                                    {item.title}
                                </h3>
                            </Link>

                            <div className="mt-auto">
                                <div className="flex items-center justify-between mt-2 mb-4">
                                    <p className="text-2xl font-black text-blue-600">{item.price} EUR.</p>
                                    <p className={`text-[9px] font-black uppercase tracking-widest ${item.stock > 0 ? 'text-green-500' : 'text-red-600'}`}>
                                        {item.stock > 0 ? `${item.stock} бр.` : 'ИЗЧЕРПАНО'}
                                    </p>
                                </div>

                                {user?.email === 'admin@dvdshop.com' && (
                                    <div className="flex gap-1 mb-4 pt-4 border-t border-white/5">
                                        <button onClick={(e) => { e.preventDefault(); updateStock(item.id, -1); }} className="flex-1 bg-white/5 hover:bg-red-600 py-1.5 text-[10px] font-black transition-all">-1</button>
                                        <button onClick={(e) => { e.preventDefault(); updateStock(item.id, 1); }} className="flex-1 bg-white/5 hover:bg-green-600 py-1.5 text-[10px] font-black transition-all">+1</button>
                                        <button onClick={(e) => { e.preventDefault(); updateStock(item.id, 5); }} className="flex-1 bg-blue-600/20 text-blue-500 hover:bg-blue-600 hover:text-white py-1.5 text-[10px] font-black transition-all">+5</button>
                                    </div>
                                )}

                                <button
                                    onClick={() => addToCart(item)}
                                    disabled={item.stock <= 0}
                                    className={`w-full py-4 font-black text-[10px] uppercase tracking-widest transition-all shadow-lg active:scale-95 ${item.stock > 0 ? 'bg-blue-600 text-white hover:bg-white hover:text-black' : 'bg-gray-800 text-gray-500 opacity-50 cursor-not-allowed'}`}
                                >
                                    {item.stock > 0 ? 'ДОБАВИ В КОЛИЧКАТА' : 'ИЗЧЕРПАНО'}
                                </button>

                                {user?.email === 'admin@dvdshop.com' && (
                                    <div className="absolute top-4 right-4 z-40 flex gap-2">
                                        <button onClick={() => setEditingItem(item)} className="bg-black/80 p-2 text-yellow-500 hover:bg-yellow-500 hover:text-black transition-all rounded shadow-lg">
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </main>

            {/* MODAL */}
            {editingItem && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-md p-4">
                    <form onSubmit={handleSave} className="bg-[#0f0f0f] border border-white/10 p-10 max-w-xl w-full space-y-6 shadow-2xl">
                        <h2 className="text-2xl font-black italic border-b border-blue-600 pb-2 uppercase">УПРАВЛЕНИЕ</h2>
                        <input className="w-full bg-black border border-white/10 p-4 text-sm outline-none" placeholder="Име" value={editingItem.title || ''} onChange={e => setEditingItem({ ...editingItem, title: e.target.value })} required />

                        <div className="grid grid-cols-2 gap-4">
                            <input type="number" step="0.01" className="w-full bg-black border border-white/10 p-4 text-sm outline-none" placeholder="Цена" value={editingItem.price || ''} onChange={e => setEditingItem({ ...editingItem, price: e.target.value })} required />
                            <input type="number" className="w-full bg-black border border-white/10 p-4 text-sm outline-none" placeholder="Наличност (бр.)" value={editingItem.stock || 0} onChange={e => setEditingItem({ ...editingItem, stock: parseInt(e.target.value) || 0 })} required />
                        </div>

                        <textarea className="w-full bg-black border border-white/10 p-4 h-32 text-sm outline-none italic" placeholder="Описание" value={editingItem.description || ''} onChange={e => setEditingItem({ ...editingItem, description: e.target.value })} />
                        <input type="file" onChange={e => setImageFile(e.target.files?.[0] || null)} className="w-full text-xs text-gray-500" />

                        <div className="flex gap-4 pt-4">
                            <button type="submit" className="flex-1 bg-blue-600 py-4 font-black uppercase text-xs tracking-widest transition-all">ЗАПАЗИ</button>
                            <button type="button" onClick={() => setEditingItem(null)} className="px-8 border border-white/10 text-gray-500 py-4 font-black uppercase text-xs tracking-widest transition-all">ОТКАЗ</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}