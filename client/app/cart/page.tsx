'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

// 💰 КОНСТАНТА ЗА ДЕПОЗИТ
const RENTAL_DEPOSIT = 20.00;

interface CartItem {
    id: number;
    title: string;
    finalPrice?: string;
    priceBuy?: string | number;
    price?: string | number;
    image_url?: string;
    orderType: 'buy' | 'rent';
    format?: 'DVD' | 'VHS' | string;
    category?: string;
}

function calculateTotal(items: CartItem[]): number {
    return items.reduce((acc: number, item: CartItem) => {
        const rawPrice = item.finalPrice || item.priceBuy || item.price || '0';
        const basePrice = parseFloat(rawPrice.toString()) || 0;
        const itemTotal = item.orderType === 'rent' ? basePrice + RENTAL_DEPOSIT : basePrice;
        return acc + itemTotal;
    }, 0);
}

function CartContent() {
    const router = useRouter();
    const [mounted, setMounted] = useState(false);
    const [cartItems, setCartItems] = useState<CartItem[]>([]);
    const [totalToPay, setTotalToPay] = useState(0);

    useEffect(() => {
        const loadCartData = () => {
            const stored = localStorage.getItem('cart');
            if (stored) {
                try {
                    const parsed: CartItem[] = JSON.parse(stored);
                    setCartItems(parsed);
                    setTotalToPay(calculateTotal(parsed));
                } catch {
                    setCartItems([]);
                    setTotalToPay(0);
                }
            }
            setMounted(true);
        };
        loadCartData();
    }, []);

    const removeFromCart = (index: number) => {
        const newCart = cartItems.filter((_, i) => i !== index);
        localStorage.setItem('cart', JSON.stringify(newCart));
        setCartItems(newCart);
        setTotalToPay(calculateTotal(newCart));
        window.dispatchEvent(new Event('storage'));
    };

    const getImageSrc = (item: CartItem) => {
        const raw = item.image_url?.trim();
        if (!raw) {
            return `/${item.title.toLowerCase().trim().replace(/\s+/g, '-')}.jpg`;
        }
        if (raw.startsWith('http://') || raw.startsWith('https://')) {
            return raw;
        }
        if (raw.startsWith('/')) {
            return raw;
        }
        const cleanPath = raw.replace(/^\/?uploads\//, '');
        const baseUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001').replace(/\/$/, '');
        return `${baseUrl}/uploads/${cleanPath}`;
    };

    if (!mounted) return <div className="min-h-screen bg-[#0a0a0a]" />;

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white pt-24 pb-20 px-4 font-sans uppercase overflow-x-hidden">
            <div className="max-w-4xl mx-auto">
                <div className="border-l-4 border-blue-600 pl-6 mb-12">
                    <h1 className="text-4xl sm:text-5xl font-black italic tracking-tighter text-blue-600">Количка</h1>
                </div>

                {cartItems.length > 0 ? (
                    <div className="space-y-6">
                        {cartItems.map((item, index) => {
                            const isRent = item.orderType === 'rent';
                            const isVhs = item.format?.toUpperCase() === 'VHS';
                            const isMovie = item.category === 'Филми';

                            const rawPrice = item.finalPrice || item.priceBuy || item.price || '0';
                            const basePrice = parseFloat(rawPrice.toString()) || 0;
                            const itemTotal = isRent ? basePrice + RENTAL_DEPOSIT : basePrice;

                            return (
                                <div
                                    key={`${item.id}-${index}`}
                                    className="bg-[#111] border border-white/10 p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6 shadow-2xl relative group"
                                >
                                    <div className="flex items-start sm:items-center gap-4 sm:gap-6 w-full min-w-0">
                                        <div className="relative w-20 h-24 sm:w-24 sm:h-32 bg-white border border-white/10 shrink-0 overflow-hidden">
                                            <img
                                                src={getImageSrc(item)}
                                                className="w-full h-full object-contain p-1 group-hover:scale-105 transition-transform duration-500"
                                                alt={item.title}
                                                onError={(e) => {
                                                    e.currentTarget.onerror = null;
                                                    e.currentTarget.src = '/hero-cinema.jpg';
                                                }}
                                            />

                                            {isMovie && (
                                                <div
                                                    className={`absolute top-0 right-0 px-2 py-0.5 text-[9px] font-black text-white ${
                                                        isVhs ? 'bg-red-600' : 'bg-blue-600'
                                                    }`}
                                                >
                                                    {isVhs ? 'VHS' : 'DVD'}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex-1 min-w-0">
                                            <h3 className="text-lg sm:text-2xl font-black italic tracking-tight mb-2 leading-tight break-words">
                                                {item.title}
                                            </h3>

                                            <div className="flex flex-col gap-2">
                                                <div className="flex flex-wrap items-center gap-3">
                                                    {isMovie && (
                                                        <span
                                                            className={`${
                                                                isVhs ? 'bg-red-600' : 'bg-blue-600'
                                                            } text-[9px] px-2 py-0.5 font-bold tracking-widest text-white`}
                                                        >
                                                            {isVhs ? 'ANALOG TAPE' : 'DIGITAL DISK'}
                                                        </span>
                                                    )}

                                                    <p className="text-xl sm:text-2xl font-black italic">
                                                        {itemTotal.toFixed(2)}{' '}
                                                        <span className="text-xs text-gray-500 not-italic">EUR.</span>
                                                    </p>
                                                </div>

                                                {isRent && isMovie && (
                                                    <p className="text-[10px] text-gray-500 font-bold italic tracking-wider">
                                                        ( {basePrice.toFixed(2)} EUR. ТАКСА + {RENTAL_DEPOSIT.toFixed(2)} EUR. ДЕПОЗИТ )
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => removeFromCart(index)}
                                        className="self-end sm:self-center shrink-0 whitespace-nowrap text-red-400/80 hover:text-red-500 font-black text-[10px] tracking-widest transition-colors px-3 py-2 border border-white/10 hover:border-red-500/40 bg-black/40 cursor-pointer"
                                    >
                                        [ ПРЕМАХНИ ]
                                    </button>
                                </div>
                            );
                        })}

                        <div className="mt-12 bg-[#111] border-t-2 border-blue-600 p-6 sm:p-8 flex flex-col md:flex-row justify-between items-center gap-6 shadow-2xl">
                            <div className="text-center md:text-left">
                                <p className="text-[10px] font-black tracking-[0.3em] text-gray-500 italic">ОБЩА СУМА ЗА ПЛАЩАНЕ</p>
                                <p className="text-4xl sm:text-6xl font-black italic tracking-tighter text-blue-600">
                                    {totalToPay.toFixed(2)} <span className="text-xl sm:text-2xl opacity-50">EUR.</span>
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => router.push('/checkout')}
                                className="w-full md:w-auto bg-blue-600 text-white px-12 sm:px-16 py-5 sm:py-6 font-black text-sm tracking-widest hover:bg-white hover:text-black transition-all active:scale-95 shadow-lg shadow-blue-600/20 cursor-pointer"
                            >
                                КЪМ ПЛАЩАНЕ
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="text-center py-32 border-2 border-dashed border-white/5 bg-[#111]/30">
                        <p className="text-gray-600 font-black tracking-[0.5em] italic">КОЛИЧКАТА Е ПРАЗНА</p>
                        <Link
                            href="/"
                            className="inline-block mt-8 bg-white text-black px-12 py-4 font-black text-[10px] tracking-widest hover:bg-blue-600 hover:text-white transition-all"
                        >
                            НАЗАД КЪМ МАГАЗИНА
                        </Link>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function CartPage() {
    return (
        <Suspense fallback={<div className="min-h-screen bg-[#0a0a0a]" />}>
            <CartContent />
        </Suspense>
    );
}