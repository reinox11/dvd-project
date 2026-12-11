'use client';
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

// 1. СТРИКТНИ ТИПОВЕ
interface User {
    name: string;
    email: string;
    role?: string;
}

interface Merch {
    id: number;
    title: string;
    description: string;
    price: string;
    category: string;
    image_url?: string;
    stock: number;
}

export default function MerchPage() {
    const [merchItems, setMerchItems] = useState<Merch[]>([]);
    const [user, setUser] = useState<User | null>(null);
    const [mounted, setMounted] = useState(false);
    const [editingItem, setEditingItem] = useState<Partial<Merch> | null>(null);
    const [imageFile, setImageFile] = useState<File | null>(null);

    const [favorites, setFavorites] = useState<number[]>([]);

    const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [toast, setToast] = useState<{ message: string; visible: boolean; type?: 'success' | 'error' }>({
        message: '',
        visible: false,
        type: 'success',
    });
    const [customModal, setCustomModal] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        onConfirm: () => void;
    }>({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: () => {},
    });

    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        if (toastTimeoutRef.current) {
            clearTimeout(toastTimeoutRef.current);
        }
        setToast({ message, visible: true, type });
        toastTimeoutRef.current = setTimeout(() => {
            setToast((prev) => ({ ...prev, visible: false }));
        }, 3000);
    };

    const showConfirm = (title: string, message: string, onConfirmCallback: () => void) => {
        setCustomModal({
            isOpen: true,
            title,
            message,
            onConfirm: () => {
                setCustomModal((prev) => ({ ...prev, isOpen: false }));
                onConfirmCallback();
            },
        });
    };

    useEffect(() => {
        return () => {
            if (toastTimeoutRef.current) {
                clearTimeout(toastTimeoutRef.current);
            }
        };
    }, []);

    const getApiBase = () => (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');

    const getImageSrc = (item: Merch) => {
        const raw = item.image_url?.trim();
        if (!raw) {
            return '/hero-cinema.jpg';
        }
        if (raw.startsWith('http://') || raw.startsWith('https://')) {
            return raw;
        }
        if (raw.startsWith('/')) {
            return raw;
        }
        const cleanPath = raw.replace(/^\/?uploads\//, '');
        const baseUrl = getApiBase();
        return baseUrl ? `${baseUrl}/uploads/${cleanPath}` : `/uploads/${cleanPath}`;
    };

    const toggleFavorite = (e: React.MouseEvent, id: number, title: string) => {
        e.preventDefault();
        e.stopPropagation();

        let newFavs: number[];
        if (favorites.includes(id)) {
            newFavs = favorites.filter((favId) => favId !== id);
            showToast(`"${title}" е премахнат от любими.`, 'success');
        } else {
            newFavs = [...favorites, id];
            showToast(`"${title}" е добавен в любими! ❤️`, 'success');
        }

        setFavorites(newFavs);
        localStorage.setItem('merchFavorites', JSON.stringify(newFavs));
        window.dispatchEvent(new Event('storage'));
    };

    useEffect(() => {
        setMounted(true);

        if (typeof window !== 'undefined') {
            const storedUser = localStorage.getItem('user');
            if (storedUser) {
                try {
                    setUser(JSON.parse(storedUser));
                } catch {
                    setUser(null);
                }
            }

            const storedFavs = localStorage.getItem('merchFavorites');
            if (storedFavs) {
                try {
                    setFavorites(JSON.parse(storedFavs));
                } catch {
                    setFavorites([]);
                }
            }
        }

        const baseUrl = getApiBase();
        fetch(`${baseUrl}/merch`, { cache: 'no-store' })
            .then((res) => res.json())
            .then((data) => {
                setMerchItems(Array.isArray(data) ? data : []);
            })
            .catch((err) => console.error('Грешка при зареждане:', err));
    }, []);

    const updateStock = async (productId: number, addAmount: number) => {
        const product = merchItems.find((p) => p.id === productId);
        if (!product) return;

        const currentStock = Number(product.stock) || 0;
        const newStock = currentStock + addAmount;
        if (newStock < 0) return;

        try {
            const baseUrl = getApiBase();
            const res = await fetch(`${baseUrl}/merch/${productId}/stock`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    newStock,
                    user_email: user?.email,
                }),
            });

            if (res.ok) {
                setMerchItems((prev) => prev.map((p) => (p.id === productId ? { ...p, stock: newStock } : p)));
            } else {
                showToast('Грешка при запис в базата.', 'error');
            }
        } catch (err) {
            console.error('Грешка при промяна на наличност:', err);
            showToast('Проблем с връзката към сървъра.', 'error');
        }
    };

    const addToCart = (product: Merch) => {
        const currentStock = Number(product.stock) || 0;
        if (currentStock <= 0) {
            showToast('Съжаляваме, този артикул е изчерпан.', 'error');
            return;
        }

        const cartItem = {
            id: product.id,
            title: product.title,
            finalPrice: product.price,
            image_url: product.image_url,
            orderType: 'buy',
            category: 'merch',
        };

        const existingCart = JSON.parse(localStorage.getItem('cart') || '[]');
        localStorage.setItem('cart', JSON.stringify([...existingCart, cartItem]));

        window.dispatchEvent(new Event('storage'));
        showToast(`${product.title} е добавен в количката!`, 'success');
    };

    const handleSave = (e: React.FormEvent) => {
        e.preventDefault();
        const formData = new FormData();
        formData.append('title', editingItem?.title || '');
        formData.append('description', editingItem?.description || '');
        formData.append('price', editingItem?.price || '');
        formData.append('category', editingItem?.category || 'OFFICIAL MERCH');
        formData.append('stock', String(editingItem?.stock ?? 10));
        if (imageFile) formData.append('image', imageFile);

        const baseUrl = getApiBase();
        const isEdit = !!editingItem?.id;
        const url = isEdit ? `${baseUrl}/merch/${editingItem.id}` : `${baseUrl}/merch`;
        const method = isEdit ? 'PUT' : 'POST';

        fetch(url, { method, body: formData })
            .then((res) => {
                if (res.ok) {
                    setEditingItem(null);
                    setImageFile(null);
                    showToast('Артикулът е запазен успешно!', 'success');
                    return fetch(`${baseUrl}/merch`, { cache: 'no-store' });
                }
                throw new Error('Грешка');
            })
            .then((res) => res.json())
            .then((data) => setMerchItems(Array.isArray(data) ? data : []))
            .catch(() => showToast('Проблем при запис в базата.', 'error'));
    };

    const handleDelete = (id: number) => {
        showConfirm('Изтриване на артикул', 'Сигурен ли си, че искаш да изтриеш този артикул завинаги?', () => {
            const baseUrl = getApiBase();
            fetch(`${baseUrl}/merch/${id}`, { method: 'DELETE' })
                .then((res) => {
                    if (res.ok) {
                        setMerchItems((prev) => prev.filter((item) => item.id !== id));
                        showToast('Артикулът е изтрит.', 'success');
                    }
                })
                .catch(() => showToast('Грешка при триене', 'error'));
        });
    };

    if (!mounted) return <div className="min-h-screen bg-[#0a0a0a]" />;

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white font-sans relative">
            {/* 🔥 TOAST ИЗВЕСТИЕ */}
            <div
                className={`fixed bottom-6 right-6 z-[300] transition-all duration-500 transform ${
                    toast.visible ? 'translate-y-0 opacity-100' : 'translate-y-10 opacity-0 pointer-events-none'
                }`}
            >
                <div
                    className={`px-6 py-4 border backdrop-blur-md shadow-2xl flex items-center gap-3 ${
                        toast.type === 'error'
                            ? 'bg-red-900/20 border-red-600/50 text-red-500'
                            : 'bg-[#111] border-blue-600/30 text-blue-500'
                    }`}
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        {toast.type === 'error' ? (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        ) : (
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                        )}
                    </svg>
                    <p className="text-[10px] font-black uppercase tracking-widest text-white">{toast.message}</p>
                </div>
            </div>

            {/* 🔥 КРАСИВ CONFIRM МОДАЛ ЗА ИЗТРИВАНЕ */}
            {customModal.isOpen && (
                <div className="fixed inset-0 z-[400] flex items-center justify-center bg-black/90 backdrop-blur-sm p-4">
                    <div className="bg-[#111] border border-white/10 p-8 max-w-md w-full shadow-2xl text-center">
                        <h3 className="text-xl font-black uppercase italic tracking-tighter text-red-500 mb-4">{customModal.title}</h3>
                        <p className="text-sm text-gray-300 mb-8">{customModal.message}</p>

                        <div className="flex gap-4 justify-center">
                            <button
                                type="button"
                                onClick={() => setCustomModal((prev) => ({ ...prev, isOpen: false }))}
                                className="px-6 py-3 border border-white/10 text-gray-400 hover:text-white hover:bg-white/5 text-[10px] font-black uppercase tracking-widest transition-colors"
                            >
                                ОТКАЗ
                            </button>
                            <button
                                type="button"
                                onClick={customModal.onConfirm}
                                className="px-8 py-3 bg-red-600 text-white text-[10px] font-black uppercase tracking-widest hover:bg-white hover:text-black transition-all shadow-lg active:scale-95"
                            >
                                ИЗТРИЙ
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* HERO СЕКЦИЯ */}
            <section className="relative h-[50vh] flex items-center justify-center overflow-hidden border-b border-white/5">
                <div className="absolute inset-0">
                    <img src="/hero-cinema.jpg" className="w-full h-full object-cover opacity-20" alt="Hero" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-transparent to-[#0a0a0a]" />
                </div>
                <div className="relative z-10 text-center">
                    <h1 className="text-5xl md:text-8xl font-black uppercase tracking-tighter italic mb-4">
                        OFFICIAL <span className="text-blue-600">MERCH</span>
                    </h1>
                </div>
            </section>

            <main className="max-w-[1500px] mx-auto px-4 md:px-8 py-20">
                {/* HEADER С БУТОН ЗА АДМИН */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-16 border-l-4 border-blue-600 pl-6">
                    <h2 className="text-2xl md:text-4xl font-black uppercase italic">КАТАЛОГ</h2>

                    {user?.email === 'admin@dvdshop.com' && (
                        <button
                            type="button"
                            onClick={() => setEditingItem({ stock: 10 })}
                            className="bg-blue-600 hover:bg-white hover:text-black text-white px-10 py-4 font-black uppercase text-[10px] tracking-widest transition-all shadow-xl active:scale-95 mt-4 md:mt-0"
                        >
                            + ДОБАВИ НОВ АРТИКУЛ
                        </button>
                    )}
                </div>

                {/* GRID С АРТИКУЛИ */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6 md:gap-10">
                    {merchItems.map((item) => {
                        const currentStock = Number(item.stock) || 0;
                        return (
                            <div key={item.id} className="group relative flex flex-col">
                                <div className="relative aspect-square overflow-hidden bg-[#111] border border-white/5 group-hover:border-blue-600 transition-all duration-500 shadow-2xl">
                                    <Link href={`/merch/${item.id}`}>
                                        <img
                                            src={getImageSrc(item)}
                                            className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition duration-700 cursor-pointer"
                                            alt={item.title}
                                            onError={(e) => {
                                                e.currentTarget.onerror = null;
                                                e.currentTarget.src = '/hero-cinema.jpg';
                                            }}
                                        />
                                    </Link>

                                    {/* ⭐ БУТОН ЗА ЛЮБИМИ (СЪРЦЕ) */}
                                    <button
                                        type="button"
                                        onClick={(e) => toggleFavorite(e, item.id, item.title)}
                                        className="absolute top-2 right-2 z-30 p-2 rounded-full bg-black/40 backdrop-blur-md border border-white/10 hover:scale-110 active:scale-95 transition-all"
                                    >
                                        <svg
                                            xmlns="http://www.w3.org/2000/svg"
                                            fill={favorites.includes(item.id) ? 'red' : 'none'}
                                            viewBox="0 0 24 24"
                                            strokeWidth={1.5}
                                            stroke={favorites.includes(item.id) ? 'red' : 'white'}
                                            className="w-4 h-4 transition-colors"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
                                            />
                                        </svg>
                                    </button>

                                    <div className="absolute bottom-2 left-2 z-10">
                                        <span
                                            className={`text-[7px] font-black uppercase px-2 py-0.5 border ${
                                                currentStock > 0
                                                    ? 'bg-green-600/20 text-green-500 border-green-500/30'
                                                    : 'bg-red-600/20 text-red-600 border-red-600/30 animate-pulse'
                                            }`}
                                        >
                                            {currentStock > 0 ? `STOCK: ${currentStock}` : 'SOLD OUT'}
                                        </span>
                                    </div>

                                    {user?.email === 'admin@dvdshop.com' && (
                                        <div className="absolute top-4 left-4 z-40 flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setEditingItem(item)}
                                                className="bg-black/60 p-2 text-yellow-500 hover:bg-yellow-500 hover:text-black transition-all rounded-lg shadow-lg"
                                            >
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                                </svg>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDelete(item.id)}
                                                className="bg-black/60 p-2 text-red-500 hover:bg-red-600 hover:text-white transition-all rounded-lg shadow-lg"
                                            >
                                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                </svg>
                                            </button>
                                        </div>
                                    )}

                                    <div className="absolute inset-0 hidden md:flex items-end p-4 opacity-0 group-hover:opacity-100 bg-gradient-to-t from-black/90 to-transparent pointer-events-none transition-opacity duration-300">
                                        <button
                                            type="button"
                                            disabled={currentStock <= 0}
                                            onClick={(e) => {
                                                e.preventDefault();
                                                addToCart(item);
                                            }}
                                            className={`w-full py-3 font-black text-[10px] uppercase tracking-widest pointer-events-auto shadow-xl active:scale-95 transition ${
                                                currentStock > 0 ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                                            }`}
                                        >
                                            {currentStock > 0 ? 'ДОБАВИ В КОЛИЧКАТА' : 'ИЗЧЕРПАНО'}
                                        </button>
                                    </div>
                                </div>

                                <div className="mt-5 space-y-1 flex-grow flex flex-col">
                                    <p className="text-blue-500 text-[8px] font-black uppercase tracking-widest">{item.category}</p>

                                    <Link href={`/merch/${item.id}`}>
                                        <h3 className="text-sm md:text-lg font-bold uppercase italic truncate hover:text-blue-400 transition cursor-pointer">
                                            {item.title}
                                        </h3>
                                    </Link>

                                    <div className="flex items-center justify-between mt-1">
                                        <p className="text-xl font-black text-white">{item.price} EUR.</p>
                                        <p
                                            className={`text-[9px] font-black uppercase tracking-widest ${
                                                currentStock > 0 ? 'text-green-500' : 'text-red-600'
                                            }`}
                                        >
                                            {currentStock > 0 ? `${currentStock} бр.` : 'ИЗЧЕРПАНО'}
                                        </p>
                                    </div>

                                    {user?.email === 'admin@dvdshop.com' && (
                                        <div className="flex gap-1 mt-3 pt-3 border-t border-white/5">
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    updateStock(item.id, -1);
                                                }}
                                                className="flex-1 bg-white/5 hover:bg-red-600 py-1.5 text-[10px] font-black transition-all"
                                            >
                                                -1
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    updateStock(item.id, 1);
                                                }}
                                                className="flex-1 bg-white/5 hover:bg-green-600 py-1.5 text-[10px] font-black transition-all"
                                            >
                                                +1
                                            </button>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    updateStock(item.id, 5);
                                                }}
                                                className="flex-1 bg-blue-600/20 text-blue-500 hover:bg-blue-600 hover:text-white py-1.5 text-[10px] font-black transition-all"
                                            >
                                                +5
                                            </button>
                                        </div>
                                    )}

                                    <button
                                        type="button"
                                        disabled={currentStock <= 0}
                                        onClick={() => addToCart(item)}
                                        className={`md:hidden w-full py-2 font-black text-[8px] uppercase tracking-widest mt-auto active:scale-95 transition ${
                                            currentStock > 0 ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                                        }`}
                                    >
                                        {currentStock > 0 ? 'КУПИ' : 'ИЗЧЕРПАН'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </main>

            {/* 🔥 МОДАЛ ЗА АДМИН (Add/Edit) */}
            {editingItem && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/98 backdrop-blur-md p-4">
                    <form
                        onSubmit={handleSave}
                        className="bg-[#0f0f0f] border border-white/10 p-6 sm:p-8 md:p-12 max-w-2xl w-full space-y-6 sm:space-y-8 shadow-2xl animate-in fade-in zoom-in duration-300"
                    >
                        <h2 className="text-3xl font-black uppercase italic border-b-2 border-blue-600 pb-4">УПРАВЛЕНИЕ НА МЪРЧ</h2>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-8">
                            <div className="md:col-span-2 space-y-2">
                                <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Заглавие</label>
                                <input
                                    className="w-full bg-black border border-white/10 p-4 text-base md:text-sm focus:border-blue-600 outline-none text-white transition-all"
                                    placeholder="Напр. Venom Hat"
                                    value={editingItem.title || ''}
                                    onChange={(e) => setEditingItem({ ...editingItem, title: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Цена (EUR.)</label>
                                <input
                                    type="number"
                                    step="0.01"
                                    className="w-full bg-black border border-white/10 p-4 text-base md:text-sm focus:border-blue-600 outline-none text-white transition-all"
                                    placeholder="0.00"
                                    value={editingItem.price || ''}
                                    onChange={(e) => setEditingItem({ ...editingItem, price: e.target.value })}
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Първоначална Наличност (бр.)</label>
                            <input
                                type="number"
                                className="w-full bg-black border border-white/10 p-4 text-base md:text-sm focus:border-blue-600 outline-none text-white transition-all"
                                placeholder="10"
                                value={editingItem.stock ?? 0}
                                onChange={(e) => setEditingItem({ ...editingItem, stock: parseInt(e.target.value, 10) || 0 })}
                                required
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Описание</label>
                            <textarea
                                className="w-full bg-black border border-white/10 p-4 text-base md:text-sm h-32 focus:border-blue-600 outline-none text-white italic transition-all"
                                placeholder="Напиши защо този артикул е специален..."
                                value={editingItem.description || ''}
                                onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest">Снимка</label>
                            <input
                                type="file"
                                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                                className="w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-6 file:border-0 file:text-[10px] file:font-black file:bg-blue-600 file:text-white hover:file:bg-white hover:file:text-black transition-all cursor-pointer"
                            />
                        </div>

                        <div className="flex flex-col sm:flex-row gap-4 pt-4">
                            <button
                                type="submit"
                                className="flex-1 bg-blue-600 text-white py-5 font-black uppercase text-xs tracking-widest hover:bg-white hover:text-black transition-all shadow-xl"
                            >
                                ЗАПАЗИ ПРОМЕНИТЕ
                            </button>
                            <button
                                type="button"
                                onClick={() => setEditingItem(null)}
                                className="px-10 border border-white/10 text-gray-400 py-5 font-black uppercase text-xs tracking-widest hover:bg-red-600 hover:text-white transition-all"
                            >
                                ОТКАЗ
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}