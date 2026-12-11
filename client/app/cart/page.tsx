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
    format: 'DVD' | 'VHS' | string;
    category?: string; // 🔥 ДОБАВЕНО: За да различаваме филми от техника/мърч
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
                const parsed: CartItem[] = JSON.parse(stored);

                const sum = parsed.reduce((acc: number, item: CartItem) => {
                    const rawPrice = item.finalPrice || item.priceBuy || item.price || "0";
                    const basePrice = parseFloat(rawPrice.toString());
                    const itemTotal = item.orderType === 'rent' ? basePrice + RENTAL_DEPOSIT : basePrice;
                    return acc + itemTotal;
                }, 0);

                setCartItems(parsed);
                setTotalToPay(sum);
            }
            setMounted(true);
        };
        loadCartData();
    }, []);

    const removeFromCart = (index: number) => {
        const newCart = [...cartItems];
        newCart.splice(index, 1);
        localStorage.setItem('cart', JSON.stringify(newCart));
        setCartItems(newCart);

        const newTotal = newCart.reduce((acc, item) => {
            const rawPrice = item.finalPrice || item.priceBuy || item.price || "0";
            const basePrice = parseFloat(rawPrice.toString());
            return acc + (item.orderType === 'rent' ? basePrice + RENTAL_DEPOSIT : basePrice);
        }, 0);
        setTotalToPay(newTotal);
        window.dispatchEvent(new Event('storage'));
    };

    const getImageSrc = (item: CartItem) => {
        const raw = item.image_url;
        if (!raw) {
            return `/${item.title.toLowerCase().replace(/\s+/g, '-')}.jpg`;
        }
        if (raw.startsWith('http://') || raw.startsWith('https://')) {
            return raw;
        }
        const cleanPath = raw.replace(/^\/?uploads\//, '');
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
        return `${baseUrl}/uploads/${cleanPath}`;
    };

    if (!mounted) return <div className="min-h-screen bg-[#0a0a0a]" />;

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white pt-24 pb-20 px-4 font-sans uppercase">
            <div className="max-w-4xl mx-auto">
                <div className="border-l-4 border-blue-600 pl-6 mb-12">
                    <h1 className="text-5xl font-black italic tracking-tighter text-blue-600">Количка</h1>
                </div>

                {cartItems.length > 0 ? (
                    <div className="space-y-6">
                        {cartItems.map((item, index) => {
                            const isRent = item.orderType === 'rent';
                            const isVhs = item.format?.toUpperCase() === 'VHS';

                            // 🔥 ЛОГИКА: Проверяваме дали категорията е "Филми"
                            // (Ако името в базата ти е "Movies", смени го тук)
                            const isMovie = item.category === 'Филми';

                            const rawPrice = item.finalPrice || item.priceBuy || item.price || "0";
                            const basePrice = parseFloat(rawPrice.toString());
                            const itemTotal = isRent ? (basePrice + RENTAL_DEPOSIT) : basePrice;

                            return (
                                <div key={index} className="bg-[#111] border border-white/5 p-6 flex items-center justify-between gap-6 shadow-2xl relative overflow-hidden group">
                                    <div className="flex items-center gap-6 w-full">

                                        <div className="relative w-24 h-32 border border-white/10 shrink-0 overflow-hidden">
                                            <img src={getImageSrc(item)} className="w-full h-full object-cover grayscale group-hover:grayscale-0 transition-all duration-500" alt="" />

                                            {/* 🔥 ФИКС 1: Показваме малкия бейдж само ако е филм */}
                                            {isMovie && (
                                                <div className={`absolute top-0 right-0 px-2 py-0.5 text-[9px] font-black ${isVhs ? 'bg-red-600' : 'bg-blue-600'}`}>
                                                    {isVhs ? 'VHS' : 'DVD'}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex-1">
                                            <h3 className="text-2xl font-black italic tracking-tight mb-2 leading-none">{item.title}</h3>

                                            <div className="flex flex-col gap-2">
                                                <div className="flex items-center gap-4">

                                                    {/* 🔥 ФИКС 2: Показваме етикета (Digital Disk/Analog Tape) само ако е филм */}
                                                    {isMovie && (
                                                        <span className={`${isVhs ? 'bg-red-600' : 'bg-blue-600'} text-[9px] px-2 py-0.5 font-bold tracking-widest`}>
                                                            {isVhs ? 'ANALOG TAPE' : 'DIGITAL DISK'}
                                                        </span>
                                                    )}

                                                    <p className="text-2xl font-black italic">
                                                        {itemTotal.toFixed(2)} <span className="text-xs text-gray-500 not-italic">EUR.</span>
                                                    </p>
                                                </div>

                                                {/* Показваме детайли за депозит само ако е наем (което важи само за филми по логика) */}
                                                {isRent && isMovie && (
                                                    <p className="text-[10px] text-gray-500 font-bold italic tracking-wider">
                                                        ( {basePrice.toFixed(2)} EUR. ТАКСА + {RENTAL_DEPOSIT.toFixed(2)} EUR. ДЕПОЗИТ )
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <button onClick={() => removeFromCart(index)} className="text-gray-800 hover:text-red-600 font-black text-[10px] tracking-widest transition-colors p-2">
                                            [ ПРЕМАХНИ ]
                                        </button>
                                    </div>
                                </div>
                            );
                        })}

                        <div className="mt-12 bg-[#111] border-t-2 border-blue-600 p-8 flex flex-col md:flex-row justify-between items-center gap-6 shadow-2xl">
                            <div>
                                <p className="text-[10px] font-black tracking-[0.3em] text-gray-500 italic">ОБЩА СУМА ЗА ПЛАЩАНЕ</p>
                                <p className="text-6xl font-black italic tracking-tighter text-blue-600">
                                    {totalToPay.toFixed(2)} <span className="text-2xl opacity-50">EUR.</span>
                                </p>
                            </div>
                            <button
                                onClick={() => router.push('/checkout')}
                                className="w-full md:w-auto bg-blue-600 text-white px-16 py-6 font-black text-sm tracking-widest hover:bg-white hover:text-black transition-all active:scale-95 shadow-lg shadow-blue-600/20"
                            >
                                КЪМ ПЛАЩАНЕ
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="text-center py-32 border-2 border-dashed border-white/5 bg-[#111]/30">
                        <p className="text-gray-600 font-black tracking-[0.5em] italic">КОЛИЧКАТА Е ПРАЗНА</p>
                        <Link href="/store" className="inline-block mt-8 bg-white text-black px-12 py-4 font-black text-[10px] tracking-widest hover:bg-blue-600 hover:text-white transition-all">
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