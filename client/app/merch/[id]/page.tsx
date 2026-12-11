'use client';
import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

// 1. ТИПОВЕ
interface Merch {
    id: number;
    title: string;
    description: string;
    price: string;
    category: string;
    image_url?: string;
    stock: number;
}

interface StoredUser {
    email?: string;
    name?: string;
}

export default function MerchDetailsPage() {
    const { id } = useParams();
    const [item, setItem] = useState<Merch | null>(null);
    const [mounted, setMounted] = useState(false);
    const [loading, setLoading] = useState(true);
    const [user, setUser] = useState<StoredUser | null>(null);

    const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // 🔥 СТЕЙТ ЗА TOAST СЪОБЩЕНИЯ
    const [toast, setToast] = useState<{ message: string; visible: boolean; type?: 'success' | 'error' }>({
        message: '',
        visible: false,
        type: 'success',
    });

    // 🔥 ФУНКЦИЯ ЗА ПОКАЗВАНЕ НА TOAST
    const showToast = (message: string, type: 'success' | 'error' = 'success') => {
        if (toastTimeoutRef.current) {
            clearTimeout(toastTimeoutRef.current);
        }
        setToast({ message, visible: true, type });
        toastTimeoutRef.current = setTimeout(() => {
            setToast((prev) => ({ ...prev, visible: false }));
        }, 3000);
    };

    useEffect(() => {
        return () => {
            if (toastTimeoutRef.current) {
                clearTimeout(toastTimeoutRef.current);
            }
        };
    }, []);

    // 🔄 ЕФЕКТ: Зареждане на потребител и конкретния артикул
    useEffect(() => {
        setMounted(true);

        try {
            const rawUser = localStorage.getItem('user');
            setUser(rawUser ? JSON.parse(rawUser) : null);
        } catch {
            setUser(null);
        }

        if (!id) {
            setLoading(false);
            return;
        }

        const apiUrl = process.env.NEXT_PUBLIC_API_URL || '';
        fetch(`${apiUrl}/merch/${id}`, { cache: 'no-store' })
            .then((res) => {
                if (res.ok) return res.json();
                throw new Error('Не е намерен');
            })
            .then((data) => {
                setItem({ ...data, stock: Number(data.stock) || 0 });
                setLoading(false);
            })
            .catch((err) => {
                console.error('Грешка при зареждане на детайли:', err);
                setLoading(false);
            });
    }, [id]);

    const getImageSrc = (merchItem: Merch) => {
        const raw = merchItem.image_url?.trim();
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
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || '';
        return baseUrl ? `${baseUrl}/uploads/${cleanPath}` : `/uploads/${cleanPath}`;
    };

    // ⚡ ФУНКЦИЯ: Бързо обновяване на склада (Само за Админ)
    const updateStock = async (addAmount: number) => {
        if (!item) return;
        const currentStock = Number(item.stock) || 0;
        const newStock = currentStock + addAmount;
        if (newStock < 0) return;

        try {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || '';
            const res = await fetch(`${apiUrl}/merch/${item.id}/stock`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    newStock,
                    user_email: user?.email,
                }),
            });

            if (res.ok) {
                setItem({ ...item, stock: newStock });
            } else {
                showToast('Грешка при запис в базата.', 'error');
            }
        } catch {
            showToast('Грешка при комуникация със сървъра.', 'error');
        }
    };

    // 🛒 ФУНКЦИЯ: Добавяне в количката
    const addToCart = () => {
        if (!item) return;

        if (item.stock <= 0) {
            showToast('Съжаляваме, този артикул е изчерпан.', 'error');
            return;
        }

        const cartItem = {
            id: item.id,
            title: item.title,
            finalPrice: item.price,
            image_url: item.image_url,
            orderType: 'buy',
            category: 'merch',
        };

        try {
            const existingCart = JSON.parse(localStorage.getItem('cart') || '[]');
            const updatedCart = [...existingCart, cartItem];
            localStorage.setItem('cart', JSON.stringify(updatedCart));

            window.dispatchEvent(new Event('storage'));
            showToast(`Успешно добавихте ${item.title} в количката!`, 'success');
        } catch (error) {
            console.error('Грешка при запис в количката:', error);
            showToast('Възникна проблем при добавянето.', 'error');
        }
    };

    if (!mounted) return <div className="min-h-screen bg-[#0a0a0a]" />;

    if (loading) {
        return (
            <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center text-white italic animate-pulse tracking-widest">
                ЗАРЕЖДАНЕ НА ДЕТАЙЛИ...
            </div>
        );
    }

    if (!item) {
        return (
            <div className="min-h-screen bg-[#0a0a0a] flex flex-col items-center justify-center text-white gap-6">
                <p className="italic text-gray-500 uppercase tracking-widest text-xs">АРТИКУЛЪТ ЛИПСВА.</p>
                <Link
                    href="/merch"
                    className="px-8 py-3 border border-blue-600 text-blue-500 text-[10px] font-black hover:bg-blue-600 hover:text-white transition-all uppercase tracking-widest"
                >
                    ОБРАТНО КЪМ КАТАЛОГА
                </Link>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white pt-32 pb-20 px-6 font-sans relative">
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

            <div className="max-w-6xl mx-auto">
                <Link
                    href="/merch"
                    className="text-[10px] font-bold uppercase tracking-[0.3em] text-gray-500 hover:text-blue-500 mb-12 inline-block transition-colors"
                >
                    [ ← ОБРАТНО КЪМ МЪРЧА ]
                </Link>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-start">
                    {/* СНИМКА */}
                    <div className="lg:col-span-5">
                        <div className="relative aspect-square border border-white/10 shadow-2xl overflow-hidden group bg-[#111]">
                            <img
                                src={getImageSrc(item)}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-1000 opacity-90 group-hover:opacity-100"
                                alt={item.title}
                                onError={(e) => {
                                    e.currentTarget.onerror = null;
                                    e.currentTarget.src = '/hero-cinema.jpg';
                                }}
                            />
                        </div>
                    </div>

                    {/* ИНФОРМАЦИЯ */}
                    <div className="lg:col-span-7 space-y-10">
                        <div>
                            {/* 🔥 СЕКЦИЯ КАТЕГОРИЯ + НАЛИЧНОСТ */}
                            <div className="flex flex-wrap items-center gap-4 mb-4">
                                <span className="text-blue-600 font-black uppercase tracking-[0.4em] text-[10px] italic">
                                    {item.category || 'OFFICIAL COLLECTIBLE'}
                                </span>

                                {/* 🔥 ВИЗУАЛЕН ИНДИКАТОР ЗА СКЛАД */}
                                <div
                                    className={`px-2 py-0.5 border ${
                                        item.stock > 0
                                            ? 'border-green-500/30 bg-green-500/10'
                                            : 'border-red-500/30 bg-red-500/10'
                                    }`}
                                >
                                    <p
                                        className={`text-[9px] font-black tracking-widest uppercase ${
                                            item.stock > 0 ? 'text-green-500' : 'text-red-500 animate-pulse'
                                        }`}
                                    >
                                        {item.stock > 0 ? `НАЛИЧНИ: ${item.stock} БР.` : 'ИЗЧЕРПАНО'}
                                    </p>
                                </div>
                            </div>

                            <h1 className="text-5xl md:text-7xl font-black uppercase italic tracking-tighter leading-none text-white">
                                {item.title}
                            </h1>
                        </div>

                        <div className="bg-[#111] p-6 sm:p-10 border-l-4 border-blue-600 shadow-2xl">
                            <p className="text-gray-300 italic font-light leading-relaxed text-base md:text-lg whitespace-pre-line">
                                {item.description || 'Няма налично описание.'}
                            </p>
                        </div>

                        {/* 🔥 ТАЕН АДМИН ПАНЕЛ */}
                        {user?.email === 'admin@dvdshop.com' && (
                            <div className="p-6 bg-blue-900/10 border border-blue-500/30 shadow-[0_0_30px_rgba(37,99,235,0.05)]">
                                <h3 className="text-blue-500 text-[10px] font-black uppercase tracking-widest mb-4">
                                    ⚙️ Админ Контрол: Наличност ({item.stock} бр.)
                                </h3>
                                <div className="flex flex-wrap gap-2">
                                    <button
                                        type="button"
                                        onClick={() => updateStock(-1)}
                                        className="w-12 h-12 bg-black border border-white/10 hover:bg-red-600 transition-all font-black text-lg"
                                    >
                                        -1
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => updateStock(1)}
                                        className="w-12 h-12 bg-black border border-white/10 hover:bg-green-600 transition-all font-black text-lg"
                                    >
                                        +1
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => updateStock(5)}
                                        className="px-6 h-12 bg-white/5 border border-white/10 hover:bg-white hover:text-black transition-all text-[10px] font-black tracking-widest"
                                    >
                                        + 5 бр.
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => updateStock(10)}
                                        className="px-6 h-12 bg-blue-600 text-white hover:bg-white hover:text-black transition-all text-[10px] font-black tracking-widest"
                                    >
                                        + 10 бр.
                                    </button>
                                </div>
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-10 pt-6">
                            <div className="text-5xl font-black text-blue-600 italic tracking-tighter">
                                {Number.isFinite(parseFloat(item.price)) ? parseFloat(item.price).toFixed(2) : '0.00'}{' '}
                                <span className="text-sm uppercase not-italic ml-1 text-white/50">EUR.</span>
                            </div>

                            {/* 🔥 БУТОН СЪС ЗАЩИТА */}
                            <button
                                type="button"
                                onClick={addToCart}
                                disabled={item.stock <= 0}
                                className={`w-full sm:w-auto px-12 py-5 font-black uppercase text-xs tracking-[0.2em] transition-all shadow-xl active:scale-95 cursor-pointer relative z-50 ${
                                    item.stock > 0
                                        ? 'bg-white text-black hover:bg-blue-600 hover:text-white'
                                        : 'bg-gray-800 text-gray-500 opacity-50 cursor-not-allowed'
                                }`}
                            >
                                {item.stock > 0 ? 'ДОБАВИ В КОЛИЧКАТА' : 'ИЗЧЕРПАНО'}
                            </button>
                        </div>

                        <div className="pt-10 border-t border-white/5 grid grid-cols-2 gap-8 text-[10px] font-bold uppercase tracking-widest text-gray-600">
                            <div className="flex items-center gap-3">
                                <span className="w-2 h-2 bg-blue-600 rounded-full" />
                                ОФИЦИАЛЕН ПРОДУКТ
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="w-2 h-2 bg-blue-600 rounded-full" />
                                ЕКСКЛУЗИВНО В DVD-PROJECT
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}