'use client';
import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

// 1. ДЕФИНИРАМЕ ТОЧНИ ТИПОВЕ, ЗА ДА НЯМА ГРЕШКИ
interface Movie {
    id: number;
    title: string;
    price_buy: string;
    image_url?: string;
}

interface Hardware {
    id: number;
    title: string;
    price: string;
    image_url?: string;
}

interface Merch {
    id: number;
    title: string;
    price: string;
    image_url?: string;
}

// Обединен тип за списъка в страницата
interface CombinedItem {
    id: number;
    title: string;
    displayPrice: string;
    image_url?: string;
    itemType: 'movie' | 'hardware' | 'merch';
}

export default function WishlistPage() {
    const router = useRouter();
    const [mounted, setMounted] = useState(false);
    const [wishlistItems, setWishlistItems] = useState<CombinedItem[]>([]);

    const [user] = useState(() => {
        if (typeof window !== 'undefined') {
            const stored = localStorage.getItem('user');
            return stored ? JSON.parse(stored) : null;
        }
        return null;
    });

    // ⭐ НОВО: Функция за генериране на линк към продукта
    const getItemLink = (item: CombinedItem) => {
        if (item.itemType === 'movie') return `/movie/${item.id}`;
        if (item.itemType === 'hardware') return `/hardware/${item.id}`;
        if (item.itemType === 'merch') return `/merch/${item.id}`;
        return "/";
    };

    const getImageSrc = (item: CombinedItem) => {
        const raw = item.image_url;
        if (!raw) {
            return `/${item.title.toLowerCase().trim().replace(/\s+/g, '-')}.jpg`;
        }
        if (raw.startsWith('http://') || raw.startsWith('https://')) {
            return raw;
        }
        const cleanPath = raw.replace(/^\/?uploads\//, '');
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5001';
        return `${baseUrl}/uploads/${cleanPath}`;
    };

    const fetchWishlist = useCallback(async () => {
        if (!user?.email) return;
        try {
            // --- 🎬 1. ЗАРЕЖДАНЕ НА ФИЛМИ (Оригинална логика) ---
            const resMovies = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/wishlist/${user.email}`, { cache: 'no-store' });
            let moviesData: CombinedItem[] = [];
            if (resMovies.ok) {
                const data: Movie[] = await resMovies.json();
                moviesData = data.map(m => ({
                    id: m.id,
                    title: m.title,
                    displayPrice: m.price_buy,
                    image_url: m.image_url,
                    itemType: 'movie'
                }));
            }

            // --- ⚙️ 2. ЗАРЕЖДАНЕ НА ТЕХНИКА (LocalStorage) ---
            const hardFavIds: number[] = JSON.parse(localStorage.getItem('hardwareFavorites') || '[]');
            let hardData: CombinedItem[] = [];
            if (hardFavIds.length > 0) {
                const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/hardware`);
                if (res.ok) {
                    const all: Hardware[] = await res.json();
                    hardData = all
                        .filter(h => hardFavIds.includes(h.id))
                        .map(h => ({
                            id: h.id,
                            title: h.title,
                            displayPrice: h.price,
                            image_url: h.image_url,
                            itemType: 'hardware'
                        }));
                }
            }

            // --- 🧢 3. ЗАРЕЖДАНЕ НА МЪРЧ (LocalStorage) ---
            const merchFavIds: number[] = JSON.parse(localStorage.getItem('merchFavorites') || '[]');
            let merchData: CombinedItem[] = [];
            if (merchFavIds.length > 0) {
                const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/merch`);
                if (res.ok) {
                    const all: Merch[] = await res.json();
                    merchData = all
                        .filter(m => merchFavIds.includes(m.id))
                        .map(m => ({
                            id: m.id,
                            title: m.title,
                            displayPrice: m.price,
                            image_url: m.image_url,
                            itemType: 'merch'
                        }));
                }
            }

            // ОБЕДИНЯВАМЕ ВСИЧКО БЕЗ ГРЕШКИ
            setWishlistItems([...moviesData, ...hardData, ...merchData]);

        } catch (err) {
            console.error("Грешка при зареждане:", err);
        }
    }, [user]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setMounted(true);
            if (!user) router.push('/login');
            else fetchWishlist();
        }, 0);
        return () => clearTimeout(timer);
    }, [user, router, fetchWishlist]);

    const removeFromWishlist = async (productId: number, type: 'movie' | 'hardware' | 'merch') => {
        if (!user?.email) return;

        if (type === 'movie') {
            try {
                const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/wishlist/${user.email}/${productId}`, { method: 'DELETE' });
                if (res.ok) {
                    setWishlistItems(prev => prev.filter(item => !(item.id === productId && item.itemType === 'movie')));
                }
            } catch (err) { console.error(err); }
        } else {
            const storageKey = type === 'hardware' ? 'hardwareFavorites' : 'merchFavorites';
            const ids: number[] = JSON.parse(localStorage.getItem(storageKey) || '[]');
            const newIds = ids.filter(id => id !== productId);
            localStorage.setItem(storageKey, JSON.stringify(newIds));
            setWishlistItems(prev => prev.filter(item => !(item.id === productId && item.itemType === type)));
        }

        window.dispatchEvent(new Event('storage'));
    };

    if (!mounted || !user) return <div className="min-h-screen bg-[#0a0a0a]" />;

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white pt-24 px-6 font-sans">
            <div className="max-w-4xl mx-auto">
                <div className="border-l-4 border-red-600 pl-6 mb-12">
                    <h1 className="text-5xl font-black uppercase tracking-tighter italic leading-none text-red-600">Моите Любими</h1>
                </div>

                {wishlistItems.length > 0 ? (
                    <div className="space-y-4">
                        {wishlistItems.map((item, index) => (
                            <Link
                                href={getItemLink(item)}
                                key={`wishlist-item-${item.itemType}-${item.id}-${index}`}
                                className="block"
                            >
                                <div className="bg-[#111] border border-white/5 p-6 flex items-center justify-between group hover:border-red-500/30 transition shadow-xl cursor-pointer">
                                    <div className="flex items-center gap-6">
                                        <div className="w-16 h-24 bg-[#0a0a0a] border border-white/10 overflow-hidden">
                                            <img
                                                src={getImageSrc(item)}
                                                className="w-full h-full object-cover opacity-80"
                                                alt={item.title}
                                                onError={(e) => { e.currentTarget.src = "/hero-cinema.jpg" }}
                                            />
                                        </div>
                                        <div>
                                            <p className="text-[7px] font-black text-gray-500 uppercase tracking-widest mb-1">
                                                {item.itemType === 'movie' ? 'Филм' : item.itemType === 'hardware' ? 'Техника' : 'Мърч'}
                                            </p>
                                            <h3 className="font-bold uppercase tracking-tight text-lg italic">{item.title}</h3>
                                            <p className="text-red-500 font-black tracking-widest">{item.displayPrice} EUR.</p>
                                        </div>
                                    </div>

                                    <button
                                        onClick={(e) => {
                                            e.preventDefault();
                                            removeFromWishlist(item.id, item.itemType);
                                        }}
                                        className="text-gray-500 hover:text-red-500 transition-colors uppercase text-[10px] font-bold tracking-widest"
                                    >
                                        [ Премахни ]
                                    </button>
                                </div>
                            </Link>
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-32 bg-[#111] border border-dashed border-white/10">
                        <p className="text-gray-500 font-bold uppercase tracking-[0.3em] mb-8">Списъкът е празен</p>
                        <Link href="/" className="bg-white text-black px-10 py-4 font-black uppercase text-xs tracking-widest hover:bg-red-600 hover:text-white transition-all shadow-xl">Към Магазина</Link>
                    </div>
                )}
            </div>
        </div>
    );
}